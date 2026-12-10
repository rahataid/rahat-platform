// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
// import * as jwt from '@nestjs/jwt';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ClientProxy, RpcException } from '@nestjs/microservices';
import {
  BulkVendorAssignToProjectDto,
  GetVendorOtp,
  VendorAddToProjectDto,
  VendorPasswordRegisterDto,
  VendorRegisterDto,
} from '@rahataid/extensions';
import {
  ProjectContants,
  ProjectEvents,
  UserRoles,
  VendorJobs,
} from '@rahataid/sdk';
import { ChangePasswordDto, PasswordLoginDto } from '@rumsan/extensions/dtos';
import { SettingsService } from '@rumsan/extensions/settings';
import { PaginatorTypes, PrismaService, paginator } from '@rumsan/prisma';
import { CONSTANTS } from '@rumsan/sdk/constants/index';
import { Service } from '@rumsan/sdk/enums';
import { Request } from '@rumsan/sdk/types';

import { SsePublisherService } from '@rahataid/sse';
import { AuthsService, CurrentUserInterface, SignupsService } from '@rumsan/user';
import { decryptChallenge } from '@rumsan/user/lib/utils/challenge.utils';
import { getSecret } from '@rumsan/user/lib/utils/config.utils';
import { getServiceTypeByAddress } from '@rumsan/user/lib/utils/service.utils';
import { UUID } from 'crypto';
import { lastValueFrom } from 'rxjs';
import { Address } from 'viem';
import { NotificationService } from '../notification/notification.service';
import { UsersService } from '../users/users.service';
import { isAddress } from '../utils/web3';
import { DatabaseWalletStorage } from '../wallet/storages/database.storage';
import { WalletService } from '../wallet/wallet.service';
import { GetVendorsDTO } from './dto/get-vendors.dto';
import { handleMicroserviceCall } from './handleMicroServiceCall.util';


const paginate: PaginatorTypes.PaginateFunction = paginator({ perPage: 20 });

// Closed set of app/module types a vendor can be registered under.
// Kept local to this module rather than the shared @rahataid/sdk enums
// package, since it's only used to validate `extras.registeredApps` here.
export enum VendorRegisteredApp {
  CASH = 'CASH',
  INKIND = 'INKIND',
}

@Injectable()
export class VendorsService {
  private readonly logger = new Logger(VendorsService.name);
  private vendorRoleCache: { id: number; name: string } | null = null;
  private shouldFundVendorWallet: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthsService,
    private readonly usersService: UsersService,
    private readonly notificationService: NotificationService,
    private readonly settings: SettingsService,
    private readonly eventEmitter: EventEmitter2,
    private readonly signUpService: SignupsService,
    private readonly walletService: WalletService,
    private readonly ssePublisher: SsePublisherService,


    @Inject(ProjectContants.ELClient) private readonly client: ClientProxy
  ) { }

  async onModuleInit() {
    const vendorFundSettings = await this.settings.getByName(
      'FUND_VENDOR_WALLET'
    );
    this.shouldFundVendorWallet = vendorFundSettings?.value as string;
  }

  //TODO: Fix allow duplicate users?
  async registerVendor(dto: VendorRegisterDto) {
    // Resolve default chain and pick the matching wallet as primary
    const defaultChainConfig =
      (await this.prisma.chainConfig.findFirst({
        where: { isActive: true, isDefault: true },
      })) ??
      (await this.prisma.chainConfig.findFirst({ where: { isActive: true } }));

    const defaultChainType = defaultChainConfig?.chain?.toLowerCase() ?? 'evm';

    const defaultWallet =
      dto.wallets?.find((w) => w.chain?.toLowerCase() === defaultChainType) ??
      dto.wallets?.[0];

    if (!defaultWallet?.address)
      throw new BadRequestException({
        message: 'At least one wallet address is required',
        code: 'VENDOR_WALLET_ADDRESS_REQUIRED',
      });

    const wallet = defaultWallet.address;

    // Phase 1: pre-save wallets to composite storage (DB placeholder + FS)
    // so the transaction can atomically assign the real entityId via assignEntity.
    if (dto.wallets?.length) {
      await this.walletService.saveExternalWallets(dto.wallets);
    }

    const vendor = await this.prisma.$transaction(async (prisma) => {
      const role = await prisma.role.findFirst({
        where: { name: UserRoles.VENDOR },
      });
      if (!role)
        throw new BadRequestException({
          message: 'Role not found',
          code: 'VENDOR_ROLE_NOT_FOUND',
        });
      // Add to User table
      const { service, wallets, authWallet, ...rest } = dto;
      if (dto?.email || dto?.phone) {
        const userData = await prisma.user.findFirst({
          where: {
            OR: [{ email: dto.email }, { phone: dto.phone }],
          },
        });

        if (userData) {
          if (userData?.email === dto.email)
            throw new BadRequestException({
              message: 'Email must be unique',
              code: 'VENDOR_EMAIL_MUST_BE_UNIQUE',
            });
          if (userData?.phone === dto.phone)
            throw new BadRequestException({
              message: 'Phone Number must be unique',
              code: 'VENDOR_PHONE_NUMBER_MUST_BE_UNIQUE',
            });
        }
      }

      const user = await prisma.user.create({ data: { ...rest, wallet } });

      // Add to UserRole table
      await prisma.userRole.create({
        data: { userId: user.id, roleId: role.id },
      });

      // Add to Auth table
      await prisma.auth.create({
        data: {
          userId: +user.id,
          service: dto.service as any,
          serviceId: authWallet ?? wallet,
          details: dto.extras,
        },
      });
      if (dto.service !== Service.WALLET) {
        await prisma.auth.create({
          data: {
            userId: +user.id,
            service: Service.WALLET,
            serviceId: wallet,
            details: dto.extras,
          },
        });
      }

      // Phase 2: assign pre-saved wallets to the new user; mark primary
      if (wallets?.length) {
        await DatabaseWalletStorage.assignEntity(
          prisma,
          wallets.map((w) => ({ address: w.address, chain: w.chain.toUpperCase() })),
          user.uuid
        );
        await prisma.walletAddress.update({
          where: { address: wallet },
          data: { isPrimary: true },
        });
      }

      return user;
    });

    // Emit vendor created event to fund vendor wallet
    if (this.shouldFundVendorWallet?.toLowerCase() == 'true') {
      this.eventEmitter.emit(ProjectEvents.VENDORS_CREATED, {
        wallet: vendor.wallet,
      });
    }

    this.notificationService.createNotification({
      title: `Vendor Waiting for Approval`,
      description: `Vendor ${vendor.name} is waiting for admin approval`,
      group: 'Vendor Management',
      notify: true,
    });
    return vendor;
  }

  async registerVendorWithPassword(
    dto: VendorPasswordRegisterDto,
    rdetails: Request
  ) {
    // Validate input
    if (!dto.name || dto.name.trim().length === 0) {
      throw new BadRequestException(
        'Vendor name is required and cannot be empty'
      );
    }

    // Validate and get VENDOR role (with caching)
    const vendorRole = await this.getVendorRole();
    if (!vendorRole) {
      throw new NotFoundException(
        'VENDOR role not found in system. Please contact administrator.'
      );
    }

    let walletCreated = false;
    let randomWallet: any = null;

    try {
      // Step 1: Check for duplicate email/phone/username BEFORE creating wallet
      await this.checkForDuplicates(dto);

      // Step 4: Create wallet using WalletService
      try {
        [randomWallet] = await this.walletService.createBulkForAllChains(1);
        walletCreated = true;

        this.logger.log('Vendor wallet created:', {
          address: randomWallet.defaultAddress,
          blockchain: randomWallet.blockchain || 'evm',
        });
      } catch (walletError) {
        this.logger.error('Failed to create wallet:', walletError);
        throw new BadRequestException(
          'Failed to create vendor wallet. Please try again.'
        );
      }

      // Step 5: Use transaction to ensure atomicity
      const result = await this.prisma.$transaction(async (tx) => {
        // Create signup request using SignupsService with USERNAME service
        const signupData = {
          name: dto.name,
          username: dto.username,
          email: dto.email || '',
          phone: dto.phone,
          password: dto.password,
          confirmPassword: dto.password,
          gender: dto?.gender,
          service: Service.USERNAME,
          bypassPasswordValidation: dto.bypassPasswordValidation,
          wallet: randomWallet.address,
          extras: {
            ...dto.extras,
            isVendor: true,
            walletBlockchain: randomWallet.blockchain || 'evm',
          },
        };

        // Create signup (auto-approved)
        const signup = await this.signUpService.signup(signupData);
        // Find the created user's auth record
        const auth = await tx.auth.findUnique({
          where: {
            authIdentifier: {
              service: Service.USERNAME,
              serviceId: dto.username,
            },
          },
          include: {
            User: true,
          },
        });

        if (!auth) {
          throw new NotFoundException(
            'Auth record not found after signup. Please contact administrator.'
          );
        }

        // Assign VENDOR role (no need to check if exists - it's a new user)
        await tx.userRole.create({
          data: {
            userId: auth.userId,
            roleId: vendorRole.id,
          },
        });
        await DatabaseWalletStorage.assignEntity(
          tx,
          randomWallet?.wallets,
          auth.User.uuid
        );

        return { signup, auth, username: dto.username };
      });

      // Send notification about new vendor
      try {
        await this.notificationService.createNotification({
          title: 'New Vendor Registered',
          description: `Vendor ${dto.name} (${dto.username}) has been registered with password authentication.`,
          group: 'Vendor Management',
        });
      } catch (notificationError) {
        // Log but don't fail the request
        this.logger.error('Failed to send notification:', notificationError);
      }

      // Create auth session and generate access token
      const authSession = await this.authService.createAuthSessionAndToken(
        result.auth.User,
        rdetails
      );

      // Return response with credentials (private key should be handled securely)
      return {
        success: true,
        data: {
          // signup: result.signup,
          accessToken: authSession.accessToken,
          user: {
            id: result.auth.User.id,
            uuid: result.auth.User.uuid,
            name: result.auth.User.name,
            wallet: result.auth.User.wallet,
            username: result.auth.User.username,
            email: result.auth.User.email,
            phone: result.auth.User.phone,
            extras: result.auth.User.extras,
          },
          walletDetails: randomWallet.wallets.map((w) => ({
            address: w.address,
            chainType: w.chain,
            config: {
              chain: w.chain,
              address: w.address,
              mnemonic: w.mnemonic,
              privateKey: w.privateKey,
            }
          })),
          message:
            'Vendor registered successfully with VENDOR role and auto-generated wallet. ',
        },
      };
    } catch (error) {
      // Cleanup: If wallet was created but signup failed, log for manual cleanup
      if (walletCreated && randomWallet) {
        this.logger.error(
          'Vendor registration failed after wallet creation. Orphaned wallet:',
          {
            address: randomWallet.address,
            error: error.message,
          }
        );
        // TODO: Implement wallet cleanup/recovery mechanism
      }

      // Re-throw the error
      throw error;
    }
  }

  // Helper: Get and cache VENDOR role
  private async getVendorRole() {
    if (this.vendorRoleCache) {
      return this.vendorRoleCache;
    }

    const role = await this.prisma.role.findFirst({
      where: { name: UserRoles.VENDOR },
    });

    if (role) {
      this.vendorRoleCache = role;
    }

    return role;
  }

  // Helper: Check for duplicate email/phone/username
  private async checkForDuplicates(dto: VendorRegisterDto) {
    const duplicateChecks: Promise<any>[] = [];

    if (dto.email) {
      duplicateChecks.push(
        this.prisma.auth.findFirst({
          where: {
            service: Service.EMAIL,
            serviceId: dto.email,
          },
        })
      );
    }

    if (dto.phone) {
      duplicateChecks.push(
        this.prisma.auth.findFirst({
          where: {
            service: Service.PHONE,
            serviceId: dto.phone,
          },
        })
      );
    }

    const results = await Promise.all(duplicateChecks);
    const duplicate = results.find((result) => result !== null);

    if (duplicate) {
      throw new BadRequestException('Email or phone already registered');
    }
  }

  async loginByPassword(dto: PasswordLoginDto, rdetails: Request) {
    // Step 1: Validate user credentials (password check)
    const user = await this.authService.validateUser(
      dto.identifier,
      dto.password,
      dto.service
    );

    if (!user) {
      throw new BadRequestException('Invalid credentials');
    }

    // Step 2: Check if user has VENDOR role
    const userRoles = await this.prisma.userRole.findMany({
      where: { userId: user.id },
      include: {
        Role: {
          select: { name: true },
        },
      },
    });

    const isVendor = userRoles.some(
      (userRole) => userRole.Role.name === UserRoles.VENDOR
    );

    if (!isVendor) {
      throw new ForbiddenException('User is not a vendor');
    }

    // Step 3: Create auth session and token
    const authSession = await this.authService.createAuthSessionAndToken(
      user,
      rdetails
    );

    // Step 4: Fetch all chain wallets generated for this vendor
    const walletDetails = await this.prisma.walletAddress.findMany({
      where: { entityId: user.uuid },
      select: { address: true, chainType: true, config: true },
    });


    return {
      accessToken: authSession.accessToken,
      user: {
        id: user.id,
        uuid: user.uuid,
        name: user.name,
        username: user.username,
        email: user.email,
        phone: user.phone,
        gender: user.gender,
        extras: user.extras,
      },
      walletDetails,
    };
  }
  async changeVendorPassword(
    user: CurrentUserInterface,
    dto: ChangePasswordDto
  ) {
    const isVendor = user.roles?.includes(UserRoles.VENDOR);
    if (!isVendor) {
      throw new ForbiddenException('User is not a vendor');
    }

    const result = await this.authService.updatePassword(user.id, dto);

    await this.prisma.authSession.deleteMany({
      where: { Auth: { userId: user.id } },
    });

    return result;
  }

  async assignToProject(dto: VendorAddToProjectDto) {
    const { vendorId, projectId } = dto;
    const [vendorUser, project] = await Promise.all([
      this.prisma.user.findUnique({ where: { uuid: vendorId } }),
      this.prisma.project.findUnique({
        where: { uuid: projectId },
        select: { chainType: true },
      }),
    ]);
    if (!vendorUser)
      throw new NotFoundException({
        message: 'Vendor not found',
        code: 'VENDOR_NOT_FOUND',
      });
    const userRoles = await this.prisma.userRole.findMany({
      where: { userId: vendorUser.id },
      include: {
        Role: {
          select: { name: true },
        },
      },
    });
    const isVendor = userRoles.some(
      (userRole) => userRole.Role.name === UserRoles.VENDOR
    );
    if (!isVendor)
      throw new BadRequestException({
        message: 'Not a vendor',
        code: 'USER_IS_NOT_A_VENDOR',
      });

    // Resolve chain-specific wallet address for this vendor; fallback to primary wallet
    let walletAddress = vendorUser.wallet;
    if (project?.chainType) {
      const chainWallet = await this.prisma.walletAddress.findFirst({
        where: {
          entityId: vendorId,
          chainType: project?.chainType,
          deletedAt: null,
        },

        select: { address: true },
      });
      if (chainWallet?.address) walletAddress = chainWallet.address;
    }

    const projectPayload = {
      uuid: vendorId,
      walletAddress,
    };

    const assigned = await this.getVendorAssignedToProject(vendorId, projectId);
    vendorUser.wallet = walletAddress;

    if (assigned)
      throw new RpcException({
        message: 'Vendor already assigned to the project!',
        code: 'VENDOR_ALREADY_ASSIGNED_TO_PROJECT',
      });
    // //2. Save vendor to project
    // await this.prisma.projectVendors.create({
    //   data: {
    //     projectId,
    //     vendorId: vendorId,
    //   },
    // });

    await handleMicroserviceCall({
      client: this.client.send(
        {
          cmd: VendorJobs.ADD_TO_PROJECT,
          uuid: projectId,
        },
        {
          ...projectPayload,
          vendor: vendorUser || null,
        }
      ),
      onSuccess: async (projectResponse) => {
        const createRes = await this.prisma.projectVendors.create({
          data: {
            projectId,
            vendorId,
            extras: {
              projectVendorIdentifier: projectResponse.id,
            },
          },
        });

        this.ssePublisher.publishEvent('vendor.event', createRes);

        console.log('Vendor successfully assigned to the project:', createRes);
      },
      onError: (error) => {
        console.error('Error syncing vendor to project:', error);
      },
    });

    await handleMicroserviceCall({
      client: this.client.send(
        { cmd: 'rahat.jobs.projects.calculate_stats' },
        {
          projectUUID: projectId,
        }
      ),
      onSuccess(response) {
        return response;
      },
      onError(error) {
        throw new RpcException({
          message: 'Microservice call failed: ' + error.message,
          code: 'MICROSERVICE_CALL_FAILED',
          params: { message: error.message },
        });
      },
    });

    return this.prisma.userRole.findFirst({
      where: {
        Role: { name: UserRoles.VENDOR },
        User: { uuid: vendorId, deletedAt: null },
      },
      include: {
        User: {
          include: {
            VendorProject: {
              include: {
                Project: true,
              },
            },
          },
        },
      },
    });
  }

  async bulkAssignToProject(dto: BulkVendorAssignToProjectDto) {
    const { vendorIds, projectIds } = dto;
    const uniqueVendorIds = [...new Set(vendorIds)];
    const uniqueProjectIds = [...new Set(projectIds)];
    const vendorUsers = await this.prisma.user.findMany({
      where: { uuid: { in: uniqueVendorIds } },
    });
    const userRoles = await this.prisma.userRole.findMany({
      where: { userId: { in: vendorUsers.map((vendor) => vendor.id) } },
      include: {
        Role: {
          select: { name: true },
        },
      },
    });
    const vendorUserIds = new Set(
      userRoles
        .filter((userRole) => userRole.Role.name === UserRoles.VENDOR)
        .map((userRole) => userRole.userId)
    );
    const vendors = vendorUsers.filter((vendor) =>
      vendorUserIds.has(vendor.id)
    );

    if (vendors.length !== uniqueVendorIds.length)
      throw new BadRequestException({
        message: 'Not a vendor',
        code: 'USER_IS_NOT_A_VENDOR',
      });

    // Check for already assigned vendors to projects
    const assignedVendors = await this.prisma.projectVendors.findMany({
      where: {
        projectId: { in: uniqueProjectIds },
        vendorId: { in: uniqueVendorIds },
      },
      // select: { projectId: true, vendorId: true },
    });

    // Create a set of strings in the format "projectId:vendorId" for quick lookup
    const assignedPairs = new Set(
      assignedVendors.map(({ projectId, vendorId }) => `${projectId}:${vendorId}`)
    );

    const results = [];
    for (const projectId of uniqueProjectIds) {
      // Filter out vendors that are already assigned to this project
      const newVendors = vendors.filter(
        ({ uuid }) => !assignedPairs.has(`${projectId}:${uuid}`)
      );

      // If no new vendors to assign, skip this project and add a message to results
      if (newVendors.length === 0) {
        results.push({
          projectId,
          message: 'All requested vendors are already assigned to this project.',
          skipped: true,
        });
        continue;
      }
      // Send the bulk assignment request to the microservice
      const projectResponse = await handleMicroserviceCall({
        client: this.client.send(
          { cmd: VendorJobs.BULK_ASSIGN_TO_PROJECTS, uuid: projectId },
          newVendors.map((vendor) => ({
            uuid: vendor.uuid,
            walletAddress: vendor.wallet,
            vendor,
          }))
        ),
        onSuccess: async (response) => {
          const createRes = await this.prisma.projectVendors.createMany({
            data: newVendors.map((vendor) => ({
              projectId,
              vendorId: vendor.uuid,
              extras: {
                projectVendorIdentifier: response.find(
                  (projectVendor: { uuid: string; id: number }) =>
                    projectVendor.uuid === vendor.uuid
                )?.id,
              },
            })),
            skipDuplicates: true,
          });
        },
        onError: (error) => {
          console.error('Error syncing vendors to project:', error);
        }
      },

      );

      // After assigning vendors, trigger the project stats calculation microservice call
      await handleMicroserviceCall({
        client: this.client.send(
          { cmd: 'rahat.jobs.projects.calculate_stats' },
          { projectUUID: projectId }
        ),
        onError: (error) => {
          throw new RpcException({
            message: 'Microservice call failed: ' + error.message,
            code: 'MICROSERVICE_CALL_FAILED',
            params: { message: error.message },
          });
        },
      });

      results.push({ projectId, response: projectResponse });
    }

    if (results.every((result) => result.skipped)) {
      throw new BadRequestException({
        message:
          'All requested vendor(s) are already assigned to the specified projects.',
        code: 'NO_NEW_VENDOR_ASSIGNMENTS',
      });
    }

    return results;
  }

  async getVendorAssignedToProject(vendorId: string, projectId: string) {
    return this.prisma.projectVendors.findUnique({
      where: { projectVendorIdentifier: { vendorId, projectId } },
      include: {
        User: true,
      },
    });
  }

  async getVendorCount() {
    const genderCounts = await this.prisma.user.groupBy({
      by: ['gender'],
      where: {
        deletedAt: null,
        UserRole: {
          some: {
            Role: { name: UserRoles.VENDOR },
          },
        },
      },
      _count: { _all: true },
    });

    const countsByGender = {
      MALE: 0,
      FEMALE: 0,
      OTHER: 0,
      UNKNOWN: 0,
    };

    for (const group of genderCounts) {
      countsByGender[group.gender] = group._count._all;
    }

    return {
      totalCounts: Object.values(countsByGender).reduce(
        (total, count) => total + count,
        0
      ),
      genderStats: countsByGender,
    };
  }

  async getVendor(id: UUID | Address) {
    let userId;
    if (isAddress(id)) {
      const entityDetails = await this.prisma.walletAddress.findUnique({
        where: { address: id },
      });
      userId = entityDetails?.entityId;
      if (!entityDetails) {
        throw new NotFoundException({
          message: `Vendor not found with id: ${id}`,
          code: 'VENDOR_NOT_FOUND_WITH_ID',
          params: { id: String(id) },
        });
      }
    } else userId = id;
    const data = await this.prisma.user.findUnique({ where: { uuid: userId } });

    if (!data) {
      throw new NotFoundException({
        message: `Vendor not found with id: ${id}`,
        code: 'VENDOR_NOT_FOUND_WITH_ID',
        params: { id: String(id) },
      });
    }

    const projectData = await this.prisma.projectVendors.findMany({
      where: { vendorId: data?.uuid },
      include: {
        Project: true,
        User: true,
      },
    });

    const walletDetails = await this.prisma.walletAddress.findMany({
      where: {
        entityId: data.uuid,
      },
      select: {
        address: true,
        chainType: true,
      },
    });
    const response = {
      ...data,
      walletDetails: walletDetails,
    };
    let projectResponse = {} as any;

    if (projectData.length === 0) {
      return response;
    }

    projectResponse.data = projectData;
    projectResponse.data[0].walletAddressDetails = walletDetails;
    // const vendorIdentifier = projectData[0]?.extras;
    // const projects = projectData.map((project) => project.Project);
    // const userdata = { ...data, projects, vendorIdentifier };


    return projectResponse;
  }

  async listVendor(dto: GetVendorsDTO) {
    const { vendorName, projectName, status, page, perPage } = dto;
    this.logger.log(
      `Listing vendors with filters - Vendor Name: ${vendorName}, Project Name: ${projectName}, Status: ${status}, Page: ${page}, Per Page: ${perPage}`
    );

    const where: any = {
      Role: {
        name: UserRoles.VENDOR,
      },
      User: {
        deletedAt: null,
      },
    };

    if (vendorName) {
      where.User.name = {
        contains: vendorName,
        mode: 'insensitive',
      };
    }

    if (status === 'Pending') {
      // Pending means no VendorProject rows at all, so projectName filter is irrelevant
      where.User = {
        ...where.User,
        VendorProject: {
          none: {},
        },
      };
    } else if (projectName) {
      const projectFilter = { Project: { name: projectName } };
      where.User = {
        ...where.User,
        VendorProject: {
          some: projectFilter,
        },
      };
    } else if (status === 'Assigned') {
      where.User = {
        ...where.User,
        VendorProject: {
          some: {},
        },
      };
    }

    const users = await paginate(
      this.prisma.userRole,
      {
        where,
        include: {
          User: {
            include: {
              VendorProject: {
                include: {
                  Project: true,
                },
              },
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      },
      {
        page,
        perPage,
      }
    );

    const userIds = users.data.map((user: any) => user.User.uuid);

    const walletDetails = await this.prisma.walletAddress.findMany({
      where: {
        entityId: { in: userIds },
      },
    });
    const walletMap = new Map<
      string,
      { address: string; chainType: string }[]
    >();
    for (const wallet of walletDetails) {
      const existing = walletMap.get(wallet.entityId) || [];
      existing.push({ address: wallet.address, chainType: wallet.chainType });
      walletMap.set(wallet.entityId, existing);
    }

    const data = users.data.map((user: any) => ({
      ...user,
      walletDetails: walletMap.get(user.User.uuid) || null,
    }));
    let result = {} as any;
    result.data = data;
    result.meta = users.meta;
    return result;
  }

  async listProjectVendor(dto) {
    const { projectId } = dto;
    const q = {
      projectId,
      deletedAt: null,
    };
    if (dto.name) {
      q['User'] = {
        name: {
          contains: dto.name,
          mode: 'insensitive',
        },
      };
    }

    const venData = await this.prisma.projectVendors.findMany({
      where: q,
      include: {
        Project: true,
        User: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
    const userIds = venData.map((user: any) => user.User.uuid);
    const walletDetails = await this.prisma.walletAddress.findMany({
      where: {
        entityId: { in: userIds },
      },
    });

    const walletMap = new Map<
      string,
      { address: string; chainType: string }[]
    >();
    for (const wallet of walletDetails) {
      const existing = walletMap.get(wallet.entityId) || [];
      existing.push({ address: wallet.address, chainType: wallet.chainType });
      walletMap.set(wallet.entityId, existing);
    }

    const data = venData.map((user) => ({
      ...user,
      walletDetails: walletMap.get(user.User.uuid) || null,
    }));

    // return venData
    return this.client.send(
      {
        cmd: VendorJobs.LIST,
        uuid: projectId,
      },

      data
    );
  }

  async listRedemptionVendor(data) {
    const uuids = data.data.map((item) => item.vendorId);
    const vendorData = await this.prisma.user.findMany({
      where: {
        uuid: {
          in: uuids,
        },
      },
    });
    const walletDetails = await this.prisma.walletAddress.findMany({
      where: {
        entityId: { in: uuids },
      },
    });

    const walletMap = new Map<
      string,
      { address: string; chainType: string }[]
    >();
    for (const wallet of walletDetails) {
      const existing = walletMap.get(wallet.entityId) || [];
      existing.push({ address: wallet.address, chainType: wallet.chainType });
      walletMap.set(wallet.entityId, existing);
    }

    const combinedData = data.data.map((item) => {
      const matchedData = vendorData.find(
        (vendor) => vendor.uuid === item.vendorId
      );
      return {
        ...item,
        Vendor: {
          ...item.Vendor,
          ...matchedData,
          walletDetails: walletMap.get(item.Vendor.uuid),
        },
      };
    });
    return { data: combinedData, meta: data.meta };
  }

  async getOtp(dto: GetVendorOtp, rdetails) {
    return this.authService.getOtp(dto, rdetails);
  }

  async verifyOtp(dto, rdetails) {
    const res = await this.authService.loginByOtp(dto, rdetails);
    if (res.accessToken) {
      return this.getUserDetails(dto);
    }
  }

  async getUserDetails(dto) {
    const challengeData = decryptChallenge(
      getSecret(),
      dto.challenge,
      CONSTANTS.CLIENT_TOKEN_LIFETIME
    );
    if (!challengeData.address)
      throw new ForbiddenException({
        message: 'Invalid credentials in challenge!',
        code: 'INVALID_CREDENTIALS_IN_CHALLENGE',
      });
    if (!dto.service) {
      dto.service = getServiceTypeByAddress(challengeData.address) as Service;
    }
    const auth = await this.authService.getByServiceId(
      challengeData.address,
      dto.service as Service
    );

    const user = await this.authService.getUserById(auth.userId);
    return user;
  }

  async updateVendor(dto, uuid: UUID) {
    // STEP 1: Load current vendor state and validate it exists
    this.logger.log(
      `Starting vendor update for UUID: ${uuid} with data: ${JSON.stringify(
        dto
      )}`
    );
    const originalVendor = await this.prisma.user.findUnique({
      where: { uuid },
    });
    if (!originalVendor)
      throw new NotFoundException({
        message: 'Vendor not found',
        code: 'VENDOR_DATA_NOT_FOUND',
      });

    // STEP 1.1: Validate email uniqueness if email is being updated
    if (dto?.email) {
      const duplicate = await this.prisma.user.findFirst({
        where: { email: dto.email, NOT: { uuid } },
      });
      if (duplicate)
        throw new BadRequestException({
          message: 'Email must be unique',
          code: 'VENDOR_EMAIL_MUST_BE_UNIQUE',
        });
    }

    // STEP 1.2: Merge extras with existing data to preserve unmodified fields
    if (dto.extras) {
      // registeredApps must stay a closed set so the frontend can safely
      // translate each value against a known enum instead of rendering
      // arbitrary caller-supplied strings verbatim.
      const registeredApps = (dto.extras as { registeredApps?: unknown })
        ?.registeredApps;
      if (registeredApps !== undefined) {
        if (!Array.isArray(registeredApps)) {
          throw new BadRequestException({
            message: 'registeredApps must be an array',
            code: 'INVALID_REGISTERED_APPS',
          });
        }
        const allowed = Object.values(VendorRegisteredApp) as string[];
        const invalid = registeredApps.filter((app) => !allowed.includes(app));
        if (invalid.length > 0) {
          throw new BadRequestException({
            message: `Invalid registered app(s): ${invalid.join(
              ', '
            )}. Allowed values: ${allowed.join(', ')}`,
            code: 'INVALID_REGISTERED_APPS',
            params: {
              invalid: invalid.join(', '),
              allowed: allowed.join(', '),
            },
          });
        }
      }
      dto.extras = { ...Object(originalVendor.extras || {}), ...dto.extras };
    }

    // STEP 1.3: Capture a snapshot of original vendor (excluding system fields) for saga rollback
    const originalSnapshot = (({
      id,
      uuid: _u,
      createdAt,
      updatedAt,
      ...rest
    }) => rest)(originalVendor);

    // STEP 2: Persist vendor update to the local database
    const result = await this.usersService.update(uuid, dto);

    // STEP 3: Fetch all projects this vendor is assigned to
    const assignedProjects = await this.prisma.projectVendors.findMany({
      where: { vendorId: uuid },
    });
    if (assignedProjects.length === 0) return result;

    // STEP 3.1: Touch updatedAt on all project-vendor links to signal a sync is in progress
    await this.prisma.projectVendors.updateMany({
      where: { vendorId: uuid },
      data: { updatedAt: new Date() },
    });

    // STEP 4: Propagate the update to each assigned project microservice (saga forward phase)
    const updatedProjects: string[] = [];

    for (const project of assignedProjects) {
      try {
        // STEP 4.1: Send vendor update to the project microservice
        this.logger.log(
          `Propagating vendor update to project ${project.projectId} for vendor UUID: ${uuid}`
        );
        await lastValueFrom(
          this.client.send(
            { cmd: VendorJobs.UPDATE, uuid: project.projectId },
            { uuid, ...dto }
          )
        );
        updatedProjects.push(project.projectId);
      } catch (error) {
        const err = error as Error;
        this.logger.error(
          `Saga failed at project ${project.projectId}: ${err.message}`
        );

        // STEP 4.2: Saga compensation — revert local vendor record to the original snapshot
        await this.revertVendorUpdate(originalSnapshot, uuid);

        // STEP 4.3: Saga compensation — re-send original snapshot to all previously updated projects
        await Promise.allSettled(
          updatedProjects.map((projectId) =>
            lastValueFrom(
              this.client.send(
                { cmd: VendorJobs.UPDATE, uuid: projectId },
                { uuid, ...originalSnapshot }
              )
            ).catch((e: Error) =>
              this.logger.error(
                `Failed to revert project ${projectId}: ${e.message}`
              )
            )
          )
        );

        throw new BadRequestException({
          message: `Vendor update saga failed at project ${project.projectId}: ${err.message}`,
          code: 'VENDOR_UPDATE_SAGA_FAILED',
          params: { projectId: project.projectId, message: err.message },
        });
      }
    }

    return result;
  }

  private async revertVendorUpdate(
    snapshot: Record<string, unknown>,
    uuid: string
  ) {
    await this.prisma.user.update({ where: { uuid }, data: snapshot });
  }

  async removeVendor(uuid: UUID, projectId?: UUID) {
    const isVendor = await this.prisma.user.findFirst({
      where: {
        uuid,
      },
    });
    if (!isVendor)
      throw new NotFoundException({
        message: 'Data not Found',
        code: 'VENDOR_DATA_NOT_FOUND',
      });

    if (!projectId) {
      const result = await this.usersService.delete(uuid);
      return result;
    }

    const isProjectVendor = await this.prisma.projectVendors.findFirst({
      where: {
        projectId: projectId,
        vendorId: uuid,
      },
    });

    if (!isProjectVendor)
      throw new NotFoundException({
        message: 'Project vendor not found',
        code: 'PROJECT_VENDOR_NOT_FOUND',
      });

    const result = await this.prisma.projectVendors.deleteMany({
      where: {
        projectId: projectId,
        vendorId: uuid,
      },
    });

    this.ssePublisher.publishEvent('vendor.event', result);

    return this.client.send({ cmd: VendorJobs.REMOVE }, uuid);
  }

  async getVendorClaimStats(dto) {
    const { projectId } = dto;
    const projectVendors = await this.prisma.projectVendors.findMany({
      where: {
        projectId,
      },
      select: {
        User: true,
      },
    });
    return this.client.send(
      { cmd: VendorJobs.GET_VENDOR_STATS, uuid: projectId },
      projectVendors
    );
  }

  async getVendorByUuid(dto: { projectId: string; vendorId: string }) {
    const vendor = await this.prisma.projectVendors.findUnique({
      where: {
        projectVendorIdentifier: dto,
      },
      include: {
        User: true,
      },
    });

    if (!vendor) return null;

    const walletDetails = await this.prisma.walletAddress.findMany({
      where: { entityId: dto.vendorId },
    });

    return {
      ...vendor,
      User: {
        ...vendor.User,
        walletDetails: walletDetails.map((w) => ({
          address: w.address,
          chainType: w.chainType,
        })),
      },
    };
  }
}
