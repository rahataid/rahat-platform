// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import { InjectQueue } from '@nestjs/bull';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ClientProxy, RpcException } from '@nestjs/microservices';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Beneficiary, BeneficiaryPii, GroupPurpose } from '@prisma/client';
import {
  AddBeneficiariesToGroupDto,
  AddBenfGroupToProjectDto,
  AddBenToProjectDto,
  addBulkBeneficiaryToProject,
  AddGroupsPurposeDto,
  CreateBeneficiaryDto,
  CreateBeneficiaryGroupsDto,
  CreateBeneficiaryTransactionDto,
  ImportTempBenefDto,
  ListBeneficiariesByGroupDto,
  ListBeneficiaryDto,
  ListBeneficiaryGroupDto,
  ListTempBeneficiariesDto,
  ListTempGroupsDto,
  UpdateBeneficiaryDto,
  UpdateBeneficiaryGroupDto,
} from '@rahataid/extensions';
import {
  AAJobs,
  BeneficiaryConstants,
  BeneficiaryEvents,
  BeneficiaryJobs,
  BQUEUE,
  GroupWithValidationAA,
  ProjectContants,
  TPIIData,
} from '@rahataid/sdk';
import { SsePublisherService } from '@rahataid/sse';
import { paginator, PaginatorTypes, PrismaService } from '@rumsan/prisma';
import { Queue } from 'bull';
import { UUID } from 'crypto';
import { lastValueFrom, timeout, TimeoutError } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';
import {
  findTempBenefGroups,
  validateDupicateWallet,
} from '../processors/processor.utils';
import { createBatches } from '../utils/array';
import { sanitizeNonAlphaNumericValue } from '../utils/sanitize-data';
import { BeneficiaryStatsUpdateService } from './beneficiary-stats-update.service';
import { BeneficiaryUtilsService } from './beneficiary.utils.service';
import { GroupSyncService } from './group-sync.service';
import { VerificationService } from './verification.service';

const paginate: PaginatorTypes.PaginateFunction = paginator({ perPage: 20 });
const BATCH_SIZE = 20;

@Injectable()
export class BeneficiaryService {
  private rsprisma;

  private readonly logger = new Logger(BeneficiaryService.name);

  constructor(
    protected prisma: PrismaService,
    @Inject(ProjectContants.ELClient) private readonly client: ClientProxy,
    @InjectQueue(BQUEUE.RAHAT_BENEFICIARY)
    private readonly beneficiaryQueue: Queue,
    @InjectQueue(BQUEUE.RAHAT_BENEFICIARY_BANK_CHECK)
    private readonly bankCheckQueue: Queue,
    @Inject('RAHAT_CLIENT') private readonly walletClient: ClientProxy,
    private readonly eventEmitter: EventEmitter2,
    private readonly verificationService: VerificationService,
    private readonly beneficiaryUtilsService: BeneficiaryUtilsService,
    private readonly groupSyncService: GroupSyncService,
    private readonly statsUpdateService: BeneficiaryStatsUpdateService,
    private readonly ssePublisher: SsePublisherService
  ) {
    this.rsprisma = this.prisma.rsclient;
  }

  //Add single beneficiary to project
  // addToProject(dto: AddToProjectDto) {
  //   return this.prisma.beneficiaryProject.create({
  //     data: dto,
  //   });
  // }

  // refresh beneficiary stats
  async refreshStats() {
    await this.statsUpdateService.scheduleUpdate();
    return { message: 'Beneficiary stats refresh started' };
  }

  //list pii data with or without project filter
  async listPiiData(dto: any) {
    const repository = dto.projectId
      ? this.rsprisma.beneficiaryProject
      : this.rsprisma.beneficiaryPii;
    const include = dto.projectId ? { Beneficiary: true } : {};
    const where: any = dto.projectId ? { projectId: dto.projectId } : {};

    const startDate = dto.startDate;
    const endDate = dto.endDate;

    if (dto.projectId) {
      if (startDate && endDate) {
        where.createdAt = { gte: new Date(startDate), lte: new Date(endDate) };
      }
      if (startDate && !endDate) {
        where.createdAt = { gte: new Date(startDate) };
      }
      if (!startDate && endDate) {
        where.createdAt = { lte: new Date(endDate) };
      }
    }

    //TODO: change in library to make pagination optional
    const perPage = await repository.count();

    const data = await paginate(
      repository,
      {
        where: where,
        include: include,
      },
      {
        page: dto.page,
        perPage: perPage,
      }
    );

    if (dto.projectId && data.data.length) {
      const mergedData = await this.mergeProjectPIIData(data.data);
      data.data = mergedData;
      const projectPayload = { ...data, status: dto?.type };
      return this.client.send(
        { cmd: BeneficiaryJobs.LIST_PROJECT_PII, uuid: dto.projectId },
        projectPayload
      );
    }
    if (!dto.projectId) {
      data.data = data?.data?.map((piiData) => ({ piiData }));
    }

    return data;
  }

  // list beneficiary groups with or without project filter
  async listBenefByProject(data: any) {
    if (!data?.data?.length) return data;

    const mergedProjectData = await this.mergeProjectData(
      data.data,
      data.payload
    );

    if (data?.extras) {
      data.data = { data: mergedProjectData, extras: data.extras };
    } else {
      data.data = mergedProjectData || [];
    }

    return data;
  }

  //find beneficiary by wallet address and attach pii data
  async findOneBeneficiary(data: any) {
    const entityDetails = await this.prisma.walletAddress.findUnique({
      where: {
        address: data.walletAddress,
      },
    });

    if (!entityDetails) return 'No details found';

    const getBeneficiaryByWallet = await this.prisma.beneficiary.findUnique({
      where: {
        uuid: entityDetails?.entityId,
      },
      include: {
        pii: true,
        bankAccount: true,
      },
    });

    const { pii, ...rest } = getBeneficiaryByWallet;
    return { piiData: pii, projectData: rest, ...data };
  }

  // find beneficiary via phone
  async getBeneficiaryByPhoneOnly(payload: { phone: string }) {
    const getBeneficiaryByPhone = await this.prisma.beneficiaryPii.findFirst({
      where: {
        phone: payload.phone,
      },
      include: {
        beneficiary: true,
      },
    });

    if (!getBeneficiaryByPhone) return null;

    const { beneficiary, ...piiData } = getBeneficiaryByPhone;

    const walletDetails =
      await this.beneficiaryUtilsService.fetchBeneficiaryWalletDetails([
        beneficiary.uuid,
      ]);
    return { ...beneficiary, pii: piiData, walletDetails };
  }

  async listBeneficiaryPiiByWalletAddress(data: any) {
    if (!data?.data?.length) return data;
    return this.prisma.beneficiary.findMany({
      where: {
        walletAddress: {
          in: data.data.map((b: any) => b.beneficiary.walletAddress),
        },
      },
      include: {
        pii: true,
      },
    });
  }

  async listBenefGroupByProject(data: any) {
    if (data?.data.length > 0) {
      const groupData = await this.processBenfGroups(data.data);
      // return groupData
      data.data = groupData;
    }


    return data;
  }

  async getOneGroupByProject(uuid: UUID) {
    const group = await this.prisma.beneficiaryGroup.findUnique({
      where: {
        uuid: uuid,
      },
      include: {
        groupedBeneficiaries: {
          where: {
            deletedAt: null,
          },
          include: {
            Beneficiary: {
              include: {
                pii: true,
              },
            },
          },
        },
      },
    });
    if (!group) {
      throw new RpcException({
        message: '[BENEFICIARY_GROUP_NOT_FOUND] Group not found',
        code: 'BENEFICIARY_GROUP_NOT_FOUND',
      });
    }

    const benIds = group?.groupedBeneficiaries.map(
      (ben) => ben.Beneficiary.uuid
    );

    const walletDetails =
      await this.beneficiaryUtilsService.fetchBeneficiaryWalletDetails(benIds);
    const walletMap = new Map<
      string,
      { address: string; chainType: string }[]
    >();
    for (const wallet of walletDetails) {
      const existing = walletMap.get(wallet.entityId) || [];
      existing.push({ address: wallet.address, chainType: wallet.chainType });
      walletMap.set(wallet.entityId, existing);
    }
    return {
      ...group,
      groupedBeneficiaries: group.groupedBeneficiaries.map((item) => ({
        ...item,
        Beneficiary: {
          ...item.Beneficiary,
          walletAddressDetails: walletMap.get(item.Beneficiary.uuid),
        },
      })),
    }
  }

  async getGroupDetailsByUuids(uuids: UUID[]) {
    this.logger.debug(`Fetching group details for UUIDs: ${uuids.join(', ')}`);
    const groups = await this.prisma.beneficiaryGroup.findMany({
      where: {
        uuid: { in: uuids },
      },
      include: {
        groupedBeneficiaries: {
          include: {
            Beneficiary: {
              include: {
                pii: true,
              },
            },
          },
        },
      },
    });

    return groups;
  }

  async listGroupByUUid(uuid: UUID[]) {
    const groupDetails = await this.prisma.beneficiaryGroup.findMany({
      where: {
        uuid: { in: uuid },
      },
      include: {
        groupedBeneficiaries: {
          where: {
            deletedAt: null,
          },
          include: {
            Beneficiary: {
              include: {
                pii: true,
              },
            },
          },
        },
      },
    });
    const benIds = groupDetails?.flatMap((b) =>
      b.groupedBeneficiaries.map((ben) => ben.Beneficiary.uuid)
    );
    const walletDetails =
      await this.beneficiaryUtilsService.fetchBeneficiaryWalletDetails(benIds);
    const walletMap = new Map(
      walletDetails.map((wallet) => [
        wallet.entityId,
        { address: wallet.address, chainType: wallet.chainType },
      ])
    );

    const updatedGroupDetails = groupDetails?.map((group) => ({
      ...group,
      groupedBeneficiaries: group.groupedBeneficiaries.map((item) => ({
        ...item,
        Beneficiary: {
          ...item.Beneficiary,
          walletAddressDetails: walletMap.get(item.Beneficiary.uuid),
        },
      })),
    }));

    return updatedGroupDetails;
  }

  async processBenfGroups(data: any) {
    const groups = [];
    for (const d of data) {
      const datas = await this.prisma.beneficiaryGroup.findUnique({
        where: {
          uuid: d?.uuid,
        },
        include: {
          _count: {
            select: {
              groupedBeneficiaries: {
                where: {
                  deletedAt: null,
                },
              },
            },
          },
          groupedBeneficiaries: {
            where: {
              deletedAt: null,
            },
            select: {
              Beneficiary: {
                select: {
                  uuid: true,
                  walletAddress: true,
                  pii: {
                    select: {
                      phone: true,
                    },
                  },
                },
              },
            },
          },
        },
      });
      groups.push(datas);
    }
    const allBenIds = groups.flatMap((g) =>
      (g?.groupedBeneficiaries ?? []).map((gb: any) => gb.Beneficiary.uuid)
    );

    const walletDetails =
      await this.beneficiaryUtilsService.fetchBeneficiaryWalletDetails(allBenIds);
    const walletMap = new Map<string, { address: string; chainType: string }[]>();
    for (const wallet of walletDetails) {
      const existing = walletMap.get(wallet.entityId) || [];
      existing.push({ address: wallet.address, chainType: wallet.chainType });
      walletMap.set(wallet.entityId, existing);
    }

    return groups.map((g) => ({
      ...g,
      groupedBeneficiaries: (g?.groupedBeneficiaries ?? []).map((gb: any) => ({
        ...gb,
        Beneficiary: {
          ...gb.Beneficiary,
          walletAddressDetails: walletMap.get(gb.Beneficiary.uuid),
        },
      })),
    }));
  }

  async list(
    dto: ListBeneficiaryDto
  ): Promise<PaginatorTypes.PaginatedResult<Beneficiary>> {
    let result = null as any;
    const { page, perPage, sort, order } = dto;
    const orderBy = [{ [sort]: order }, { uuid: 'desc' }];
    const where = this.beneficiaryUtilsService.buildWhereClause(dto);

    result = await paginate(
      this.rsprisma.beneficiary,
      {
        where,
        include: {
          BeneficiaryProject: {
            include: {
              Project: true,
            },
          },
          bankAccount: true,
        },
        orderBy,
      },
      {
        page,
        perPage,
      }
    );

    result = await this.beneficiaryUtilsService.attachPiiDataAndWalletDetails(
      result
    );

    console.timeEnd('check');

    return result;
  }

  async mergeProjectData(data: any, payload?: any) {
    // const where: Prisma.BeneficiaryWhereInput = {
    //   uuid: {
    //     in: data.map(b => b.uuid)
    //   }
    // }
    // if (payload?.gender) {
    //   where.gender = payload.gender
    // }
    // if (payload?.internetStatus) {
    //   where.internetStatus = payload.internetStatus
    // }
    // if (payload?.phoneStatus) {
    //   where.phoneStatus = payload.phoneStatus
    // }
    // if (payload?.bankedStatus) {
    //   where.bankedStatus = payload.bankedStatus
    // }

    // const beneficiaries = await this.prisma.beneficiary.findMany({
    //   where,
    //   include: {
    //     pii: true
    //   }
    // })

    const entityDetails = await this.prisma.walletAddress.findMany({
      where: {
        address: {
          in: data.map((b) => b.walletAddress),
        },
      },
    });

    const beneficiaries = await this.prisma.beneficiary.findMany({
      where: {
        uuid: {
          in: entityDetails.map((b) => b.entityId),
        },
      },
      include: {
        pii: true,
        bankAccount: true,
      },
    });

    // const beneficiaries = []

    if (data && beneficiaries.length > 0) {
      const combinedData = data.map((dat) => {
        const benDetails = beneficiaries.find((ben) => ben.uuid === dat.uuid);
        const { pii, ...rest } = benDetails || {};
        return {
          piiData: pii,
          projectData: rest,
          ...dat,
        };
      });
      return combinedData || [];
    }

    // TODO: remove projectData and piiData that has been added manually, as it will affects the FE. NEEDS to be refactord in FE as well.
    return beneficiaries.map((b) => ({
      ...b,
      projectData: b,
      piiData: b?.pii,
    }));
  }

  async mergeProjectPIIData(data: any) {
    const mergedData = [];
    for (const d of data) {
      const piiData = await this.rsprisma.beneficiaryPii.findUnique({
        where: { beneficiaryId: d.Beneficiary.id },
      });
      if (piiData) d.piiData = piiData;
      mergedData.push(d);
    }
    return mergedData;
  }

  async mergePIIData(data: any) {
    const mergedData = [];
    for (const d of data) {
      const piiData = await this.rsprisma.beneficiaryPii.findUnique({
        where: { beneficiaryId: d.id },
      });
      if (piiData) d.piiData = piiData;
      mergedData.push(d);
    }
    return mergedData;
  }

  async create(dto: CreateBeneficiaryDto, projectUuid?: string) {
    const { piiData, projectUUIDs, walletAddress, multiChainWallets, ...data } =
      dto;

    if (piiData.phone) {
      await this.beneficiaryUtilsService.ensureUniquePhone(
        piiData.phone.toString()
      );
      this.logger.log('[CREATE] Phone validation passed');
    }

    if (data.birthDate) data.birthDate = new Date(data.birthDate);
    const createdBeneficiary = await this.rsprisma.$transaction(async (tx) => {
      const beneficiary = await tx.beneficiary.create({
        data: { ...data, walletAddress },
      });
      this.logger.log(
        `[CREATE] Beneficiary record created with UUID: ${beneficiary.uuid}`
      );

      if (
        multiChainWallets &&
        Array.isArray(multiChainWallets) &&
        multiChainWallets.length > 0
      ) {
        this.logger.log(
          `[CREATE] Persisting ${multiChainWallets.length} multi-chain wallet(s) via database storage`
        );
        for (const wallet of multiChainWallets) {
          await tx.walletAddress.update({
            where: { address: wallet.address },
            data: { entityId: beneficiary.uuid },
          });
        }
        this.logger.log(`[CREATE] Wallets persisted via database storage`);
      } else {
        this.logger.log('[CREATE] No multi-chain wallets to persist');
      }

      return beneficiary;
    });

    await this.beneficiaryUtilsService.addPIIData(
      createdBeneficiary.id,
      piiData
    );
    this.logger.log('[CREATE] PII data added');

    // Assign beneficiary to project while creating. Useful when a beneficiary is created from inside a project
    if (projectUUIDs && projectUUIDs.length) {
      await this.beneficiaryUtilsService.assignToProjects(
        createdBeneficiary.uuid,
        projectUUIDs
      );
    }
    this.eventEmitter.emit(BeneficiaryEvents.BENEFICIARY_CREATED, {
      projectUuid,
    });

    this.ssePublisher.publishEvent('beneficiary.event', createdBeneficiary);

    return createdBeneficiary;
  }

  async findOne(uuid: UUID) {
    const [data, piiData, walletDetails] = await Promise.all([
      this.rsprisma.beneficiary.findUnique({
        where: { uuid },
        include: {
          BeneficiaryProject: {
            include: {
              Project: true,
            },
          },
          bankAccount: true,
        },
      }),

      this.prisma.beneficiaryPii.findUnique({
        where: {
          beneficiaryId:
            (
              await this.rsprisma.beneficiary.findUnique({
                where: { uuid },
                select: { id: true },
              })
            )?.id || '',
        },
      }),
      this.beneficiaryUtilsService.fetchBeneficiaryWalletDetails([uuid]),
    ]);

    if (!data) return null;
    const bendetails: any = { ...data };

    if (piiData) bendetails.piiData = piiData;
    if (walletDetails)
      bendetails.walletAddressDetails = walletDetails.map((d) => ({
        address: d?.address,
        chainType: d?.chainType,
      }));
    return bendetails;
  }

  async findPhoneByUUID(uuids: UUID[]) {
    // Fetch both id and uuid for mapping
    const beneficiaries = await this.rsprisma.beneficiary.findMany({
      where: {
        uuid: {
          in: uuids,
        },
      },
      select: {
        id: true,
        uuid: true,
      },
    });

    // Map id to uuid for quick lookup
    const idToUuid = new Map(beneficiaries.map((b) => [b.id, b.uuid]));

    // Fetch PII data for these beneficiaries
    const piiList = await this.prisma.beneficiaryPii.findMany({
      where: {
        beneficiaryId: {
          in: beneficiaries.map((b) => b.id),
        },
      },
      select: {
        beneficiaryId: true,
        phone: true,
        name: true,
      },
    });

    // Attach uuid to each PII record
    return piiList.map((pii) => ({
      uuid: idToUuid.get(pii.beneficiaryId),
      phone: pii.phone,
      name: pii.name,
    }));
  }

  async findOneByWallet(walletAddress: string) {
    const entityDetails = await this.rsprisma.walletAddress.findUnique({
      where: { address: walletAddress },
      select: {
        entityId: true,
      },
    });
    if (!entityDetails)
      throw new RpcException({
        message: '[BENEFICIARY_DATA_NOT_FOUND] Data not Found',
        code: 'BENEFICIARY_DATA_NOT_FOUND',
      });
    const [data, piiData, walletDetails] = await Promise.all([
      this.rsprisma.beneficiary.findUnique({
        where: { uuid: entityDetails?.entityId },
        include: {
          BeneficiaryProject: {
            include: {
              Project: true,
            },
          },
        },
      }),
      this.rsprisma.beneficiary
        .findUnique({
          where: { uuid: entityDetails?.entityId },
          select: { id: true },
        })
        .then((beneficiary) =>
          beneficiary
            ? this.rsprisma.beneficiaryPii.findUnique({
              where: { beneficiaryId: beneficiary.id },
            })
            : null
        ),
      this.beneficiaryUtilsService.fetchBeneficiaryWalletDetails([
        entityDetails?.entityId,
      ]),
    ]);
    if (!data) return null;

    data.piiData = piiData || null;
    if (walletDetails)
      data.walletDetails = walletDetails.map((d) => ({
        address: d?.address,
        chainType: d?.chainType,
      }));
    return data;
  }

  async findBulkByWallet(walletAddresses: string[], chainType?: string) {
    const entityDetails = await this.rsprisma.walletAddress.findMany({
      where: { address: { in: walletAddresses } },
      select: {
        entityId: true,
      },
    });
    const entityIds = entityDetails.map((entity) => entity.entityId);
    const [beneficiaries, piiData, walletDetails] = await Promise.all([
      this.rsprisma.beneficiary.findMany({
        where: { uuid: { in: entityIds } },
        include: {
          BeneficiaryProject: {
            include: {
              Project: true,
            },
          },
        },
      }),
      this.rsprisma.beneficiaryPii.findMany({
        where: {
          beneficiary: {
            uuid: { in: entityIds },
          },
        },
      }),
      this.beneficiaryUtilsService.fetchBeneficiaryWalletDetails(entityIds, chainType),
    ]);

    const piiMap = new Map(piiData.map((pii) => [pii.beneficiaryId, pii]));
    // walletMap: entityId -> address for the requested chainType (or all chains if none specified)
    const walletMap = new Map(walletDetails.map((w) => [w.entityId, w.address]));

    return beneficiaries.map((beneficiary) => ({
      ...beneficiary,
      piiData: piiMap.get(beneficiary.id) || null,
      walletAddress: walletMap.get(beneficiary.uuid) || null,
    }));
  }

  async findOneByPhone(payload: { phone: string; projectUUID: string }) {
    const projectDetails = await this.prisma.project.findFirst({
      where: {
        uuid: payload.projectUUID,
      },
    });
    const beneficiary = await this.prisma.beneficiary.findFirst({
      where: {
        AND: [
          {
            BeneficiaryProject: {
              some: {
                projectId: payload.projectUUID,
              },
            },
          },
          {
            groupedBeneficiaries: {
              some: {
                beneficiaryGroup: {
                  beneficiaryGroupProject: {
                    some: {
                      projectId: payload.projectUUID,
                    },
                  },
                },
              },
            },
          },
          {
            pii: {
              phone: payload.phone,
            },
          },
        ],
      },
      include: {
        pii: true,
        groupedBeneficiaries: {
          include: {
            beneficiaryGroup: {
              include: {
                beneficiaryGroupProject: true,
              },
            },
          },
        },
      },
    });

    if (!beneficiary) return null;
    const walletDetails =
      await this.beneficiaryUtilsService.fetchBeneficiaryWalletDetails(
        [beneficiary.uuid],
        projectDetails?.chainType || ''
      );
    let piiData = null;
    if (beneficiary.pii) {
      piiData = beneficiary.pii;
      delete beneficiary.pii;
    }
    beneficiary.walletAddress = walletDetails[0].address;
    const groupedBeneficiaries = beneficiary.groupedBeneficiaries.filter(
      (gb) => {
        const { beneficiaryGroupProject } = gb.beneficiaryGroup;
        const hasProject =
          beneficiaryGroupProject.length > 0 &&
          beneficiaryGroupProject.some(
            (bgp) => bgp.projectId === payload.projectUUID
          );
        return hasProject;
      }
    );

    return {
      ...beneficiary,
      walletDetails,
      piiData,
      groupedBeneficiaries,
    };
  }

  async addBeneficiaryToProject(dto: AddBenToProjectDto, projectUid: UUID) {
    const {
      type,
      referrerBeneficiary,
      referrerVendor,
      multiChainWallets,
      ...rest
    } = dto;

    // 1. Create Beneficiary
    const benef = await this.create(
      { ...rest, multiChainWallets: [] },
      projectUid
    );

    const projectPayload = {
      uuid: benef.uuid,
      referrerVendor: referrerVendor || '',
      referrerBeneficiary: referrerBeneficiary || '',
      walletAddress: dto.walletAddress || benef?.walletAddress,
      extras: dto?.extras || null,
      type: type || BeneficiaryConstants.Types.ENROLLED,
    };

    // Clear referrer fields if the beneficiary is ENROLLED
    if (type === BeneficiaryConstants.Types.ENROLLED) {
      delete projectPayload.referrerBeneficiary;
      delete projectPayload.referrerVendor;
      delete projectPayload.type;
    }

    // 2. Save Beneficiary to Project
    await this.beneficiaryUtilsService.saveBeneficiaryToProject({
      beneficiaryId: benef.uuid,
      projectId: projectUid,
    });

    // 3. Sync beneficiary to project
    return this.client.send(
      { cmd: BeneficiaryJobs.ADD_TO_PROJECT, uuid: projectUid },
      projectPayload
    );
  }

  //CHECK: ASSIGN_TO_PROJECT
  async addBulkBeneficiaryToProject(dto: addBulkBeneficiaryToProject) {
    const {
      dto: {
        beneficiaries,
        referrerBeneficiary,
        referrerVendor,
        type,
        projectUuid,
      },
    } = dto;
    const projectPayloads = [];
    const benProjectData = [];

    const { beneficiariesData } = await this.createBulk(beneficiaries);

    await Promise.all(
      beneficiariesData.map(async (ben: any) => {
        const projectPayload = {
          uuid: ben.uuid,
          walletAddress: ben.walletAddress,
          extras: ben?.extras || null,
          type: type,
          referrerBeneficiary,
          referrerVendor,
          piiData: ben?.pii,
        };
        benProjectData.push({
          projectId: projectUuid,
          beneficiaryId: ben.uuid,
        });
        projectPayloads.push(projectPayload);
      })
    );
    //2.Save beneficiary to project

    await this.prisma.beneficiaryProject.createMany({
      data: benProjectData,
    });

    //3. Sync beneficiary to project

    return this.client.send(
      {
        cmd: BeneficiaryJobs.BULK_REFER_TO_PROJECT,
        uuid: projectUuid,
      },
      projectPayloads
    );
  }

  //CHECK: ASSIGN_TO_PROJECT
  async bulkAssignToProject(dto) {
    const { beneficiaryIds, projectId } = dto;
    const projectPayloads = [];
    const benProjectData = [];

    await Promise.all(
      beneficiaryIds.map(async (beneficiaryId) => {
        const beneficiaryData = await this.rsprisma.beneficiary.findUnique({
          where: { uuid: beneficiaryId },
        });
        const projectPayload = {
          uuid: beneficiaryData.uuid,
          walletAddress: beneficiaryData.walletAddress,
          extras: beneficiaryData?.extras || null,
          type: BeneficiaryConstants.Types.ENROLLED,
        };
        benProjectData.push({
          projectId,
          beneficiaryId,
        });
        projectPayloads.push(projectPayload);
      })
    );

    //2.Save beneficiary to project
    await this.prisma.beneficiaryProject.createMany({
      data: benProjectData,
    });

    this.eventEmitter.emit(BeneficiaryEvents.BENEFICIARY_ASSIGNED_TO_PROJECT, {
      projectUuid: projectId,
    });

    //3. Sync beneficiary to project

    return this.client.send(
      {
        cmd: BeneficiaryJobs.BULK_ASSIGN_TO_PROJECT,
        uuid: projectId,
      },
      projectPayloads
    );
  }

  async update(uuid: UUID, dto: UpdateBeneficiaryDto) {
    const findUuid = await this.prisma.beneficiary.findUnique({
      where: {
        uuid,
      },
    });

    if (!findUuid)
      throw new RpcException({
        message: '[BENEFICIARY_DATA_NOT_FOUND] Data not Found',
        code: 'BENEFICIARY_DATA_NOT_FOUND',
      });
    const { piiData, id, ...rest } = dto;

    if (
      piiData?.phone &&
      (await this.beneficiaryUtilsService.isUniquePhoneRequired())
    ) {
      const benWithSameNumber = await this.rsprisma.beneficiaryPii.findFirst({
        where: {
          phone: piiData.phone,
          beneficiaryId: { not: id },
        },
      });
      if (benWithSameNumber)
        throw new RpcException({
          message:
            '[PHONE_NUMBER_SHOULD_BE_UNIQUE] Phone number should be unique',
          code: 'PHONE_NUMBER_SHOULD_BE_UNIQUE',
        });
    }

    const rdata = await this.prisma.beneficiary.update({
      where: {
        uuid,
      },
      data: rest,
    });
    if (dto.piiData) await this.updatePIIByBenefUUID(uuid, piiData);
    this.eventEmitter.emit(BeneficiaryEvents.BENEFICIARY_UPDATED);
    void this.ssePublisher.publishEvent('beneficiary.event', rdata);
    return rdata;
  }

  async updatePIIByBenefUUID(benefUUID: UUID, piiData: TPIIData) {
    const beneficiary = await this.findOne(benefUUID);
    if (beneficiary) {
      return this.rsprisma.beneficiaryPii.update({
        where: { beneficiaryId: beneficiary.id },
        data: piiData,
      });
    }
  }

  async delete(uuid: UUID) {
    const findUuid = await this.prisma.beneficiary.findUnique({
      where: {
        uuid,
      },
    });

    if (!findUuid)
      throw new RpcException({
        message: '[BENEFICIARY_DATA_NOT_FOUND] Data not Found',
        code: 'BENEFICIARY_DATA_NOT_FOUND',
      });

    await this.deletePIIByBenefUUID(uuid);

    const rdata = await this.prisma.beneficiary.delete({
      where: {
        uuid,
      },
    });

    this.eventEmitter.emit(BeneficiaryEvents.BENEFICIARY_UPDATED);
    this.ssePublisher.publishEvent('beneficiary.event', rdata);
    return rdata;
  }

  async deletePIIByBenefUUID(benefUUID: UUID) {
    const beneficiary = await this.findOne(benefUUID);

    const beneficiaryId = beneficiary.piiData.beneficiaryId;

    if (beneficiary) {
      return this.rsprisma.beneficiaryPii.delete({
        where: { beneficiaryId },
      });
    }
  }

  async remove(payload: any) {
    const uuid = payload.uuid;
    const findUuid = await this.prisma.beneficiary.findUnique({
      where: {
        uuid,
      },
    });

    if (!findUuid)
      throw new RpcException({
        message: '[BENEFICIARY_DATA_NOT_FOUND] Data not Found',
        code: 'BENEFICIARY_DATA_NOT_FOUND',
      });

    const rdata = await this.prisma.beneficiary.update({
      where: {
        uuid,
      },
      data: {
        deletedAt: new Date(),
      },
    });
    this.eventEmitter.emit(BeneficiaryEvents.BENEFICIARY_REMOVED, {
      projectUuid: uuid,
    });
    this.ssePublisher.publishEvent('beneficiary.event', rdata);

    const res = await this.prisma.groupedBeneficiaries.updateMany({
      where: {
        beneficiaryId: findUuid.uuid,
      },
      data: {
        deletedAt: new Date(),
      },
    });

    return rdata;
  }

  async createBulk(
    dtos: CreateBeneficiaryDto[],
    projectUuid?: string,
    conditional?: boolean
  ) {
    try {
      this.logger.log(
        `[CREATE_BULK] Starting bulk creation for ${dtos.length} beneficiaries, projectId: ${projectUuid}`
      );
      const validDtos: CreateBeneficiaryDto[] = [];
      for (let i = 0; i < dtos.length; i++) {
        const dto = dtos[i];
        this.logger.log(
          `[CREATE_BULK] Processing entry ${i + 1}/${dtos.length}, phone: ${dto.piiData?.phone
          }`
        );

        if (dto.piiData.phone) {
          try {
            await this.beneficiaryUtilsService.ensureUniquePhone(
              dto.piiData.phone.toString()
            );
            this.logger.log(
              `[CREATE_BULK] Phone validation passed for ${dto.piiData.phone}`
            );
          } catch (error) {
            this.logger.log(
              `Skipping entry due to duplicate phone: ${dto.piiData.phone}`
            );
            this.logger.warn(
              `[CREATE_BULK] Skipping entry ${i + 1}: duplicate phone ${dto.piiData.phone
              }`
            );
            continue;
          }
        }

        try {
          ({ walletAddress: dto.walletAddress } =
            await this.beneficiaryUtilsService.ensureValidWalletAddress(
              dto.walletAddress
            ));
          this.logger.log(
            `[CREATE_BULK] Wallet address validated/set: ${dto.walletAddress}`
          );
        } catch (error) {
          this.logger.log(
            `Skipping entry due to duplicate/invalid wallet address: ${dto.walletAddress}`
          );
          this.logger.warn(
            `[CREATE_BULK] Skipping entry ${i + 1}: invalid wallet ${dto.walletAddress
            }`
          );
          continue;
        }

        dto.uuid = dto.uuid || uuidv4();
        validDtos.push(dto);
      }
      this.logger.log(
        `[CREATE_BULK] Validated ${validDtos.length}/${dtos.length} beneficiaries`
      );

      const { beneficiariesData, piiDataList, multiChainWalletsList } =
        this.beneficiaryUtilsService.prepareBulkInsertData(validDtos);
      this.logger.log(
        `[CREATE_BULK] Preparing bulk insert data for ${validDtos.length} beneficiaries`
      );

      // Insert beneficiaries in bulk
      const insertedBeneficiariesWithPii =
        await this.beneficiaryUtilsService.insertBeneficiariesAndPIIData(
          beneficiariesData,
          piiDataList,
          validDtos,
          multiChainWalletsList
        );
      this.logger.log(
        `[CREATE_BULK] Successfully inserted ${insertedBeneficiariesWithPii.length} beneficiaries`
      );

      // Persist multi-chain wallets via database storage microservice
      this.logger.log(
        '[CREATE_BULK] Starting multi-chain wallet persistence via database storage'
      );
      // const savePromises = insertedBeneficiariesWithPii
      //   .map((beneficiary) => {
      //     const wallets = multiChainWalletsList.filter((w) => w.uuid === beneficiary.uuid);
      //     if (!wallets.length) return null;
      //     return handleMicroserviceCall({
      //       client: this.walletClient.send(
      //         { cmd: WalletJobs.SAVE_ENTITY_WALLETS },
      //         {
      //           entityId: beneficiary.uuid,
      //           primaryAddress: beneficiary.walletAddress,
      //           wallets,
      //         }
      //       ),
      //       onError(error) {
      //         throw new RpcException(error.message);
      //       },
      //     });
      //   })
      //   .filter(Boolean);
      // await Promise.all(savePromises);
      this.logger.log(
        `[CREATE_BULK] Multi-chain wallet persistence complete: ${multiChainWalletsList.length} wallet(s) saved`
      );

      // Assign beneficiaries to the project if a projectUuid is provided
      // && conditional
      // if (projectUuid) {
      //   await this.prisma.beneficiaryProject.createMany({
      //     data: insertedBeneficiariesWithPii.map(({ uuid }) => ({
      //       beneficiaryId: uuid,
      //       projectId: projectUuid,
      //     })),
      //   });

      // TEMP-DISABLED (perf blocker): this emit triggers saveAllStats(), a ~27-query
      // full-table stats recompute (incl. an unindexed JSONB scan in calculateCountByBank,
      // plus several unfiltered prisma.beneficiary.findMany({}) calls in calculateAgeGroups /
      // calculateTypeOfSSA / calculateTotalFamilyMembers) that runs synchronously off this
      // emit. At prod data volume it saturates the Prisma connection pool and stalls
      // subsequent queries on the same pool (e.g. beneficiaryGroup.create in
      // createBulkWithGroup) for several seconds. Confirmed by disabling this emit and
      // the BENEFICIARY_CREATED emit below, which removed the stall entirely.

      // Recommended fix (do this before re-enabling):
      // 1. Move saveAllStats() off the request path entirely: dispatch it as a queued job
      //    on BQUEUE.RAHAT_BENEFICIARY (see the already-registered but unused
      //    BeneficiaryJobs.UPDATE_STATS handler in beneficiary.processor.ts) instead of
      //    emitting an in-process event that runs inline.
      // 2. Debounce/coalesce bursts: add the job with a fixed jobId (e.g. 'stats-recompute')
      //    and a short delay (e.g. 5-10s), so repeated uploads in quick succession only
      //    trigger one recompute instead of one per call.
      // 3. Cap concurrency on the processor (e.g. { concurrency: 1 } or a Bull limiter) so
      //    at most one stats recompute runs at a time even under heavy queueing.
      // 4. Fix the underlying expensive queries regardless of 1-3: add a Postgres
      //    expression index on extras->>'bank_name' for calculateCountByBank, and rewrite
      //    calculateAgeGroups/calculateTypeOfSSA/calculateTotalFamilyMembers to use
      //    groupBy/aggregate queries instead of pulling the full table into JS.
      // 5. Consider dropping the reactive/event-driven model altogether in favor of a
      //    periodic scheduled recompute (e.g. every 5-10 min via @nestjs/schedule or a
      //    Bull repeatable job) so stats cost is decoupled from upload traffic entirely.

      // this.eventEmitter.emit(
      //   BeneficiaryEvents.BENEFICIARY_ASSIGNED_TO_PROJECT,
      //   {
      //     projectUuid: projectUuid,
      //   }
      // );

      // added the new stats update service to handle the stats update in a queue instead of inline, to avoid blocking the request path
      await this.statsUpdateService.scheduleUpdate();

      //   //COMMENTING THIS BECAUSE ALREADY ADDED TO PROJECT

      //   const assignPromises = insertedBeneficiariesWithPii.map(
      //     (b) => {
      //       const projectPayload = {
      //         uuid: b.uuid,
      //         walletAddress: b.walletAddress,
      //         extras: b?.extras || null,
      //         type: BeneficiaryConstants.Types.ENROLLED,
      //         isVerified: b?.isVerified,
      //       };
      //       return handleMicroserviceCall({
      //         client: this.client.send(
      //           { cmd: BeneficiaryJobs.ADD_TO_PROJECT, uuid: projectUuid },
      //           projectPayload
      //         ),
      //         onSuccess(response) {
      //         },
      //         onError(error) {
      //           throw new RpcException(error.message);
      //         },
      //       });
      //     }
      //     // this.assignBeneficiaryGroupToProject({ beneficiaryId: b.uuid, projectId: projectUuid })
      //   );
      //   await Promise.all(assignPromises);
      // }

      // TEMP-DISABLED (perf blocker): same saveAllStats() cost as above, see comment
      // near BENEFICIARY_ASSIGNED_TO_PROJECT emit in this function.
      // this.eventEmitter.emit(BeneficiaryEvents.BENEFICIARY_CREATED, {
      //   projectUuid,
      // });

      // Return some form of success indicator, as createMany does not return the records themselves
      return {
        success: true,
        count: validDtos.length,
        beneficiariesData: insertedBeneficiariesWithPii,
      };
    } catch (e) {
      return {
        success: false,
      };
      // throw new RpcException(e)
    }
  }
  async createBulkWithGroup(
    dtos: CreateBeneficiaryDto[],
    projectUuid?: string,
    groupName?: string,
    groupPurpose?: string
  ) {
    this.logger.log(`Creating bulk beneficiaries with group: ${groupName}`);
    const trimmedGroupName = groupName?.trim();

    if (trimmedGroupName) {
      const existingGroup = await this.prisma.beneficiaryGroup.findFirst({
        where: { name: trimmedGroupName },
      });

      if (existingGroup) {
        throw new RpcException(
          `Beneficiary group "${trimmedGroupName}" already exists.`
        );
      }
    }

    const createBulkResponse = await this.createBulk(dtos, projectUuid);

    if (!trimmedGroupName || !createBulkResponse?.beneficiariesData?.length) {
      return createBulkResponse;
    }

    const groupData = {
      name: trimmedGroupName,
    } as any;
    if (groupPurpose) groupData.groupPurpose = groupPurpose;
    const group = await this.prisma.beneficiaryGroup.create({
      data: groupData,
    });

    await this.prisma.groupedBeneficiaries.createMany({
      data: createBulkResponse.beneficiariesData.map(({ uuid }) => ({
        beneficiaryGroupId: group.uuid,
        beneficiaryId: uuid,
      })),
    });

    this.ssePublisher.publishEvent('beneficiary.event', group);

    if (projectUuid) {
      const groupDetails = {
        projectId: projectUuid,
        beneficiaryGroupId: group.uuid,
      };
      await this.assignBeneficiaryGroupToProject(groupDetails);
    }

    return {
      ...createBulkResponse,
      group,
    };
  }

  async createBulkBeneficiaries(
    dtos: CreateBeneficiaryDto[],
    projectUuid?: string,
    conditional?: boolean
  ) {
    try {
      const result = this.createBulk(dtos, projectUuid, conditional);
      this.eventEmitter.emit(
        BeneficiaryEvents.IMPORTED_TEMP_BENEFICIARIES_FROM_EXCEL,
        {
          projectUuid: null,
        }
      );
      return result;
    } catch (error) {
      this.logger.error(error.message);
    }
  }
  async syncProjectStats(projectUuid) {
    return await this.eventEmitter.emit(BeneficiaryEvents.BENEFICIARY_CREATED, {
      projectUuid,
    });
  }
  async createBulkWithQueue(
    beneficiaries: CreateBeneficiaryDto[],
    allData?: any
  ) {
    let uniqueGroupKeys = [];
    const ignoreExisting = allData?.ignoreExisting;
    const validateBeneficiaries = async (
      batch: CreateBeneficiaryDto[],
      prisma: PrismaService
    ) => {
      const walletAddresses = batch
        .map((beneficiary) => beneficiary.walletAddress)
        .filter(Boolean);

      // Find duplicate phone numbers
      const duplicatePhones = await checkPhoneNumber(batch, prisma);
      // Find duplicate wallet addresses if provided
      const duplicateWallets =
        walletAddresses.length > 0
          ? await checkWalletAddress(batch, prisma)
          : [];

      this.logger.log(`
        Found ${duplicatePhones.length
        } existing beneficiaries phone numbers i: ${duplicatePhones.join(', ')}
        Found ${duplicateWallets.length
        } existing beneficiaries wallet addresses: ${duplicateWallets.join(
          ', '
        )}
        `);

      if (!ignoreExisting) {
        if (duplicatePhones.length > 0) {
          throw new RpcException({
            message: `[DUPLICATE_PHONE_NUMBERS_IN_BATCH] Duplicate phone numbers: ${duplicatePhones.join(
              ', '
            )}`,
            code: 'DUPLICATE_PHONE_NUMBERS_IN_BATCH',
            params: { phones: duplicatePhones.join(', ') },
          });
        }

        if (duplicateWallets.length > 0) {
          throw new RpcException({
            message: `[DUPLICATE_WALLET_ADDRESSES_IN_BATCH] Duplicate wallet addresses: ${duplicateWallets.join(
              ', '
            )}`,
            code: 'DUPLICATE_WALLET_ADDRESSES_IN_BATCH',
            params: { wallets: duplicateWallets.join(', ') },
          });
        }
      } else {
        // Filter out duplicates if `ignoreExisting` is true
        return batch.filter(
          (beneficiary) =>
            !duplicatePhones.includes(beneficiary.piiData.phone) &&
            !duplicateWallets.includes(beneficiary.walletAddress)
        );
      }

      return batch;
    };

    const filteredBeneficiaries = await validateBeneficiaries(
      beneficiaries,
      this.prisma
    );

    if (allData?.automatedGroupOption?.createAutomatedGroup === true) {
      uniqueGroupKeys = [
        ...new Set(
          filteredBeneficiaries.map(
            (b) => b[allData?.automatedGroupOption?.groupKey.toLowerCase()]
          )
        ),
      ];
      // Utility function to sanitize input by removing special characters

      // Sanitize and map uniqueGroupKeys to groupData
      const groupData = uniqueGroupKeys.map((g) => ({
        name: sanitizeNonAlphaNumericValue(g),
      }));


      await this.prisma.beneficiaryGroup.createManyAndReturn({
        data: groupData,
        skipDuplicates: true,
      });
    }
    // Break beneficiaries into batches
    const batches = createBatches(filteredBeneficiaries, BATCH_SIZE);

    this.logger.log(`Creating ${batches.length} batches of beneficiaries ${filteredBeneficiaries.length}`);

    const bulkQueueData = batches.map((batch, index) => ({
      name: BeneficiaryJobs.IMPORT_BENEFICIARY_LARGE_QUEUE,
      data: {
        data: batch,
        projectUUID: allData?.projectUUID,
        ignoreExisting: allData?.ignoreExisting,
        totalBatches: batches.length,
        batchNumber: index,
        automatedGroupOption: allData?.automatedGroupOption,
      },
      opts: {
        // jobId: randomUUID(),
        attempts: 3,
        removeOnComplete: true,
        removeOnFail: true,
      },
    }));

    // Using addBulk to add multiple jobs to the queue
    await this.beneficiaryQueue.addBulk(bulkQueueData);

    return {
      success: true,
      message: 'Upload in Progress. Data will be listed soon.',
    };
  }

  async checkWalletAddress(dtos) {
    const wallets = dtos.map((dto) => dto.walletAddress);
    const ben = await this.prisma.beneficiary.findMany({
      where: {
        walletAddress: {
          in: wallets,
        },
      },
    });
    return ben;
  }

  async checkPhoneNumber(dtos) {
    const phoneNumber = dtos.map((dto) => dto.piiData.phone.toString());
    const ben = await this.prisma.beneficiaryPii.findMany({
      where: {
        phone: {
          in: phoneNumber,
        },
      },
    });

    return ben ? ben.map((p) => p.phone) : [];
  }

  async listReferredBen({ bendata }) {
    const uuids = bendata.data.map((item) => item.uuid);
    let result = {};
    const newdata = await this.prisma.beneficiary.findMany({
      where: {
        uuid: {
          in: uuids,
        },
      },
    });
    if (newdata.length > 0) {
      const mergedData = await this.mergePIIData(newdata);
      result = mergedData;
    }

    return { result, meta: bendata.meta };
  }

  async getTotalCount({ projectId }) {
    const benTotal = await this.prisma.beneficiaryProject.count({
      where: {
        projectId,
      },
    });

    const vendorTotal = await this.prisma.projectVendors.count({
      where: {
        projectId,
      },
    });

    return this.client.send(
      { cmd: 'rahat.jobs.project.redemption_stats', uuid: projectId },
      { benTotal, vendorTotal }
    );

    // return { benTotal, vendorTotal };
  }

  async getProjectSpecificData(data) {
    const { benId, projectId } = data;
    const benData = await this.findOne(benId);
    if (benData)
      return this.client.send(
        { cmd: BeneficiaryJobs.GET, uuid: projectId },
        { uuid: benId, data: benData }
      );
    return benData;
  }

  async addGroup(dto: CreateBeneficiaryGroupsDto) {
    const benGroup = await this.prisma.beneficiaryGroup.findFirst({
      where: {
        name: dto.name,
      },
    });

    if (benGroup) {
      throw new RpcException({
        message:
          '[BENEFICIARY_GROUP_ALREADY_EXISTS] Beneficiary group already exist.',
        code: 'BENEFICIARY_GROUP_ALREADY_EXISTS',
      });
    }

    const group = await this.prisma.beneficiaryGroup.create({
      data: {
        name: dto.name,
        ...(dto.groupPurpose && {
          groupPurpose: dto.groupPurpose as GroupPurpose,
        }),
      },
    });

    const createPayload = dto.beneficiaries.map((d) => ({
      beneficiaryGroupId: group.uuid,
      beneficiaryId: d.uuid,
    }));

    const groupedBeneficiaries =
      await this.prisma.groupedBeneficiaries.createMany({
        data: createPayload,
      });

    //assign to project
    if (dto?.projectId) {
      const payload = {
        beneficiaryGroupId: group.uuid,
        projectId: dto.projectId,
      };
      await await this.assignBeneficiaryGroupToProject(payload);
    }
    this.ssePublisher.publishEvent('beneficiary.group.event', group);
    return {
      ...groupedBeneficiaries,
      group,
    };
  }

  // used by AA inkind walk-in redemption
  async addBeneficiariesToGroup(dto: AddBeneficiariesToGroupDto) {
    const { groupUuid, beneficiaries } = dto;
    this.logger.log(
      `Adding beneficiaries to group ${groupUuid}: ${beneficiaries
        .map((b) => b.uuid)
        .join(', ')}`
    );

    // Verify the group exists
    const group = await this.prisma.beneficiaryGroup.findUnique({
      where: { uuid: groupUuid },
    });

    if (!group) {
      throw new RpcException({
        message: '[BENEFICIARY_GROUP_NOT_FOUND] Beneficiary group not found.',
        code: 'BENEFICIARY_GROUP_NOT_FOUND',
      });
    }

    // Get existing beneficiary UUIDs in the group to avoid duplicates
    const existingGroupedBeneficiaries =
      await this.prisma.groupedBeneficiaries.findMany({
        where: {
          beneficiaryGroupId: groupUuid,
          deletedAt: null,
        },
        select: { beneficiaryId: true },
      });

    const existingBeneficiaryIds = new Set(
      existingGroupedBeneficiaries.map((gb) => gb.beneficiaryId)
    );

    // Filter out beneficiaries that are already in the group
    const newBeneficiaries = beneficiaries.filter(
      (b) => !existingBeneficiaryIds.has(b.uuid)
    );

    if (newBeneficiaries.length === 0) {
      return {
        isSucessful: true,
        message: 'All beneficiaries are already in the group.',
        added: 0,
        group,
      };
    }

    // Verify all beneficiaries exist
    const beneficiaryUuids = newBeneficiaries.map((b) => b.uuid);
    const existingBeneficiaries = await this.prisma.beneficiary.findMany({
      where: {
        uuid: { in: beneficiaryUuids },
        deletedAt: null,
      },
      select: { uuid: true },
    });

    const foundUuids = new Set(existingBeneficiaries.map((b) => b.uuid));
    const notFoundUuids = beneficiaryUuids.filter(
      (uuid) => !foundUuids.has(uuid)
    );

    if (notFoundUuids.length > 0) {
      throw new RpcException({
        message: `[BENEFICIARIES_NOT_FOUND] Beneficiaries not found: ${notFoundUuids.join(
          ', '
        )}`,
        code: 'BENEFICIARIES_NOT_FOUND',
        params: { uuids: notFoundUuids.join(', ') },
      });
    }

    // Create the grouped beneficiaries
    const createPayload = newBeneficiaries.map((b) => ({
      beneficiaryGroupId: groupUuid,
      beneficiaryId: b.uuid,
    }));

    const result = await this.prisma.groupedBeneficiaries.createMany({
      data: createPayload,
      skipDuplicates: true,
    });

    return {
      added: result.count,
      success: true,
      group,
    };
  }

  async uploadBeneficiariesToGroup(
    dtos: CreateBeneficiaryDto[],
    groupUuid: string
  ): Promise<{
    created: number;
    updated: number;
    addedToGroup: number;
    group: any;
  }> {
    const group = await this.prisma.beneficiaryGroup.findUnique({
      where: { uuid: groupUuid },
    });
    if (!group) {
      throw new RpcException({
        message: '[BENEFICIARY_GROUP_NOT_FOUND] Beneficiary group not found.',
        code: 'BENEFICIARY_GROUP_NOT_FOUND',
        params: { groupUuid },
      });
    }

    const createdUuids: string[] = [];
    const updatedUuids: string[] = [];

    for (const dto of dtos) {
      try {
        let existing = null;

        if (dto.uuid) {
          existing = await this.prisma.beneficiary.findUnique({
            where: { uuid: dto.uuid },
            include: { pii: true },
          });
        }

        if (existing && !existing.deletedAt) {
          await this._updateBeneficiaryFromDto(existing, dto);
          updatedUuids.push(existing.uuid);
        } else {
          const created = await this._createBeneficiaryFromDto(dto);
          createdUuids.push(created.uuid);
        }
      } catch (error) {
        this.logger.error(
          `Error processing beneficiary uuid=${dto.uuid}: ${(error as Error).message
          }`
        );
        // continue — don't fail entire import for one row
      }
    }

    const allUuids = [...createdUuids, ...updatedUuids];

    if (allUuids.length > 0) {
      await this.prisma.groupedBeneficiaries.createMany({
        data: allUuids.map((beneficiaryId) => ({
          beneficiaryGroupId: groupUuid,
          beneficiaryId,
        })),
        skipDuplicates: true,
      });
    }

    // add benf into project benf group
    const benfGroupProject = await this.prisma.beneficiaryGroupProject.findMany(
      {
        where: {
          beneficiaryGroupId: groupUuid,
        },
      }
    );

    if (benfGroupProject.length > 0) {
      for (const bgp of benfGroupProject) {
        const projectId = bgp.projectId;
        const benfProjectData = allUuids.map((beneficiaryId) => ({
          projectId,
          beneficiaryId,
        }));

        await this.prisma.beneficiaryProject.createMany({
          data: benfProjectData,
          skipDuplicates: true,
        });
      }
    }

    await this.groupSyncService.syncGroup(groupUuid);

    return {
      created: createdUuids.length,
      updated: updatedUuids.length,
      addedToGroup: allUuids.length,
      group,
    };
  }

  private async _createBeneficiaryFromDto(
    dto: CreateBeneficiaryDto
  ): Promise<{ uuid: string }> {
    const { piiData, multiChainWallets, ...rest } = dto;

    const phone = piiData?.phone?.toString();
    if (phone) {
      await this.beneficiaryUtilsService.ensureUniquePhone(phone);
    }

    const uuid = rest.uuid ?? (uuidv4() as UUID);

    const { walletAddress } =
      await this.beneficiaryUtilsService.ensureValidWalletAddress(
        rest.walletAddress
      );

    return this.prisma.$transaction(async (tx) => {
      const ben = await tx.beneficiary.create({
        data: { ...rest, uuid, walletAddress },
      });

      await tx.beneficiaryPii.create({
        data: {
          beneficiaryId: ben.id,
          name: piiData?.name ?? null,
          phone: piiData?.phone
            ? piiData.phone.toString()
            : BeneficiaryConstants.UNPHONED_PLACEHOLDER,
          extras: piiData?.extras ?? {},
        },
      });

      if (
        multiChainWallets &&
        Array.isArray(multiChainWallets) &&
        multiChainWallets.length > 0
      ) {
        this.logger.log(
          `[CREATE] Persisting ${multiChainWallets.length} multi-chain wallet(s) via database storage`
        );
        for (const wallet of multiChainWallets) {
          await tx.walletAddress.update({
            where: { address: wallet.address },
            data: { entityId: ben.uuid },
          });
        }
        this.logger.log(`[CREATE] Wallets persisted via database storage`);
      } else {
        this.logger.log('[CREATE] No multi-chain wallets to persist');
      }

      return { uuid: ben.uuid };
    });
  }

  private async _updateBeneficiaryFromDto(
    existing: any,
    dto: CreateBeneficiaryDto
  ): Promise<void> {
    const updateData: Record<string, any> = {};

    if (dto.gender !== undefined) updateData.gender = dto.gender;
    if (dto.location !== undefined) updateData.location = dto.location;
    if (dto.latitude !== undefined) updateData.latitude = dto.latitude;
    if (dto.longitude !== undefined) updateData.longitude = dto.longitude;
    if (dto.notes !== undefined) updateData.notes = dto.notes;
    if (dto.bankedStatus !== undefined)
      updateData.bankedStatus = dto.bankedStatus;
    if (dto.internetStatus !== undefined)
      updateData.internetStatus = dto.internetStatus;
    if (dto.phoneStatus !== undefined) updateData.phoneStatus = dto.phoneStatus;
    if (dto.birthDate !== undefined) updateData.birthDate = dto.birthDate;
    if (dto.age !== undefined) updateData.age = dto.age;
    if (dto.extras)
      updateData.extras = { ...(existing.extras ?? {}), ...dto.extras };

    if (Object.keys(updateData).length > 0) {
      await this.prisma.beneficiary.update({
        where: { uuid: existing.uuid },
        data: updateData,
      });
    }

    if (dto.piiData) {
      const piiUpdates: Record<string, any> = {};

      if (dto.piiData.name !== undefined) piiUpdates.name = dto.piiData.name;
      if (dto.piiData.phone !== undefined) piiUpdates.phone = dto.piiData.phone;
      if (dto.piiData.email !== undefined) piiUpdates.email = dto.piiData.email;

      if (dto.piiData.extras !== undefined) {
        piiUpdates.extras = {
          ...(existing.pii?.extras ?? {}),
          ...dto.piiData.extras,
        };
      }

      if (Object.keys(piiUpdates).length > 0 && existing.pii) {
        await this.prisma.beneficiaryPii.update({
          where: { beneficiaryId: existing.id },
          data: piiUpdates,
        });
      }
    }
  }

  async getOneGroup(
    uuid: string,
    dto?: ListBeneficiariesByGroupDto
  ): Promise<GroupWithValidationAA> {
    const group = await this.prisma.beneficiaryGroup.findUnique({
      where: {
        uuid: uuid,
      },
      include: {
        groupedBeneficiaries: {
          where: {
            deletedAt: null,
          },
          include: {
            Beneficiary: {
              include: {
                pii: true,
                bankAccount: true,
              },
            },
          },
        },
        beneficiaryGroupProject: {
          select: {
            Project: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    });

    if (!group) {
      throw new RpcException({
        message: '[BENEFICIARY_GROUP_NOT_FOUND] Group not found',
        code: 'BENEFICIARY_GROUP_NOT_FOUND',
      });
    }

    const benIds = group?.groupedBeneficiaries.map(
      (ben) => ben.Beneficiary.uuid
    );

    const walletDetails =
      await this.beneficiaryUtilsService.fetchBeneficiaryWalletDetails(benIds);
    const walletMap = new Map<
      string,
      { address: string; chainType: string }[]
    >();
    for (const wallet of walletDetails) {
      const existing = walletMap.get(wallet.entityId) || [];
      existing.push({ address: wallet.address, chainType: wallet.chainType });
      walletMap.set(wallet.entityId, existing);
    }

    // If groupPurpose is not found and groupedBeneficiaries is empty, return group with isGroupValidForAA as false
    if (!group.groupPurpose || !group.groupedBeneficiaries?.length) {
      const emptyResult: GroupWithValidationAA = {
        ...group,
        isGroupValidForAA: false,
        isAnyBeneficiaryInvalid: false,
      };
      return this.applyGroupBeneficiaryPagination(uuid, emptyResult, dto);
    }

    const updatedGroupDetails = {
      ...group,
      groupedBeneficiaries: group.groupedBeneficiaries.map((item) => ({
        ...item,
        Beneficiary: {
          ...item.Beneficiary,
          walletAddressDetails: walletMap.get(item.Beneficiary.uuid),
        },
      })),
    };


    // If group is found, check if it is valid for AA
    const finalData = {
      ...updatedGroupDetails,
      isGroupValidForAA: await this.isGroupValidForAA(group.uuid),
    };

    // Check if any beneficiary has invalid account or phone number
    let isAnyBeneficiaryInvalid = false;

    // Only check for errors if groupPurpose is not COMMUNICATION and group is not valid for AA
    if (
      finalData.groupPurpose !== GroupPurpose.COMMUNICATION &&
      !finalData.isGroupValidForAA
    ) {
      for (const bef of finalData.groupedBeneficiaries) {
        const extras = bef.Beneficiary.extras as Record<string, any>;
        if (extras?.error) {
          isAnyBeneficiaryInvalid = true;
          break;
        }
      }
    }

    const result: GroupWithValidationAA = {
      ...finalData,
      isAnyBeneficiaryInvalid,
    };
    return this.applyGroupBeneficiaryPagination(uuid, result, dto);
  }

  // Overrides groupedBeneficiaries with a paginated/searched page when dto requests it, leaving the default (unpaginated) response untouched otherwise.
  private async applyGroupBeneficiaryPagination(
    uuid: string,
    result: GroupWithValidationAA,
    dto?: ListBeneficiariesByGroupDto
  ): Promise<GroupWithValidationAA> {
    if (!dto || !(dto.page || dto.perPage || dto.name)) {
      return result;
    }

    const { page, perPage, name, sort = 'createdAt', order = 'desc' } = dto;
    const where: any = { beneficiaryGroupId: uuid, deletedAt: null };
    if (name) {
      where.Beneficiary = {
        pii: { name: { contains: name, mode: 'insensitive' } },
      };
    }

    const paginatedGroupedBeneficiaries = await paginate(
      this.rsprisma.groupedBeneficiaries,
      {
        where,
        include: {
          Beneficiary: {
            include: {
              pii: true,
              bankAccount: true,
            },
          },
        },
        orderBy: [{ [sort]: order }, { uuid: 'desc' }],
      },
      { page, perPage }
    );

    // Fetch wallet details for paginated beneficiaries
    const benIds = paginatedGroupedBeneficiaries.data.map(
      (ben: any) => ben.Beneficiary.uuid
    );
    const walletDetails =
      await this.beneficiaryUtilsService.fetchBeneficiaryWalletDetails(benIds);
    const walletMap = new Map<
      string,
      { address: string; chainType: string }[]
    >();
    for (const wallet of walletDetails) {
      const existing = walletMap.get(wallet.entityId) || [];
      existing.push({ address: wallet.address, chainType: wallet.chainType });
      walletMap.set(wallet.entityId, existing);
    }

    const paginatedWithWalletDetails = paginatedGroupedBeneficiaries.data.map(
      (item: any) => ({
        ...item,
        Beneficiary: {
          ...item.Beneficiary,
          walletAddressDetails: walletMap.get(item.Beneficiary.uuid),
        },
      })
    );

    const response = {
      ...result,
      groupedBeneficiaries: paginatedWithWalletDetails,
      meta: paginatedGroupedBeneficiaries.meta,
    };
    return response as GroupWithValidationAA;
  }

  async isGroupValidForAA(uuid: string) {
    const benfGroup = await this.prisma.beneficiaryGroup.findUnique({
      where: {
        uuid: uuid,
      },
      include: {
        groupedBeneficiaries: {
          where: {
            deletedAt: null,
          },
          include: {
            Beneficiary: {
              include: {
                pii: true,
              },
            },
          },
        },
      },
    });

    const purpose = benfGroup?.groupPurpose;
    if (!purpose) {
      this.logger.warn('Group purpose is required for AA project.');
      return false;
    }

    const benfsInGroup = benfGroup.groupedBeneficiaries?.map(
      (d) => d.Beneficiary
    );

    if (!benfsInGroup) return false;

    switch (purpose) {
      case GroupPurpose.BANK_TRANSFER:
        return benfsInGroup.every(
          (benf) => (benf.extras as any)?.validBankAccount
        );
      case GroupPurpose.MOBILE_MONEY:
        return benfsInGroup.every(
          (benf) => (benf.extras as any)?.validPhoneNumber
        );
      case GroupPurpose.COMMUNICATION:
        return true; // groups with COMMUNICATION purpose can be valid without specific checks
      case GroupPurpose.GENERAL:
        return true; // groups with GENERAL purpose can be valid without specific checks
      default:
        this.logger.error(`Invalid group purpose provided: ${purpose}`);
        return false;
    }
  }

  async groupAttributesCheck(uuid: string) {
    const benfGroup = await this.getOneGroup(uuid);

    if (benfGroup.isGroupValidForAA) {
      return {
        success: true,
        message: 'Group has valid beneficiaries',
      };
    }

    const groupPurpose = benfGroup?.groupPurpose;
    switch (groupPurpose) {
      case GroupPurpose.MOBILE_MONEY: {
        return this.groupPhoneCheck(uuid, benfGroup);
      }
      case GroupPurpose.BANK_TRANSFER: {
        return this.groupAccountCheck(uuid, benfGroup);
      }
      default: {
        this.logger.error(`Invalid group purpose: ${groupPurpose}`);
        return {
          success: false,
          message: `Invalid group purpose: ${groupPurpose}.`,
        };
      }
    }
  }

  // Forcefully invalidates all beneficiaries in a group for the group's
  // purpose (bank or phone). Does NOT trigger re-validation itself —
  // groupAttributesCheck (the existing revalidate action) is called
  // separately by the caller once this has reset the state.
  async groupForceInvalidate(uuid: string) {
    const benfGroup = await this.getOneGroup(uuid);
    const groupPurpose = benfGroup?.groupPurpose;

    switch (groupPurpose) {
      case GroupPurpose.MOBILE_MONEY:
      case GroupPurpose.BANK_TRANSFER:
        await this.forceInvalidateGroup(uuid, groupPurpose, benfGroup);
        this.ssePublisher.publishEvent('beneficiary.group.event', benfGroup);
        return {
          success: true,
          message: `Beneficiaries in group have been invalidated for ${groupPurpose}.`,
        };
      default:
        return {
          success: false,
          message: `Force invalidate is not supported for group purpose: ${groupPurpose}.`,
        };
    }
  }

  private async forceInvalidateGroup(
    uuid: string,
    groupPurpose: GroupPurpose,
    benfGroup: GroupWithValidationAA
  ) {
    const benfsInGroup =
      benfGroup.groupedBeneficiaries?.map((d) => d.Beneficiary) ?? [];

    if (!benfsInGroup.length) return;

    if (groupPurpose === GroupPurpose.MOBILE_MONEY) {
      // groupPhoneCheck (and isGroupValidForAA) only look at
      // extras.validPhoneNumber, so clearing it is enough to force a
      // re-check for every beneficiary, valid or not.
      await this.prisma.$transaction(
        benfsInGroup.map((benf) => {
          const cleanExtras = { ...(benf.extras as Record<string, unknown>) };
          delete cleanExtras.validPhoneNumber;
          delete cleanExtras.error;
          return this.prisma.beneficiary.update({
            where: { uuid: benf.uuid },
            data: { extras: cleanExtras as any },
          });
        })
      );

      this.logger.log(
        `Force-invalidated phone validation for ${benfsInGroup.length} beneficiaries in group: ${uuid}`
      );
      return;
    }

    // BANK_TRANSFER: two things need resetting, both required.
    // 1. extras.validBankAccount — isGroupValidForAA reads this; if left
    //    true, groupAttributesCheck short-circuits before re-checking.
    // 2. bankAccount.isValid — groupAccountCheck's requeue filter reads
    //    this (not extras.validBankAccount) to decide who to re-queue.
    await this.prisma.$transaction(
      benfsInGroup.map((benf) => {
        const cleanExtras = { ...(benf.extras as Record<string, unknown>) };
        delete cleanExtras.validBankAccount;
        delete cleanExtras.bankedStatus;
        delete cleanExtras.error;
        return this.prisma.beneficiary.update({
          where: { uuid: benf.uuid },
          data: { bankedStatus: 'UNBANKED', extras: cleanExtras as any },
        });
      })
    );

    await this.prisma.beneficiaryBankAccount.updateMany({
      where: { beneficiaryId: { in: benfsInGroup.map((benf) => benf.uuid) } },
      data: { isValid: false },
    });

    this.logger.log(
      `Force-invalidated bank validation for ${benfsInGroup.length} beneficiaries in group: ${uuid}`
    );
  }

  async groupPhoneCheck(uuid: string, benfGroup: GroupWithValidationAA) {
    const benfsInGroup = benfGroup.groupedBeneficiaries
      ?.map((d) => d.Beneficiary)
      .filter((benf) => !(benf.extras as any)?.validPhoneNumber);
    const batchId = uuidv4();

    this.logger.log(
      `Group phone check for group: ${uuid} with ${benfsInGroup.length} beneficiaries`
    );

    const bulkQueueData = benfsInGroup.map((benf) => ({
      name: BeneficiaryJobs.CHECK_BENEFICIARY_PHONE_NUMBER,
      data: {
        uuid: benf.uuid,
        phone: (benf.pii as BeneficiaryPii)?.phone,
        groupValidation: {
          groupUuid: uuid,
          batchId,
          total: benfsInGroup.length,
        },
      },
      opts: {
        attempts: 3,
        removeOnComplete: true,
      },
    }));

    await this.beneficiaryQueue.addBulk(bulkQueueData);

    return {
      success: true,
      message: 'Phone number check in progress. Data will be listed soon.',
    };
  }

  async groupAccountCheck(uuid: string, benfGroup: GroupWithValidationAA) {
    const benfsWithBankInfo =
      benfGroup.groupedBeneficiaries
        ?.map((d) => d.Beneficiary)
        .filter((benf) => (benf.extras as any)?.bank_ac_number) ?? [];

    if (benfsWithBankInfo.length === 0) {
      this.logger.log(
        `No beneficiaries with bank account info for group: ${uuid}`
      );
      return;
    }

    // Single DB query: fetch only beneficiaries in this group that still need
    // validation (no bank account record OR existing record has isValid=false).
    // Avoids loading benfGroup data into a large IN list — uses a correlated
    // subquery/join in Prisma via the relation filter on GroupedBeneficiaries.
    const benfsNeedingCheck = await this.prisma.groupedBeneficiaries.findMany({
      where: {
        beneficiaryGroupId: uuid,
        Beneficiary: {
          NOT: {
            bankAccount: { isValid: true },
          },
        },
      },
      select: {
        Beneficiary: {
          select: { uuid: true },
        },
      },
    });
    const needsCheckIds = new Set(
      benfsNeedingCheck.map((g) => g.Beneficiary.uuid)
    );

    // Intersect with benfsWithBankInfo so only those that have bank details are queued
    const benfsInGroup = benfsWithBankInfo.filter((benf) =>
      needsCheckIds.has(benf.uuid)
    );
    const batchId = uuidv4();

    this.logger.log(
      `Group account check for group: ${uuid} — queuing ${benfsInGroup.length
      } (skipping ${benfsWithBankInfo.length - benfsInGroup.length
      } already validated)`
    );

    const errorBenfs = benfsInGroup.filter(
      (benf) =>
        (benf.extras as Record<string, unknown>)?.bankedStatus === 'ERROR'
    );

    if (errorBenfs.length) {
      await this.prisma.$transaction(
        errorBenfs.map((benf) => {
          const cleanExtras = { ...(benf.extras as Record<string, unknown>) };
          delete cleanExtras.bankedStatus;
          delete cleanExtras.error;
          delete cleanExtras.validBankAccount;
          return this.prisma.beneficiary.update({
            where: { uuid: benf.uuid },
            data: { bankedStatus: 'UNBANKED', extras: cleanExtras as any },
          });
        })
      );
    }

    const bulkQueueData = benfsInGroup.map((benf) => ({
      name: BeneficiaryJobs.CHECK_BENEFICIARY_BANK_ACCOUNT,
      data: {
        uuid: benf.uuid,
        walletAddress: benf.walletAddress,
        groupValidation: {
          groupUuid: uuid,
          batchId,
          total: benfsInGroup.length,
        },
        extras: {
          bank_name: (benf.extras as any)?.bank_name as string,
          bank_ac_name: (benf.extras as any)?.bank_ac_name as string,
          bank_ac_number: (benf.extras as any)?.bank_ac_number as string,
        },
      },
      opts: {
        attempts: 3,
        removeOnComplete: true,
      },
    }));

    await this.bankCheckQueue.addBulk(bulkQueueData);

    return {
      success: true,
      message: 'Account check in progress. Data will be listed soon.',
    };
  }

  async getGroupBankCheckStatus(uuid: string) {
    const benfs = await this.prisma.groupedBeneficiaries.findMany({
      where: { beneficiaryGroupId: uuid },
      select: { Beneficiary: { select: { extras: true, bankedStatus: true } } },
    });

    const total = benfs.length;
    const { success, failed } = benfs.reduce(
      (acc, b) => {
        const e = b.Beneficiary.extras as Record<string, unknown>;
        if (e?.validBankAccount === true) acc.success++;
        else if (e?.bankedStatus === 'ERROR') acc.failed++;
        return acc;
      },
      { success: 0, failed: 0 }
    );
    const pending = total - success - failed;

    return { total, success, failed, pending };
  }

  async getBeneficiaryBankAccount(payload: {
    uuid?: string;
    walletAddress?: string;
  }) {
    const { uuid, walletAddress } = payload || {};

    if (!uuid && !walletAddress) {
      throw new RpcException({
        message:
          '[BENEFICIARY_UUID_OR_WALLET_REQUIRED] Either beneficiary uuid or walletAddress is required',
        code: 'BENEFICIARY_UUID_OR_WALLET_REQUIRED',
      });
    }

    let beneficiaryUuid = uuid;
    if (!beneficiaryUuid) {
      const benf = await this.rsprisma.beneficiary.findUnique({
        where: { walletAddress },
        select: { uuid: true },
      });

      if (!benf) {
        throw new RpcException({
          message: '[BENEFICIARY_NOT_FOUND] Beneficiary not found',
          code: 'BENEFICIARY_NOT_FOUND',
        });
      }

      beneficiaryUuid = benf.uuid;
    }

    return this.prisma.beneficiaryBankAccount.findUnique({
      where: { beneficiaryId: beneficiaryUuid },
    });
  }

  async getGroupBeneficiariesFailedAccount(uuid: string) {
    return this.prisma.groupedBeneficiaries.findMany({
      where: {
        beneficiaryGroupId: uuid,
        Beneficiary: {
          extras: {
            path: ['error'],
            not: null,
          },
        },
      },
      select: {
        beneficiaryGroup: {
          select: {
            name: true,
          },
        },
        Beneficiary: {
          include: {
            pii: {
              select: {
                name: true,
                phone: true,
              },
            },
          },
        },
      },
    });
  }

  async removeOneGroup(uuid: string) {
    const benfGroup = await this.prisma.beneficiaryGroup.findUnique({
      where: {
        uuid,
        deletedAt: null,
      },
    });
    if (!benfGroup)
      throw new RpcException({
        message:
          '[BENEFICIARY_GROUP_NOT_FOUND_OR_DELETED] Beneficiary group not found or already deleted.',
        code: 'BENEFICIARY_GROUP_NOT_FOUND_OR_DELETED',
      });

    const group = await this.prisma.beneficiaryGroup.update({
      where: {
        uuid: uuid,
      },
      data: {
        deletedAt: new Date(),
      },
    });
    this.ssePublisher.publishEvent('beneficiary.group.event', { uuid });

    return group;
  }

  async deleteOneGroup(uuid: string) {

    this.logger.log(`Attempting to delete group with UUID: ${uuid}`);

    const benefGroup = await this.prisma.beneficiaryGroup.findUnique({
      where: { uuid, deletedAt: null },
    });

    if (!benefGroup) {
      this.logger.warn(`Group not found or already deleted: ${uuid}`);
      throw new RpcException({
        message:
          '[BENEFICIARY_GROUP_NOT_FOUND_OR_DELETED] Beneficiary group not found or has already been deleted.',
        code: 'BENEFICIARY_GROUP_NOT_FOUND_OR_DELETED',
      });
    }

    const groupProjects = await this.prisma.beneficiaryGroupProject.findMany({
      where: { beneficiaryGroupId: uuid },
    });

    if (groupProjects.length > 0) {
      this.logger.warn(`Group ${uuid} is linked to projects.`);
      throw new RpcException({
        message:
          '[CANNOT_DELETE_GROUP_ASSIGNED_TO_PROJECT] Cannot delete group: it is currently assigned to one or more projects. Please remove the group from all projects first.',
        code: 'CANNOT_DELETE_GROUP_ASSIGNED_TO_PROJECT',
      });
    }

    const groupedBeneficiaries =
      await this.prisma.groupedBeneficiaries.findMany({
        where: { beneficiaryGroupId: uuid },
        select: { beneficiaryId: true },
      });

    const beneficiaryIds = [
      ...new Set(groupedBeneficiaries.map((b) => b.beneficiaryId)),
    ];

    if (beneficiaryIds.length === 0) {
      await this.prisma.beneficiaryGroup.delete({ where: { uuid } });
      this.ssePublisher.publishEvent('beneficiary.group.event', { uuid });

      return { message: 'Group successfully deleted (group was empty).' };
    }

    const [assignedToOtherGroups, assignedToProjects] = await Promise.all([
      this.prisma.groupedBeneficiaries.findMany({
        where: {
          beneficiaryGroupId: { not: uuid },
          beneficiaryId: { in: beneficiaryIds },
        },
        select: { beneficiaryId: true },
      }),
      this.prisma.beneficiaryProject.findMany({
        where: { beneficiaryId: { in: beneficiaryIds } },
        select: { beneficiaryId: true },
      }),
    ]);

    const allAssignedBeneficiaryIds = [
      ...new Set([
        ...assignedToOtherGroups.map((b) => b.beneficiaryId),
        ...assignedToProjects.map((b) => b.beneficiaryId),
      ]),
    ];

    const unassignedBeneficiaryIds = beneficiaryIds.filter(
      (id) => !allAssignedBeneficiaryIds.includes(id)
    );

    await this.prisma.$transaction([
      this.prisma.beneficiaryPii.deleteMany({
        where: { beneficiary: { uuid: { in: unassignedBeneficiaryIds } } },
      }),
      this.prisma.groupedBeneficiaries.deleteMany({
        where: { beneficiaryGroupId: uuid },
      }),
      this.prisma.beneficiary.deleteMany({
        where: { uuid: { in: unassignedBeneficiaryIds } },
      }),
      this.prisma.beneficiaryGroup.delete({
        where: { uuid },
      }),
    ]);
    this.ssePublisher.publishEvent('beneficiary.group.event', { uuid });
    return {
      message: 'Group and all associated beneficiaries successfully deleted.',
    };
  }

  async getAllGroups(dto: ListBeneficiaryGroupDto) {
    const orderBy: Record<string, 'asc' | 'desc'> = {};
    orderBy[dto.sort] = dto.order;
    const projectUUID = dto.projectId;

    const where: any = projectUUID
      ? {
        deletedAt: null,
        beneficiaryGroupProject:
          projectUUID === 'NOT_ASSGNED'
            ? {
              none: {},
            }
            : {
              some: {
                projectId: projectUUID,
              },
            },
      }
      : {
        deletedAt: null,
      };

    const groupName = dto.groupName?.trim();
    if (groupName) {
      where.name = { contains: groupName, mode: 'insensitive' };
    }

    const data = await paginate(
      this.prisma.beneficiaryGroup,
      {
        where,
        select: {
          id: true,
          uuid: true,
          name: true,
          groupPurpose: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              groupedBeneficiaries: {
                where: {
                  deletedAt: null,
                },
              },
            },
          },
          beneficiaryGroupProject: {
            select: {
              Project: {
                select: {
                  id: true,
                  name: true,
                },
              },
              deletedAt: true,
            },
            where: {
              deletedAt: null,
            },
          },
        },
        orderBy,
      },
      {
        page: dto.page,
        perPage: dto.perPage,
      }
    );

    const d = await Promise.all(
      data.data.map(async (group: any) => {
        return {
          ...group,
          isGroupValidForAA: await this.isGroupValidForAA(group.uuid),
        };
      })
    );

    return { ...data, data: d };
  }

  async updateGroup(uuid: UUID, dto: UpdateBeneficiaryGroupDto) {
    //Step: 1
    // Find the existing group
    const existingGroup = await this.prisma.beneficiaryGroup.findUnique({
      where: { uuid: uuid },
      include: { groupedBeneficiaries: true },
    });

    if (!existingGroup)
      throw new RpcException({
        message: '[BENEFICIARY_GROUP_NOT_FOUND] Group not found.',
        code: 'BENEFICIARY_GROUP_NOT_FOUND',
      });

    if (!dto.name && !dto.beneficiaries?.length) {
      throw new RpcException({
        message:
          '[NOTHING_TO_UPDATE] Nothing to update. Provide a name or beneficiaries.',
        code: 'NOTHING_TO_UPDATE',
      });
    }

    if (dto.name) {
      const benGroup = await this.prisma.beneficiaryGroup.findFirst({
        where: {
          name: dto.name,
        },
      });

      if (benGroup) {
        throw new RpcException({
          message:
            '[BENEFICIARY_GROUP_ALREADY_EXISTS] Beneficiary group already exist.',
          code: 'BENEFICIARY_GROUP_ALREADY_EXISTS',
        });
      }
    }

    // Update the group's name if provided
    const updatedData = await this.prisma.beneficiaryGroup.update({
      where: { uuid: uuid },
      data: { name: dto?.name || existingGroup?.name },
    });

    this.ssePublisher.publishEvent('beneficiary.group.event', { uuid });

    if (!dto.beneficiaries?.length) {
      return { success: true, message: 'Group name updated successfully.' };
    }

    // Delete all existing grouped beneficiaries for the group
    await this.prisma.groupedBeneficiaries.deleteMany({
      where: { beneficiaryGroupId: updatedData.uuid },
    });

    // Create new grouped beneficiaries
    const updatedGroupedBeneficiaries =
      await this.prisma.groupedBeneficiaries.createMany({
        data: dto.beneficiaries.map((d) => ({
          beneficiaryGroupId: updatedData.uuid,
          beneficiaryId: d.uuid,
        })),
      });

    //Step:2
    //Get beneficiary group data
    const beneficiaryGroupData = await this.prisma.beneficiaryGroup.findUnique({
      where: {
        uuid: uuid,
      },
      include: {
        groupedBeneficiaries: true,
      },
    });

    const benfsInGroup = beneficiaryGroupData.groupedBeneficiaries?.map(
      (d) => d.beneficiaryId
    );

    const benefGroupProjects =
      await this.prisma.beneficiaryGroupProject.findMany({
        where: {
          beneficiaryGroupId: existingGroup.uuid,
        },
      });

    if (benefGroupProjects.length > 0) {
      for (const project of benefGroupProjects) {
        // get beneficiaries from the group not assigned to project
        const unassignedBenfs = await this.prisma.beneficiary.findMany({
          where: {
            AND: [
              {
                uuid: {
                  in: benfsInGroup,
                },
              },
              {
                BeneficiaryProject: {
                  none: {
                    projectId: project.projectId,
                  },
                },
              },
            ],
            deletedAt: null,
          },
        });

        // bulk assign unassigned beneficiaries from group
        if (unassignedBenfs?.length) {
          for (const unassignedBenf of unassignedBenfs) {
            await this.beneficiaryUtilsService.assignBeneficiaryToProject({
              beneficiaryId: unassignedBenf.uuid,
              projectId: project.projectId,
            });
          }
        }
      }
      return 'Success';
    } else return updatedGroupedBeneficiaries;
  }

  async addGroupPurpose(dto: AddGroupsPurposeDto) {
    const group = await this.prisma.beneficiaryGroup.findUnique({
      where: {
        uuid: dto.uuid,
      },
    });

    if (!group)
      throw new RpcException({
        message: '[BENEFICIARY_GROUP_NOT_FOUND] Group not found',
        code: 'BENEFICIARY_GROUP_NOT_FOUND',
      });
    await this.prisma.beneficiaryGroup.update({
      where: {
        uuid: dto.uuid,
      },
      data: {
        groupPurpose: dto.groupPurpose,
      },
    });
    this.ssePublisher.publishEvent('beneficiary.group.event', { uuid: dto.uuid });
    //group purpose is updated locally, now queue project sync to update the group purpose in project service
    try {
      await this.groupSyncService.syncGroup(dto?.uuid as string);
    } catch (err) {
      this.logger.warn(
        `Group ${dto.uuid}: purpose updated locally but failed to queue project sync`,
        err
      );
    }

    return {
      success: `Group purpose successfully updated to ${dto.groupPurpose}`,
    };
  }

  //used by AA
  async saveBeneficiaryGroupToProject(dto: AddBenfGroupToProjectDto) {
    return this.prisma.beneficiaryGroupProject.create({
      data: {
        beneficiaryGroupId: dto.beneficiaryGroupId,
        projectId: dto.projectId,
      },
    });
    // return this.prisma.beneficiaryProject.create({ data: dto });
  }

  //used by AA
  // Commits the assignment as PENDING, then asks the project service to import the group.
  // The project service reports the final outcome via GROUP_ASSIGN_SYNC_RESULT;
  // reconcilePendingGroupSyncs covers lost messages.
  async assignBeneficiaryGroupToProject(dto: AddBenfGroupToProjectDto) {
    const { beneficiaryGroupId, projectId } = dto;
    this.logger.log(
      `Assigning beneficiary group ${beneficiaryGroupId} to project ${projectId}`
    );

    // get project info
    const project = await this.prisma.project.findUnique({
      where: {
        uuid: projectId,
      },
    });

    if (!project) {
      throw new RpcException('Project not found.');
    }

    if (this.isAAProject(project.type)) {
      const isGroupValidForAA = await this.isGroupValidForAA(
        beneficiaryGroupId
      );
      if (!isGroupValidForAA) {
        throw new RpcException({
          message: '[GROUP_NOT_VALID_FOR_AA] Group is not valid for AA.',
          code: 'GROUP_NOT_VALID_FOR_AA',
        });
      }
    }

    const { group, payload, unassignedIds } = await this.getGroupSyncData(
      beneficiaryGroupId,
      project
    );

    try {
      await this.prisma.$transaction(
        async (txn) => {
          await txn.beneficiaryGroupProject.create({
            data: { beneficiaryGroupId, projectId, syncStatus: 'PENDING' },
          });

          const CHUNK_SIZE = 1000;
          for (let i = 0; i < unassignedIds.length; i += CHUNK_SIZE) {
            await txn.beneficiaryProject.createMany({
              data: unassignedIds
                .slice(i, i + CHUNK_SIZE)
                .map((beneficiaryId) => ({ beneficiaryId, projectId })),
              skipDuplicates: true,
            });
          }
        },
        { timeout: 30000, maxWait: 10000 }
      );
    } catch (err) {
      this.logger.error(
        `Failed to assign group ${beneficiaryGroupId} to project ${projectId}`,
        err
      );
      if (err.code === 'P2002') {
        throw new RpcException('Group is already assigned to this project.');
      }
      throw new RpcException(
        err.message || 'Failed to assign beneficiary group to project.'
      );
    }

    this.eventEmitter.emit(BeneficiaryEvents.BENEFICIARY_ASSIGNED_TO_PROJECT, {
      projectUuid: project.uuid,
    });

    this.ssePublisher.publishEvent('beneficiary.group.event', group);


    const syncState = await this.sendGroupSync(payload);
    const isSynced = syncState === 'SYNCED';

    return {
      success: true,
      status: isSynced ? 'SYNCED' : 'IN_PROGRESS',
      message: isSynced
        ? `Successfully assigned group "${group.name}" to project "${project.name}".`
        : `Assignment of group "${group.name}" to project "${project.name}" is in progress.`,
      assignedCount: unassignedIds.length,
      groupId: beneficiaryGroupId,
      projectName: project.name,
    };
  }

  // Result reported by the project service once the group import finishes or finally fails.
  async handleGroupAssignSyncResult(dto: {
    projectId: string;
    beneficiaryGroupId: string;
    status: 'SUCCESS' | 'FAILED';
    error?: string;
  }) {
    const { projectId, beneficiaryGroupId, status, error } = dto;

    if (status === 'SUCCESS') {
      await this.markGroupSynced(beneficiaryGroupId, projectId);
      this.logger.log(
        `Group ${beneficiaryGroupId} synced to project ${projectId}`
      );
    } else {
      this.logger.error(
        `Project ${projectId} failed to import group ${beneficiaryGroupId}: ${error}. Reverting assignment.`
      );
      await this.revertGroupAssignment(beneficiaryGroupId, projectId);
    }

    return { success: true };
  }

  // Re-sends stale PENDING syncs (lost request/result); the project side is idempotent.
  // ponytail: runs on every replica; resends are idempotent so no lock, add one if load matters
  @Cron(CronExpression.EVERY_5_MINUTES)
  async reconcilePendingGroupSyncs() {
    const now = Date.now();
    const staleBefore = new Date(now - 10 * 60 * 1000);
    const giveUpBefore = new Date(now - 60 * 60 * 1000);

    const pending = await this.prisma.beneficiaryGroupProject.findMany({
      where: { syncStatus: 'PENDING', updatedAt: { lt: staleBefore } },
      select: {
        id: true,
        beneficiaryGroupId: true,
        createdAt: true,
        Project: { select: { uuid: true, type: true, name: true } },
      },
    });

    for (const row of pending) {
      const { beneficiaryGroupId, Project: project } = row;
      try {
        // Touch updatedAt so the next run waits another interval.
        await this.prisma.beneficiaryGroupProject.update({
          where: { id: row.id },
          data: { updatedAt: new Date() },
        });

        const { payload } = await this.getGroupSyncData(
          beneficiaryGroupId,
          project
        );
        const syncState = await this.sendGroupSync(payload);

        if (syncState === 'UNKNOWN' && row.createdAt < giveUpBefore) {
          this.logger.error(
            `Project ${project.uuid} unreachable for group ${beneficiaryGroupId} for over an hour. Reverting assignment.`
          );
          await this.revertGroupAssignment(beneficiaryGroupId, project.uuid);
        }
      } catch (err) {
        this.logger.error(
          `Failed to reconcile group ${beneficiaryGroupId} on project ${project.uuid}`,
          err
        );
      }
    }
  }

  private isAAProject(type?: string) {
    // CVA projects are served by the AA project service
    return ['aa', 'cva'].includes(type?.toLowerCase());
  }

  private async getGroupSyncData(
    beneficiaryGroupId: string,
    project: { uuid: string; type: string; chainType?: string | null }
  ) {
    const group = await this.prisma.beneficiaryGroup.findUnique({
      where: { uuid: beneficiaryGroupId },
      select: {
        name: true,
        groupPurpose: true,
        groupedBeneficiaries: {
          where: { deletedAt: null },
          select: { beneficiaryId: true },
        },
      },
    });

    if (!group) {
      throw new RpcException('Beneficiary group not found.');
    }

    // All group members are sent, not only unassigned ones: a beneficiary already in the
    // project via another group still needs the link to this group on the project side.
    const beneficiaries = await this.prisma.beneficiary.findMany({
      where: {
        uuid: { in: group.groupedBeneficiaries.map((d) => d.beneficiaryId) },
        deletedAt: null,
      },
      select: {
        uuid: true,
        walletAddress: true,
        gender: true,
        isVerified: true,
        extras: true,
        location: true,
        latitude: true,
        longitude: true,
        age: true,
        bankedStatus: true,
        internetStatus: true,
        phoneStatus: true,
        pii: { select: { phone: true, name: true, extras: true } },
        createdAt: true,
        updatedAt: true,
        BeneficiaryProject: {
          where: { projectId: project.uuid },
          select: { id: true },
        },
      },
    });

    // Bulk-fetch chain-specific wallet addresses
    // Falls back to beneficiary.walletAddress when no chainType on project or no matching wallet.
    const chainWalletMap = new Map<string, string>();
    if (project.chainType?.trim()) {
      const chainWallets = await this.prisma.walletAddress.findMany({
        where: {
          entityId: { in: beneficiaries.map((b) => b.uuid) },
          chainType: project.chainType.toUpperCase(),
          deletedAt: null,
        },
        select: { entityId: true, address: true },
      });
      for (const w of chainWallets) chainWalletMap.set(w.entityId, w.address);
    }

    const isAA = this.isAAProject(project.type);
    const payload = {
      beneficiaryGroupId,
      beneficiaryGroupName: group.name,
      groupPurpose: group.groupPurpose,
      projectId: project.uuid,
      beneficiaries: beneficiaries.map((beneficiary) => ({
        uuid: beneficiary.uuid,
        walletAddress:
          chainWalletMap.get(beneficiary.uuid) ?? beneficiary.walletAddress,
        phone: beneficiary.pii?.phone || null,
        isVerified: beneficiary.isVerified,
        beneficiaryGroupId,
        createdAt: beneficiary.createdAt,
        updatedAt: beneficiary.updatedAt,
        gender: beneficiary.gender || null,
        ...(isAA
          ? {
            extras: {
              ...((beneficiary.pii?.extras as any)?.govtIDNumber ||
                (beneficiary.pii?.extras as any)?.governmentId
                ? {
                  governmentId:
                    (beneficiary.pii?.extras as any)?.govtIDNumber ||
                    (beneficiary.pii?.extras as any)?.governmentId,
                }
                : {}),
              ...((beneficiary.extras as object) || {}),
              phone: beneficiary.pii?.phone || null,
              ...(beneficiary.pii?.name != null
                ? { name: beneficiary.pii.name }
                : {}),
              ...(beneficiary.location != null
                ? { location: beneficiary.location }
                : {}),
              ...(beneficiary.latitude != null
                ? { latitude: beneficiary.latitude }
                : {}),
              ...(beneficiary.longitude != null
                ? { longitude: beneficiary.longitude }
                : {}),
              ...(beneficiary.age != null ? { age: beneficiary.age } : {}),
              ...(beneficiary.bankedStatus != null
                ? { bankedStatus: beneficiary.bankedStatus }
                : {}),
              ...(beneficiary.internetStatus != null
                ? { internetStatus: beneficiary.internetStatus }
                : {}),
              ...(beneficiary.phoneStatus != null
                ? { phoneStatus: beneficiary.phoneStatus }
                : {}),
            },
          }
          : { extras: beneficiary.extras || null }),
      })),
    };

    const unassignedIds = beneficiaries
      .filter((b) => b.BeneficiaryProject.length === 0)
      .map((b) => b.uuid);

    return { group, payload, unassignedIds };
  }

  /**
   * SYNCED: project side already has the group.
   * IN_PROGRESS: import queued/running, result arrives via handleGroupAssignSyncResult.
   * UNKNOWN: no answer (timeout/transport), left PENDING for reconcilePendingGroupSyncs.
   * A rejection from the project service reverts the assignment and is rethrown.
   */
  private async sendGroupSync(payload: {
    beneficiaryGroupId: string;
    projectId: string;
  }): Promise<'SYNCED' | 'IN_PROGRESS' | 'UNKNOWN'> {
    const { beneficiaryGroupId, projectId } = payload;
    try {
      const res = await lastValueFrom(
        this.client
          .send(
            {
              cmd: BeneficiaryJobs.CREATE_BENF_ADD_GROUP_TO_PROJECT,
              uuid: projectId,
            },
            payload
          )
          .pipe(timeout(30000))
      );

      if (res?.status === 'COMPLETED') {
        await this.markGroupSynced(beneficiaryGroupId, projectId);
        return 'SYNCED';
      }
      return 'IN_PROGRESS';
    } catch (err) {
      // Remote RpcExceptions arrive as plain objects; Error instances are local
      // (timeout, transport), where the remote outcome is unknown.
      if (err instanceof TimeoutError || err instanceof Error) {
        this.logger.warn(
          `No answer from project ${projectId} for group ${beneficiaryGroupId}; leaving it PENDING`,
          err
        );
        return 'UNKNOWN';
      }

      this.logger.error(
        `Project ${projectId} rejected group ${beneficiaryGroupId}`,
        err
      );
      await this.revertGroupAssignment(beneficiaryGroupId, projectId);
      throw new RpcException(err);
    }
  }

  private markGroupSynced(beneficiaryGroupId: string, projectId: string) {
    return this.prisma.beneficiaryGroupProject.updateMany({
      where: { beneficiaryGroupId, projectId },
      data: { syncStatus: 'SYNCED' },
    });
  }

  // Removes the group from the project so the user can assign it again. Only drops project
  // links created by this assignment for beneficiaries no other assigned group still needs.
  private async revertGroupAssignment(
    beneficiaryGroupId: string,
    projectId: string
  ) {
    const groupProject = await this.prisma.beneficiaryGroupProject.findUnique({
      where: {
        beneficiaryGroupProjectIdentifier: { projectId, beneficiaryGroupId },
      },
    });
    if (!groupProject) return;

    await this.prisma.$transaction([
      this.prisma.beneficiaryProject.deleteMany({
        where: {
          projectId,
          createdAt: { gte: groupProject.createdAt },
          Beneficiary: {
            groupedBeneficiaries: {
              some: { beneficiaryGroupId, deletedAt: null },
              none: {
                beneficiaryGroupId: { not: beneficiaryGroupId },
                deletedAt: null,
                beneficiaryGroup: {
                  beneficiaryGroupProject: { some: { projectId } },
                },
              },
            },
          },
        },
      }),
      this.prisma.beneficiaryGroupProject.delete({
        where: { id: groupProject.id },
      }),
    ]);

    this.eventEmitter.emit(BeneficiaryEvents.BENEFICIARY_ASSIGNED_TO_PROJECT, {
      projectUuid: projectId,
    });
    this.logger.log(
      `Reverted group ${beneficiaryGroupId} assignment on project ${projectId}`
    );
  }

  async listTempBeneficiaries(uuid: string, query: ListTempBeneficiariesDto) {
    const tempGroupWithBeneficiaries = await this.prisma.tempGroup.findUnique({
      where: {
        uuid: uuid,
      },
      include: {
        TempGroupedBeneficiaries: {
          select: {
            tempBeneficiary: true,
          },
        },
      },
    });

    if (!tempGroupWithBeneficiaries)
      throw new RpcException({
        message: '[TEMP_GROUP_NOT_FOUND] Temp Group not Found.',
        code: 'TEMP_GROUP_NOT_FOUND',
      });

    const { page = 1, perPage = 10, firstName } = query;

    let filteredData = tempGroupWithBeneficiaries.TempGroupedBeneficiaries;
    if (firstName) {
      const lowerFirstName = firstName.toLowerCase();
      filteredData = filteredData.filter(({ tempBeneficiary }) =>
        tempBeneficiary.firstName.toLowerCase().includes(lowerFirstName)
      );
    }

    //Pagination Logic
    const total = filteredData.length;
    const lastPage = Math.ceil(total / perPage);
    const startIndex = (page - 1) * perPage;
    const endIndex = Math.min(startIndex + perPage, total);

    const paginatedBeneficiaries = filteredData
      .slice(startIndex, endIndex)
      .map(({ tempBeneficiary }) => tempBeneficiary);

    const hasNextPage = page < lastPage;
    const hasPreviousPage = page > 1;

    const meta = {
      total,
      lastPage,
      currentPage: page,
      perPage,
      prev: hasNextPage ? page - 1 : null,
      next: hasPreviousPage ? page + 1 : null,
    };

    return {
      tempBeneficiaries: paginatedBeneficiaries,
      meta,
    };
  }

  listTempGroups(query: ListTempGroupsDto) {
    const orderBy: Record<string, 'asc' | 'desc'> = {};
    orderBy['createdAt'] = query.order;
    const filter = {} as any;
    if (query.name) filter.name = { contains: query.name, mode: 'insensitive' };
    return paginate(
      this.prisma.tempGroup,
      {
        where: filter,
        orderBy,
      },
      {
        page: query.page,
        perPage: query.perPage,
      }
    );
  }

  async importBeneficiariesFromTool(data: any) {
    this.logger.log(
      'BeneficiaryService ~ importBeneficiariesFromTool:',);
    const dataFromBuffer = Buffer.from(data);
    const bufferString = dataFromBuffer.toString('utf-8');
    const jsonData = JSON.parse(bufferString) || null;
    if (!jsonData) return null;
    const { groupName, beneficiaries } = jsonData;

    // Use multi-chain wallet creation to get wallets for all supported chains
    // const multiChainWallets = await handleMicroserviceCall({
    //   client: this.walletClient.send(
    //     { cmd: WalletJobs.CREATE_BULK_FOR_ALL_CHAINS },
    //     beneficiaries.length
    //   ),
    //   onSuccess: (response) => {
    //     console.log(`Multi-chain wallet response`, response);
    //     return response;
    //   },
    //   onError(error) {
    //     console.log('Error creating multi-chain wallets for beneficiaries.', error);
    //     throw new RpcException(error.message);
    //   },
    // });

    const beneficiaryData = await Promise.all(
      beneficiaries.map(async (d: any, index: number) => {
        // Use default address from multi-chain wallet result
        // const defaultAddress = multiChainWallets[index]?.defaultAddress;

        return {
          firstName: d.firstName,
          lastName: d.lastName,
          walletAddress: 'defaultAddress',
          govtIDNumber: d.govtIDNumber,
          gender: d.gender,
          bankedStatus: d.bankedStatus,
          phoneStatus: d.phoneStatus,
          internetStatus: d.internetStatus,
          email: d.email || null,
          phone: d.phone || null,
          birthDate: d.birthDate || null,
          location: d.location || null,
          latitude: d.latitude || null,
          longitude: d.longitude || null,
          notes: d.notes || null,
          extras: d.extras || null,
        };
      })
    );

    const tempBenefPhone = await this.listTempBenefPhone();
    return this.prisma.$transaction(async (txn) => {
      // 1. Upsert temp group by name
      const group = await txn.tempGroup.upsert({
        where: { name: groupName },
        update: { name: groupName },
        create: { name: groupName },
      });
      return this.saveTempBenefAndGroup(
        txn,
        group.uuid,
        beneficiaryData,
        tempBenefPhone
      );
    });
  }

  async listTempBenefPhone() {
    return this.prisma.tempBeneficiary.findMany({
      select: {
        phone: true,
        uuid: true,
      },
    });
  }

  async saveTempBenefAndGroup(
    txn: any,
    groupUID: string,
    beneficiaries: any[],
    tempBenefPhone: any[]
  ) {
    for (const b of beneficiaries) {
      const row = await txn.tempBeneficiary.create({
        data: b,
      });
      const benefUID = row.uuid;
      // 3. Upsert temp benef group
      await txn.tempBeneficiaryGroup.upsert({
        where: {
          tempBeneficiaryGroupIdentifier: {
            tempGroupUID: groupUID,
            tempBenefUID: benefUID,
          },
        },
        update: {
          tempGroupUID: groupUID,
          tempBenefUID: benefUID,
        },
        create: {
          tempGroupUID: groupUID,
          tempBenefUID: benefUID,
        },
      });
    }
    return 'Beneficiary imported to temp storage!';
  }

  async importTempBeneficiaries(dto: ImportTempBenefDto) {
    const groups = await findTempBenefGroups(this.prisma as any, dto.groupUUID);
    if (!groups.length)
      throw new RpcException({
        message: '[NO_GROUPS_FOUND] No groups found!',
        code: 'NO_GROUPS_FOUND',
      });
    const beneficiaries = groups.map((f) => f.tempBeneficiary);
    if (!beneficiaries.length)
      throw new RpcException({
        message: '[NO_BENEFICIARIES_FOUND] No benficiaries found!',
        code: 'NO_BENEFICIARIES_FOUND',
      });

    // const dupliPhones = await validateDupicatePhone(this.prisma, beneficiaries);
    // if (dupliPhones.length)
    //   throw new Error(`Duplicate phones found: ${dupliPhones.toString()}`);
    const dupliWallets = await validateDupicateWallet(
      this.prisma as any,
      beneficiaries
    );
    if (dupliWallets.length)
      throw new RpcException({
        message: `[DUPLICATE_WALLET_ADDRESS_FOUND] Duplicate walletAddress found: ${dupliWallets.toString()}`,
        code: 'DUPLICATE_WALLET_ADDRESS_FOUND',
        params: { wallets: dupliWallets.toString() },
      });

    this.beneficiaryQueue.add(BeneficiaryJobs.IMPORT_TEMP_BENEFICIARIES, dto);
    return { message: 'Beneficiaries added to the import queue!' };
  }

  async projectStatsDataSource(uuid?: UUID) {
    return this.prisma.stats.findMany({
      where: {
        group: `source_${uuid}`,
      },
    });
  }

  async getBenReportingLogs(payload) {
    const { fromDate, toDate } = payload;
    if (!fromDate || !toDate) return [];

    const newTODate = new Date(toDate);
    newTODate.setUTCHours(23, 59, 59, 999);
    this.logger.log(
      `Fetching beneficiary reporting logs from ${fromDate} to ${newTODate} for project ${payload.projectId}`
    );

    const benDetails = await this.prisma.beneficiaryProject.findMany({
      where: {
        createdAt: {
          gte: new Date(fromDate),
          lte: newTODate,
        },
        projectId: payload.projectId,
      },
      include: {
        Beneficiary: {
          select: {
            pii: {
              select: {
                name: true,
                phone: true,
              },
            },
            walletAddress: true,
            createdAt: true,
            updatedAt: true,
            uuid: true,
          },
        },
      },
    });
    return this.client.send(
      {
        cmd: 'rahat.jobs.beneficiary.get_ben_reporting_logs',
        uuid: payload.projectId,
      },
      {
        benDetails,
      }
    );
  }

  async allDataSource() {
    return this.prisma.stats.findMany({
      where: {
        group: `source`,
      },
    });
  }

  async deleteBenefAndPii(payload: any) {
    return this.delete(payload.benefId);
  }

  async getBenefDetailsByProject(payload: any) {
    const { projectId } = payload;
    const benDetails = await this.prisma.beneficiaryProject.findMany({
      where: {
        projectId: projectId,
        deletedAt: null,
      },
      include: {
        Beneficiary: {
          select: {
            pii: {
              select: {
                name: true,
                phone: true,
              },
            },
            walletAddress: true,
          },
        },
      },
    });

    // for now this action is handled by aidlink microservice
    return this.client.send(
      {
        cmd: BeneficiaryJobs.GET_BENEFICIARYS_PROJECT_DETAILS,
        uuid: payload.projectId,
      },
      {
        benDetails,
        payload,
      }
    );
  }

  async createBeneficiaryWithDbTransaction(
    payload: CreateBeneficiaryTransactionDto
  ) {
    this.logger.log(
      `Starting beneficiary creation with DB transaction for project ${payload.projectId}`
    );

    const { projectId, piiData, ...benfData } = payload;

    // Skip the check if phone number is not provided
    if (piiData.phone) {
      // Check if a beneficiary with this phone exists at all
      const existingBeneficiary = await this.prisma.beneficiaryPii.findFirst({
        where: { phone: piiData.phone.toString() },
        select: {
          beneficiaryId: true,
          beneficiary: { select: { uuid: true } },
        },
      });

      if (existingBeneficiary) {
        const beneficiaryUuid = existingBeneficiary.beneficiary.uuid;

        // Check specifically if this beneficiary is already in the target project
        const alreadyInProject = await this.prisma.beneficiaryProject.findFirst(
          {
            where: {
              beneficiaryId: beneficiaryUuid,
              projectId,
            },
          }
        );

        if (alreadyInProject) {
          this.logger.warn(
            `Beneficiary with phone ${piiData.phone} already exists and is assigned to the same project ${projectId}.`
          );
          throw new RpcException({
            message: `[BENEFICIARY_PHONE_ALREADY_ASSIGNED_TO_PROJECT] Beneficiary with phone ${piiData.phone} already exists and is assigned to ${projectId} project.`,
            code: 'BENEFICIARY_PHONE_ALREADY_ASSIGNED_TO_PROJECT',
            params: { phone: piiData.phone, projectId },
          });
        }

        // If beneficiary exists but not in the project, assign to project without creating new beneficiary
        await this.beneficiaryUtilsService.assignBeneficiaryToProject({
          projectId: projectId as string,
          beneficiaryId: beneficiaryUuid,
        });

        this.logger.warn(
          `Beneficiary with phone ${piiData.phone} already exists and has been assigned to project ${projectId}.`
        );
        return {
          success: true,
          message: `Beneficiary with phone ${piiData.phone} already exists and has been assigned to ${projectId} project.`,
          data: null,
        };
      }
    }

    const dbTxId = `db-tx-${Date.now()}`;

    const walletAddressDetails =
      await this.beneficiaryUtilsService.ensureValidWalletAddress();
    if (!walletAddressDetails?.walletAddress) {
      this.logger.error(
        'Failed to obtain a valid wallet address for the beneficiary.'
      );
      throw new RpcException({
        message:
          '[FAILED_TO_OBTAIN_WALLET_ADDRESS] Failed to obtain a valid wallet address for the beneficiary. Please try again.',
        code: 'FAILED_TO_OBTAIN_WALLET_ADDRESS',
      });
    }

    const projectDetails = await this.prisma.project.findUnique({
      where: {
        uuid: projectId
      }
    })

    const supportedChain = projectDetails?.chainType

    try {
      await this.cleanupOrphanedTransactions();

      // Phase 0: BEGIN on both sides
      await this.prisma.$executeRawUnsafe('BEGIN;');
      await this.sendAATxAction(projectId, 'BEGIN', dbTxId);
      this.logger.log(
        'Transaction started for creating beneficiary with DB transaction.'
      );

      // Phase 1: Execute writes on both sides
      const createdBeneficiary = await this.prisma.beneficiary.create({
        data: {
          ...benfData,
          walletAddress: walletAddressDetails?.walletAddress,
          extras: {
            validPhoneNumber: true,
          },
        },
      });

      const createdPii = await this.prisma.beneficiaryPii.create({
        data: {
          beneficiaryId: createdBeneficiary.id,
          ...piiData,
          phone: piiData.phone
            ? piiData.phone.toString()
            : BeneficiaryConstants.UNPHONED_PLACEHOLDER,
        },
      });

      await this.prisma.beneficiaryProject.create({
        data: {
          beneficiaryId: createdBeneficiary.uuid,
          projectId,
        },
      });

      for (const wallet of walletAddressDetails?.multiChainWallets) {
        await this.prisma.walletAddress.update({
          where: { address: wallet.address },
          data: { entityId: createdBeneficiary.uuid },
        });
      }


      const benprojectWallet = walletAddressDetails?.multiChainWallets?.find(
        (w: { address: string; chain: string }) =>
          w?.chain.toLowerCase() === supportedChain?.toLowerCase()
      )?.address

      const aaPayload = {
        uuid: createdBeneficiary.uuid,
        walletAddress: benprojectWallet || createdBeneficiary.walletAddress,
        extras: {
          ...((createdBeneficiary.extras ?? {}) as Record<string, any>),
          phone: createdPii.phone,
          name: createdPii.name,
        },
        isVerified: createdBeneficiary.isVerified,
        gender: createdBeneficiary.gender,
        phone: piiData.phone
      };

      await this.sendAATxAction(projectId, 'CREATE', dbTxId, aaPayload);
      this.logger.log(
        'Beneficiary creation and assignment to project completed successfully within transaction.'
      );

      // Phase 2: PREPARE on both sides
      await this.prisma.$executeRawUnsafe(`PREPARE TRANSACTION '${dbTxId}';`);
      await this.sendAATxAction(projectId, 'PREPARE', dbTxId);
      this.logger.log('Transaction prepared successfully.');

      // Phase 3: COMMIT PREPARED on both sides
      await this.sendAATxAction(projectId, 'COMMIT', dbTxId);
      await this.prisma.$executeRawUnsafe(`COMMIT PREPARED '${dbTxId}';`);
      this.logger.log('Transaction committed successfully.');

      return {
        success: true,
        message: 'Beneficiary created successfully with DB transaction.',
        data: { ...createdBeneficiary, phone: createdPii.phone },
      };
    } catch (error) {
      this.logger.error(
        'Error occurred during beneficiary creation with DB transaction:',
        error
      );
      await this.rollback2PC(projectId, dbTxId);
      throw new RpcException(error.message);
    }
  }

  private async sendAATxAction(
    projectId: string,
    action: string,
    dbTxId: string,
    payload: Record<string, unknown> = {}
  ) {
    return lastValueFrom(
      this.client.send(
        {
          cmd: AAJobs.BENEFICIARY.CREATE_BENEFICIARY_WITH_DB_TRANSACTION,
          uuid: projectId,
        },
        { action, dbTxId, payload }
      )
    );
  }

  private async rollback2PC(projectId: string, dbTxId: string) {
    try {
      try {
        await this.prisma.$executeRawUnsafe(`ROLLBACK PREPARED '${dbTxId}';`);
      } catch {
        // Not in prepared state — plain ROLLBACK or already cleaned up
      }
      await this.sendAATxAction(projectId, 'ROLLBACK', dbTxId);
      this.logger.log('Transaction rolled back successfully on both sides.');
    } catch (rollbackError) {
      this.logger.error(
        'Error occurred during transaction rollback:',
        rollbackError
      );
    }
  }

  private async cleanupOrphanedTransactions() {
    try {
      const result = await this.prisma.$queryRawUnsafe<{ gid: string }[]>(
        'SELECT gid FROM pg_prepared_xacts;'
      );
      if (!result?.length) return;

      this.logger.log(
        `Found ${result.length} orphaned prepared transaction(s). Rolling back...`
      );
      for (const { gid } of result) {
        try {
          await this.prisma.$executeRawUnsafe(`ROLLBACK PREPARED '${gid}';`);
        } catch (e) {
          this.logger.error(
            `Failed to rollback orphaned transaction ${gid}:`,
            e
          );
        }
      }
    } catch (error) {
      this.logger.error('Error checking for orphaned transactions:', error);
    }
  }
}

async function checkPhoneNumber(
  beneficiaries: CreateBeneficiaryDto[],
  prisma: PrismaService
): Promise<string[]> {
  const phoneNumbers = beneficiaries
    .map((beneficiary) => beneficiary.piiData.phone)
    .filter(Boolean);
  if (!phoneNumbers.length) return [];
  const duplicates = await prisma.beneficiaryPii.findMany({
    where: { phone: { in: phoneNumbers } },
    select: { phone: true },
  });
  return duplicates.map((dup) => dup.phone);
}

async function checkWalletAddress(
  beneficiaries: CreateBeneficiaryDto[],
  prisma: PrismaService
): Promise<string[]> {
  const walletAddresses = beneficiaries.map(
    (beneficiary) => beneficiary.walletAddress
  );
  const duplicates = await prisma.beneficiary.findMany({
    where: { walletAddress: { in: walletAddresses } },
    select: { walletAddress: true },
  });
  return duplicates.map((dup) => dup.walletAddress);
}
