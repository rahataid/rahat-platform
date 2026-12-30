// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import { MailerService } from '@nestjs-modules/mailer';
import { InjectQueue, Process, Processor } from '@nestjs/bull';
import { BadRequestException, Inject, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ClientProxy, RpcException } from '@nestjs/microservices';
import { PhoneStatus } from '@prisma/client';
import { CreateBeneficiaryDto } from '@rahataid/extensions';
import {
  BeneficiaryConstants,
  BeneficiaryEvents,
  BeneficiaryJobs,
  BQUEUE,
  generateRandomWallet,
  ProjectContants,
} from '@rahataid/sdk';
import { withFamilySize } from '@rahataid/sdk/utils/family-size';
import { SsePublisherService } from '@rahataid/sse';
import { PrismaService } from '@rumsan/prisma';
import { Job, Queue } from 'bull';
import { randomUUID, UUID } from 'crypto';
import { PhoneNumberUtil } from 'google-libphonenumber';
import Redis from 'ioredis';
import { BeneficiaryStatsUpdateService } from '../beneficiary/beneficiary-stats-update.service';
import { splitBeneficiaryPII } from '../beneficiary/helpers';
import { handleMicroserviceCall } from '../utils/handleMicroserviceCall';
import { trimNonAlphaNumericValue } from '../utils/sanitize-data';
import {
  findTempBenefGroups,
  GroupValidationBatch,
  publishGroupValidationEvent,
  SYNC_TRACKING_REDIS,
  validateDupicateWallet
} from './processor.utils';

const BATCH_SIZE = 500;

@Processor(BQUEUE.RAHAT_BENEFICIARY)
export class BeneficiaryProcessor {
  private readonly logger = new Logger(BeneficiaryProcessor.name);
  constructor(
    private readonly mailerService: MailerService,
    private readonly prisma: PrismaService,
    @Inject(ProjectContants.ELClient) private readonly client: ClientProxy,
    private readonly eventEmitter: EventEmitter2,
    @InjectQueue(BQUEUE.RAHAT_BENEFICIARY)
    private readonly beneficiaryQueue: Queue,
    @Inject(SYNC_TRACKING_REDIS) private readonly syncTrackingRedis: Redis,
    private readonly statsUpdateService: BeneficiaryStatsUpdateService,
    private readonly ssePublisher: SsePublisherService,
  ) { }

  @Process({ name: BeneficiaryJobs.UPDATE_STATS, concurrency: 1 })
  async updateStats(job: Job<{ projectUUID?: string | null }>) {
    return this.statsUpdateService.updateStats(job.data?.projectUUID);
  }

  @Process(BeneficiaryJobs.IMPORT_TEMP_BENEFICIARIES)
  async importTempBeneficiary(job: Job<any>) {
    try {
      const { groupUUID } = job.data;
      const tempGroup = await this.prisma.tempGroup.findUnique({
        where: { uuid: groupUUID },
      });
      const groups = await findTempBenefGroups(this.prisma as any, groupUUID);
      if (!groups.length) return;
      const beneficiaries = groups.map((f) => f.tempBeneficiary);
      if (!beneficiaries.length) return;

      // Validate duplicate phones and wallets
      // const dupliPhones = await validateDupicatePhone(
      //   this.prisma,
      //   beneficiaries
      // );
      // if (dupliPhones.length)
      //   throw new Error(`Duplicate phones found: ${dupliPhones.toString()}`);
      const dupliWallets = await validateDupicateWallet(
        this.prisma as any,
        beneficiaries
      );
      if (dupliWallets.length)
        throw new Error(
          `Duplicate walletAddress found: ${dupliWallets.toString()}`
        );

      // =====Txn start====
      for (let i = 0; i < beneficiaries.length; i += BATCH_SIZE) {
        const batch = beneficiaries.slice(i, i + BATCH_SIZE);
        await this.prisma.$transaction(
          async (txn) => {
            await importAndAddToGroup({ txn, beneficiaries: batch, tempGroup });
          },
          {
            maxWait: 5000,
            timeout: 25000,
          }
        );
      }
      // ====Txn start end===
      await removeTempGroup(this.prisma, tempGroup.uuid);
      await this.eventEmitter.emitAsync(
        BeneficiaryEvents.IMPORTED_TEMP_BENEFICIARIES_FROM_CT,
        { projectUuid: null }
      );
    } catch (err) {
      this.logger.error('Import Error=>', err.message);
      throw err;
    }
  }

  @Process(BeneficiaryJobs.GENERATE_LINK)
  async generateLink(job: Job<any>) {
    if (job.data) {
      await this.mailerService.sendMail({
        to: job.data.email,
        from: 'raghav.kattel@rumsan.net',
        subject: 'Wallet Verification Link',
        template: './wallet-verification',
        context: { encryptedData: job.data.encrypted, name: job.data.name },
      });
      this.logger.log('Email sent to', job.data.email);
      return true;
    }

    throw new BadRequestException();
  }

  @Process({
    name: BeneficiaryJobs.IMPORT_BENEFICIARY_LARGE_QUEUE,
    concurrency: 1,
  })
  async importBeneficiaryLargeQueue(
    job: Job<{
      data: CreateBeneficiaryDto[];
      projectUUID: UUID;
      batchNumber: number;
      ignoreExisting: boolean;
      totalBatches: number;
      automatedGroupOption: {
        groupKey: string;
        createAutomatedGroup: boolean;
      };
    }>
  ) {
    const {
      data: beneficiaries,
      projectUUID,
      ignoreExisting,
      batchNumber,
      totalBatches,
      automatedGroupOption,
    } = job.data;

    // const canProceed = await canProcessJob(job, this.logger);
    // if (!canProceed) {
    //   return; // Stop processing if the queue is busy
    // }

    // Helper function to validate phone numbers and wallet addresses
    const validateBeneficiaries = async (
      batch: CreateBeneficiaryDto[],
      prisma: PrismaService
    ) => {
      const phoneNumbers = batch.map(
        (beneficiary) => beneficiary.piiData.phone
      );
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

    // Log the size of the current batch being processed
    this.logger.log(
      `Batch ${batchNumber} contains ${beneficiaries.length} beneficiaries.`
    );

    await this.prisma
      .$transaction(
        async (txn) => {
          // Validate and possibly filter out duplicates
          const filteredBatch = await validateBeneficiaries(
            beneficiaries,
            this.prisma
          );
          if (filteredBatch.length === 0) {
            this.logger.log(
              `Batch ${batchNumber} skipped, no new beneficiaries after filtering.`
            );
            return; // Skip the batch if there are no valid beneficiaries to process
          }

          // Pre-generate UUIDs and wallet addresses if necessary
          filteredBatch.forEach((beneficiary) => {
            beneficiary.uuid = beneficiary.uuid || randomUUID();
            beneficiary.walletAddress =
              beneficiary.walletAddress || generateRandomWallet().address;
          });

          // Separate PII data and beneficiary data
          const beneficiariesData = filteredBatch.map(
            ({ piiData, ...data }) => data
          );

          const piiDataList = filteredBatch.map(({ uuid, piiData }) => ({
            ...piiData,
            uuid,
          }));

          // Insert beneficiaries in bulk
          const insertedBeneficiaries = await txn.beneficiary
            .createManyAndReturn({
              data: beneficiariesData,
            })
            .catch((error) => {
              console.error(`Failed to insert beneficiaries: ${error.message}`);
              throw new RpcException(
                `Failed to insert beneficiaries: ${error.message}`
              );
            });
          // // Retrieve inserted beneficiaries for linking PII data
          // const insertedBeneficiaries = await txn.beneficiary.findMany({
          //   where: {
          //     uuid: { in: filteredBatch.map((beneficiary) => beneficiary.uuid) },
          //   },
          // });

          // Map PII data with correct beneficiary IDs
          const piiBulkInsertData = piiDataList.map((piiData) => {
            const beneficiary = insertedBeneficiaries.find(
              (b) => b.uuid === piiData.uuid
            );
            return {
              beneficiaryId: beneficiary.id,
              ...piiData,
              uuid: undefined, // Remove temporary UUID
              phone: piiData.phone
                ? piiData.phone.toString()
                : BeneficiaryConstants.UNPHONED_PLACEHOLDER,
            };
          });

          // Insert PII data in bulk
          if (piiBulkInsertData.length > 0) {
            await txn.beneficiaryPii.createMany({ data: piiBulkInsertData });
          }

          // for automated grouping
          let createdBenGroups;
          if (automatedGroupOption.createAutomatedGroup) {
            const uniqueGroup = [
              ...new Set(
                beneficiaries.map(
                  (b) =>
                    b[
                    trimNonAlphaNumericValue(
                      automatedGroupOption?.groupKey
                    ).toLowerCase()
                    ]
                )
              ),
            ];

            const groups = await txn.beneficiaryGroup.findMany({
              where: {
                name: {
                  in: uniqueGroup,
                },
              },
            });
            const beneficiaryGroupData = insertedBeneficiaries.map((b) => {
              const beneficiaryId = b.uuid;
              const beneficiaryGroupId = groups.find(
                (g) =>
                  g.name ===
                  b[
                  trimNonAlphaNumericValue(
                    automatedGroupOption?.groupKey
                  ).toLowerCase()
                  ]
              ).uuid;
              return {
                beneficiaryId,
                beneficiaryGroupId,
              };
            });

            createdBenGroups = await txn.groupedBeneficiaries
              .createManyAndReturn({
                data: beneficiaryGroupData,
                skipDuplicates: true,
                select: {
                  Beneficiary: true,
                  beneficiaryGroup: true,
                  uuid: true,
                },
              })
              .catch((error) => {
                console.error(
                  `Failed to insert beneficiaries: ${error.message}`
                );
                throw new RpcException(
                  `Failed to insert beneficiaries: ${error.message}`
                );
              });
          }

          // Assign beneficiaries to the project if projectUUID is provided
          if (projectUUID) {
            // if (projectUUID && !automatedGroupOption.groupKey) {
            await txn.beneficiaryProject
              .createMany({
                data: insertedBeneficiaries.map(({ uuid }) => ({
                  beneficiaryId: uuid,
                  projectId: projectUUID,
                })),
              })
              .catch((error) => {
                console.error(
                  `Failed to assign beneficiaries to project: ${error.message}`
                );
                throw new RpcException(
                  `Failed to assign beneficiaries to project: ${error.message}`
                );
              });

            const assignPromises = insertedBeneficiaries.map((b) => {
              const projectPayload = {
                uuid: b.uuid,
                walletAddress: b.walletAddress,
                extras: {
                  location: b?.location,
                  ...(typeof b.extras === 'object' ? b.extras : {}),
                },

                isVerified: b?.isVerified,
              };
              return handleMicroserviceCall({
                client: this.client.send(
                  { cmd: BeneficiaryJobs.ADD_TO_PROJECT, uuid: projectUUID },
                  projectPayload
                ),
                onSuccess: (response) => {
                  this.logger.log(
                    `Successfully assigned beneficiary ${b.uuid} to project ${projectUUID}`
                  );
                  return response;
                },
                onError(error) {
                  throw new RpcException(error.message);
                },
              });
            });

            await Promise.all(assignPromises);
          }

          // if (automatedGroupOption.groupKey && projectUUID) {
          //   const assignedGroupsToProject = createdBenGroups.map((bg) => {
          //     const payload = {
          //       beneficiaryGroupId: bg.beneficiaryGroup.uuid,
          //       projectId: projectUUID,
          //     };
          //     return handleMicroserviceCall({
          //       client: this.client.send(
          //         {
          //           cmd: BeneficiaryJobs.ASSIGN_GROUP_TO_PROJECT,
          //           uuid: projectUUID,
          //         },
          //         payload
          //       ),
          //       onSuccess(response) {
          //         return response;
          //       },
          //       onError(error) {
          //         throw new RpcException(error.message);
          //       },
          //     });
          //   });
          //   await Promise.all(assignedGroupsToProject);
          // }
          this.logger.log(`Successfully processed batch ${batchNumber}`);
        },
        {
          timeout: 25000,
        }
      )
      .catch((error) => {
        console.error(
          `Failed to process batch ${batchNumber}: ${error.message}`
        );
        throw new RpcException(`Batch ${batchNumber} failed: ${error.message}`);
      });

    this.eventEmitter.emit(BeneficiaryEvents.BENEFICIARY_ASSIGNED_TO_PROJECT, {
      projectUuid: projectUUID,
    });

    return {
      success: true,
      message: `Batch ${batchNumber} of ${totalBatches} processed successfully.`,
    };
  }

  @Process({
    name: BeneficiaryJobs.CHECK_BENEFICIARY_PHONE_NUMBER,
    concurrency: 1,
  })
  async checkBeneficiaryPhone(
    job: Job<{ uuid: string; phone: string; groupValidation?: GroupValidationBatch }>
  ) {
    const { uuid, phone } = job.data;
    this.logger.log(`Checking beneficiary phone number for benf: ${uuid}`);

    try {
      const benf = await this.prisma.beneficiary.findUnique({
        where: { uuid },
      });

      if (!benf) {
        this.logger.error(`Beneficiary not found: ${uuid}`);
        return;
      }

      const benfExtras = benf.extras
        ? JSON.parse(JSON.stringify(benf.extras))
        : {};

      if (!phone) {
        this.logger.error(`No phone number for beneficiary: ${uuid}`);
        await this.updateExtras(uuid, {
          phoneStatus: PhoneStatus.NO_PHONE,
          extras: {
            ...benfExtras,
            error: 'Beneficiary does not have phone number',
          },
        });
        return;
      }

      const { success, isValid } = await this.isValidNepaliNumber(phone);
      if (!isValid) {
        this.logger.warn(
          `Invalid phone number for beneficiary ${uuid}: ${phone}`
        );
        await this.updateExtras(uuid, {
          extras: {
            ...benfExtras,
            error: 'Invalid phone number',
            validPhoneNumber: false,
          },
        });
        return;
      }

      if (!success) {
        this.logger.warn(
          `Error checking phone number for beneficiary ${uuid}: ${phone}`
        );
        await this.updateExtras(uuid, {
          extras: {
            ...benfExtras,
            error: 'Error checking phone number',
            validPhoneNumber: false,
          },
        });
        return;
      }

      this.logger.log(`Phone number is valid for beneficiary: ${uuid}`);

      delete benfExtras.error;

      await this.updateExtras(uuid, {
        extras: {
          ...benfExtras,
          validPhoneNumber: true,
        },
      });

      return;
    } catch (error) {
      this.logger.error('Error checking phone number', error);
      return;
    } finally {
      await publishGroupValidationEvent(
        this.syncTrackingRedis,
        this.ssePublisher,
        job.id,
        job.data.groupValidation,
        this.logger
      );
    }
  }

  async updateExtras(
    uuid: string,
    data: Partial<{ phoneStatus: PhoneStatus; extras: Record<string, any> }>
  ) {
    await this.prisma.beneficiary.update({
      where: { uuid },
      data,
    });
  }

  async isValidNepaliNumber(
    phone: string
  ): Promise<{ success: boolean; isValid: boolean }> {
    const phoneUtil = PhoneNumberUtil.getInstance();
    try {
      const number = phoneUtil.parse(phone, 'NP');
      const isValid =
        phoneUtil.isValidNumber(number) &&
        phoneUtil.getRegionCodeForNumber(number) === 'NP';
      return {
        success: true,
        isValid,
      };
    } catch (e) {
      this.logger.error('Error validating nepali number', e);
      return {
        success: false,
        isValid: false,
      };
    }
  }

  @Process({
    name: BeneficiaryJobs.SYNC_GROUP_BENEFICIARIES_TO_PROJECT,
    concurrency: 1,
  })
  async syncGroupToProject(job: Job<{ groupUuid: string; projectId: string }>) {
    const { groupUuid, projectId } = job.data;
    this.logger.log(`Starting sync: group ${groupUuid} → project ${projectId}`);

    const total = await this.prisma.groupedBeneficiaries.count({
      where: { beneficiaryGroupId: groupUuid, deletedAt: null },
    });

    if (!total) {
      this.logger.log(`No beneficiaries in group ${groupUuid}, skipping`);
      return;
    }

    const group = await this.prisma.beneficiaryGroup.findUnique({
      where: { uuid: groupUuid },
      select: { groupPurpose: true },
    });

    const BATCH_SIZE = 100;
    const totalBatches = Math.ceil(total / BATCH_SIZE);

    for (let batchIdx = 0; batchIdx < totalBatches; batchIdx++) {
      const page = await this.prisma.groupedBeneficiaries.findMany({
        where: { beneficiaryGroupId: groupUuid, deletedAt: null },
        select: {
          Beneficiary: {
            select: {
              uuid: true,
              walletAddress: true,
              gender: true,
              extras: true,
              location: true,
              latitude: true,
              longitude: true,
              age: true,
              bankedStatus: true,
              internetStatus: true,
              phoneStatus: true,
              isVerified: true,
              pii: {
                select: { phone: true, name: true, email: true, extras: true },
              },
            },
          },
        },
        orderBy: { uuid: 'asc' },
        skip: batchIdx * BATCH_SIZE,
        take: BATCH_SIZE,
      });

      const beneficiariesData = page.map(({ Beneficiary: b }) => ({
        uuid: b.uuid,
        walletAddress: b.walletAddress,
        gender: b.gender,
        isVerified: b.isVerified,
        extras: {
          ...((b.extras as object) || {}),
          phone: b.pii?.phone || null,
          ...(b.pii?.name != null ? { name: b.pii.name } : {}),
          ...((b.pii?.extras as any)?.govtIDNumber ||
            (b.pii?.extras as any)?.governmentId
            ? {
              governmentId:
                (b.pii?.extras as any)?.govtIDNumber ||
                (b.pii?.extras as any)?.governmentId,
            }
            : {}),
          ...(b.location != null ? { location: b.location } : {}),
          ...(b.latitude != null ? { latitude: b.latitude } : {}),
          ...(b.longitude != null ? { longitude: b.longitude } : {}),
          ...(b.age != null ? { age: b.age } : {}),
          ...(b.bankedStatus != null ? { bankedStatus: b.bankedStatus } : {}),
          ...(b.internetStatus != null
            ? { internetStatus: b.internetStatus }
            : {}),
          ...(b.phoneStatus != null ? { phoneStatus: b.phoneStatus } : {}),
        },
        phone: b.pii?.phone || null,
      }));

      await this.beneficiaryQueue.add(
        BeneficiaryJobs.SYNC_BENEFICIARY_BATCH_TO_PROJECT,
        { groupUuid, projectId, beneficiariesData, totalBatches, groupPurpose: group?.groupPurpose ?? null },
        { attempts: 3, removeOnComplete: true, backoff: { type: 'exponential', delay: 2000 } },
      );

      this.logger.log(
        `Queued sync batch ${batchIdx + 1
        }/${totalBatches} for group ${groupUuid} → project ${projectId}`
      );
    }

    this.logger.log(
      `Queued all ${totalBatches} sync batches for group ${groupUuid} → project ${projectId} (${total} beneficiaries)`
    );
  }

  @Process({
    name: BeneficiaryJobs.SYNC_BENEFICIARY_BATCH_TO_PROJECT,
    concurrency: 1,
  })
  async syncBeneficiaryBatchToProject(
    job: Job<{
      groupUuid: string;
      projectId: string;
      beneficiariesData: any[];
      totalBatches: number;
      groupPurpose?: string | null;
    }>,
  ) {
    const { groupUuid, projectId, beneficiariesData, totalBatches, groupPurpose } = job.data;

    await handleMicroserviceCall({
      client: this.client.send(
        { cmd: BeneficiaryJobs.SYNC_IMPORTED_GROUP_BENEFICIARIES, uuid: projectId },
        { beneficiariesData, groupUuid, ...(groupPurpose ? { groupPurpose } : {}) },
      ),
    });

    this.logger.log(
      `Sync group ${groupUuid} → project ${projectId}: batch complete (${beneficiariesData.length} beneficiaries)`
    );

    await this.markBatchDoneAndNotifyIfComplete(
      groupUuid,
      projectId,
      totalBatches
    );
  }

  private async markBatchDoneAndNotifyIfComplete(
    groupUuid: string,
    projectId: string,
    totalBatches: number
  ) {
    const key = `sync:group:${groupUuid}:project:${projectId}:completed`;
    const redis = this.syncTrackingRedis;

    const completed = await redis.incr(key);
    if (completed === 1) {
      // Ensure the counter doesn't linger forever if something goes wrong.
      await redis.expire(key, 60 * 60 * 24);
    }

    if (completed < totalBatches) return;

    await redis.del(key);

    this.logger.log(
      `All ${totalBatches} batches synced for group ${groupUuid} → project ${projectId}, notifying project`
    );

    await handleMicroserviceCall({
      client: this.client.send(
        {
          cmd: BeneficiaryJobs.SYNC_GROUP_BENEFICIARIES_TO_PROJECT_COMPLETED,
          uuid: projectId,
        },
        { groupUuid }
      ),
    });
  }
}

// Helper function to check for duplicates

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

// Mock function to generate random wallet address

//===========Import helper txns=====================
async function importAndAddToGroup({ txn, beneficiaries, tempGroup }) {
  const { name, uuid: tempGUID } = tempGroup;
  const group = await upsertGroup(txn, name);
  for (const benef of beneficiaries) {
    const { uuid, ...rest } = benef;
    const { piiData, nonPii } = splitBeneficiaryPII(rest);
    const newBenef = await upsertBeneficiary(txn, nonPii, piiData);
    const piiDataPayload = { ...piiData, beneficiaryId: newBenef.id };
    await upsertPiiData(txn, piiDataPayload);
    await addBenefToGroup(txn, group.uuid, newBenef.uuid);
    const removed = await removeFromTempBenefGroup(txn, uuid, tempGUID);
    await removeTempBeneficiary(txn, removed.tempBenefUID);
  }
}

async function upsertBeneficiary(txn: any, row: any, piiData: any) {
  const data = { ...row, extras: withFamilySize(row.extras) };
  const pii = await txn.beneficiaryPii.findUnique({
    where: { phone: piiData.phone },
    select: { beneficiaryId: true },
  });

  if (pii) {
    return txn.beneficiary.update({
      where: { id: pii.beneficiaryId },
      data: data,
    });
  } else {
    return txn.beneficiary.create({
      data: data,
    });
  }
}

async function upsertPiiData(txn: any, data: any) {
  return txn.beneficiaryPii.upsert({
    where: { phone: data.phone },
    update: data,
    create: data,
  });
}

async function addBenefToGroup(txn: any, groupUID: UUID, benefUID: UUID) {
  const payload = {
    beneficiaryGroupId: groupUID,
    beneficiaryId: benefUID,
  };
  return txn.groupedBeneficiaries.upsert({
    where: {
      beneficiaryGroupIdentifier: payload,
    },
    update: payload,
    create: payload,
  });
}

async function removeTempBeneficiary(txn: any, uuid: UUID) {
  const rows = await txn.tempBeneficiaryGroup.findMany({
    where: { tempBenefUID: uuid },
  });
  if (rows.length) return;
  return txn.tempBeneficiary.delete({ where: { uuid } });
}

async function upsertGroup(txn: any, name: string) {
  return txn.beneficiaryGroup.upsert({
    where: { name },
    update: { name },
    create: { name },
  });
}

async function removeFromTempBenefGroup(
  txn: any,
  benefUID: UUID,
  groupUUID: UUID
) {
  return txn.tempBeneficiaryGroup.delete({
    where: {
      tempBeneficiaryGroupIdentifier: {
        tempBenefUID: benefUID,
        tempGroupUID: groupUUID,
      },
    },
  });
}

async function removeTempGroup(prisma: any, tempGroupUID: string) {
  return prisma.tempGroup.delete({ where: { uuid: tempGroupUID } });
}

//=========== // End Import helper txns=====================
