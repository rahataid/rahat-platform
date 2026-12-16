import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { BQUEUE } from '@rahataid/sdk';
import { BeneficiaryEvents, BeneficiaryJobs } from '@rahataid/sdk/beneficiary';
import { SsePublisherService } from '@rahataid/sse';
import { SettingsService } from '@rumsan/extensions/settings';
import { PrismaService } from '@rumsan/prisma';
import { Job } from 'bull';
import { mapCSVRows, MappedRow, parseCSVBuffer } from '../imports/csv-parser.util';
import {
  generateErrorCSV,
  validateAgainstDB,
  validateRows,
  ValidationError,
} from '../imports/import-validator.util';
import { ImportsService } from '../imports/imports.service';
import { MultiChainWalletResult, WalletService } from '../wallet/wallet.service';

const BATCH_SIZE = 500;
const WALLET_GENERATION_BATCH_SIZE = 100;

@Processor(BQUEUE.RAHAT_IMPORT)
export class ImportProcessor {
  private readonly logger = new Logger(ImportProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly importsService: ImportsService,
    private readonly walletService: WalletService,
    private readonly eventEmitter: EventEmitter2,
    private readonly settingsService: SettingsService,
    private readonly ssePublisher: SsePublisherService,
  ) { }

  @Process({ name: BeneficiaryJobs.IMPORT_V2, concurrency: 1 })
  async processImport(job: Job<{ importUuid: string }>) {
    const { importUuid } = job.data;
    this.logger.log(`Starting import processing for: ${importUuid}`);

    try {
      // 1. Fetch import record
      const importRecord = await this.prisma.beneficiaryImport.findUniqueOrThrow({
        where: { uuid: importUuid },
      });

      if (importRecord.status !== 'PROCESSING') {
        throw new Error(`Import ${importUuid} is not in PROCESSING status`);
      }

      // 2. Download CSV from R2
      await job.progress({ phase: 'parsing', percent: 5, total: 0, processed: 0 });
      const { buffer } = await this.importsService.getFileStream(importUuid);

      // PHASE 1: PARSING (0% → 30%)
      this.logger.log(`Parsing CSV for import: ${importUuid}`);
      const { rows: originalRows } = parseCSVBuffer(buffer);
      const totalRows = originalRows.length;

      if (totalRows === 0) {
        await this.failImport(importUuid, job, 'CSV file is empty');
        return;
      }

      await job.progress({ phase: 'parsing', percent: 15, total: totalRows, processed: 0 });

      const mappedRows = mapCSVRows(originalRows);
      await job.progress({ phase: 'parsing', percent: 30, total: totalRows, processed: totalRows });
      this.logger.log(`Parsed ${totalRows} rows for import: ${importUuid}`);

      // PHASE 2: VALIDATION (30% → 60%)
      this.logger.log(`Validating rows for import: ${importUuid}`);
      await job.progress({ phase: 'validating', percent: 35, total: totalRows, processed: 0 });

      // 2a. Validate within CSV (required fields, duplicate phones)
      const uniquePhoneSetting = await this.settingsService.getByName('REQUIRED_UNIQUE_BENF_NUMBER');
      const requireUniquePhone = uniquePhoneSetting?.value !== false;
      const csvValidation = validateRows(mappedRows, originalRows, requireUniquePhone);
      await job.progress({ phase: 'validating', percent: 45, total: totalRows, processed: 0 });

      // 2b. Validate against DB (phone + walletAddress uniqueness)
      const dbValidation = await validateAgainstDB(mappedRows, originalRows, this.prisma, requireUniquePhone);

      const allErrors: ValidationError[] = [
        ...csvValidation.errors,
        ...dbValidation.errors,
      ];

      if (allErrors.length > 0) {
        this.logger.warn(`Validation failed for import ${importUuid}: ${allErrors.length} errors`);

        // Generate error CSV and upload to R2
        const errorBuffer = generateErrorCSV(allErrors);
        const errorFileR2Key = await this.importsService.uploadErrorFile(importUuid, errorBuffer);

        // Summarize errors (don't store full rowData in extras to avoid bloat)
        const errorSummary = allErrors.map(({ row, field, message }) => ({ row, field, message }));

        await this.importsService.updateExtras(importUuid, {
          errors: errorSummary,
          errorFileR2Key,
          errorCount: allErrors.length,
        });
        await this.importsService.updateStatus(importUuid, 'FAILED');

        await job.progress({
          phase: 'failed',
          percent: 60,
          total: totalRows,
          processed: 0,
          errors: errorSummary,
          hasErrorFile: true,
        });
        return;
      }

      await job.progress({ phase: 'validating', percent: 60, total: totalRows, processed: 0 });
      this.logger.log(`Validation passed for import: ${importUuid}`);

      // PHASE 2.5: WALLET GENERATION (60% → 62%)
      const multiChainWallets = await this.generateWalletsForRows(mappedRows, job, totalRows);

      // PHASE 3: IMPORT (62% → 100%)
      this.logger.log(`Starting bulk import for: ${importUuid}`);
      await job.progress({ phase: 'importing', percent: 62, total: totalRows, processed: 0 });

      const groupUuid = await this.executeBulkImport(importUuid, mappedRows, importRecord.groupName, job, totalRows, multiChainWallets);

      // Success
      const completedImport = await this.importsService.updateExtras(importUuid, {
        importedCount: totalRows,
        completedAt: new Date().toISOString(),
      });
      await this.ssePublisher.publishEvent('import.event', completedImport);

      try {
        await this.importsService.scheduleStatsRefresh();
        this.logger.log(`Queued beneficiary stats refresh after import: ${importUuid}`);
      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));
        this.logger.error(`Failed to queue stats refresh after import ${importUuid}: ${err.message}`);
      }

      // Fire event so listener can check if group is assigned to any project and enqueue sync
      if (groupUuid) {
        this.eventEmitter.emit(BeneficiaryEvents.GROUP_IMPORTED, { groupUuid });
        this.logger.log(`Emitted GROUP_IMPORTED event for group: ${groupUuid}`);
      }

      await job.progress({ phase: 'completed', percent: 100, total: totalRows, processed: totalRows });
      this.logger.log(`Import completed successfully: ${importUuid} (${totalRows} beneficiaries)`);
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.logger.error(`Import failed for ${importUuid}: ${err.message}`, err.stack);
      await this.failImport(importUuid, job, err.message);
    }
  }

  private async executeBulkImport(
    importUuid: string,
    mappedRows: MappedRow[],
    groupName: string,
    job: Job,
    totalRows: number,
    multiChainWallets: Map<number, MultiChainWalletResult>,
  ): Promise<string> {
    const batches = createBatches(mappedRows, BATCH_SIZE);
    const totalBatches = batches.length;
    const rowToIndex = new Map(mappedRows.map((row, index) => [row, index]));

    const groupUuid = await this.prisma.$transaction(
      async (tx) => {
        // 1. Upsert BeneficiaryGroup
        const group = await tx.beneficiaryGroup.upsert({
          where: { name: groupName },
          create: { name: groupName },
          update: {},
        });

        let processedCount = 0;

        // 2. Process each batch
        for (let batchIdx = 0; batchIdx < totalBatches; batchIdx++) {
          const batch = batches[batchIdx];

          for (const row of batch) {
            const beneficiaryUuid = row.beneficiary.uuid || crypto.randomUUID();
            const incomingBeneficiaryExtras = Object.keys(row.extras).length > 0 ? row.extras : undefined;
            const incomingPiiExtras = row.pii.extras || undefined;

            const existingBeneficiary = await tx.beneficiary.findUnique({
              where: { uuid: beneficiaryUuid },
              select: {
                id: true,
                uuid: true,
                extras: true,
                pii: {
                  select: {
                    extras: true,
                  },
                },
              },
            });

            const mergedBeneficiaryExtras = incomingBeneficiaryExtras
              ? { ...Object(existingBeneficiary?.extras || {}), ...incomingBeneficiaryExtras }
              : undefined;
            const mergedPiiExtras = incomingPiiExtras
              ? { ...Object(existingBeneficiary?.pii?.extras || {}), ...incomingPiiExtras }
              : undefined;

            const beneficiary = existingBeneficiary
              ? await tx.beneficiary.update({
                where: { uuid: beneficiaryUuid },
                data: {
                  gender: row.beneficiary.gender || 'UNKNOWN',
                  walletAddress: row.beneficiary.walletAddress,
                  birthDate: row.beneficiary.birthDate || null,
                  age: row.beneficiary.age || null,
                  location: row.beneficiary.location || null,
                  latitude: row.beneficiary.latitude || null,
                  longitude: row.beneficiary.longitude || null,
                  extras: mergedBeneficiaryExtras,
                  notes: row.beneficiary.notes || null,
                  bankedStatus: row.beneficiary.bankedStatus || 'UNKNOWN',
                  internetStatus: row.beneficiary.internetStatus || 'UNKNOWN',
                  phoneStatus: row.beneficiary.phoneStatus || 'UNKNOWN',
                },
                select: { id: true, uuid: true },
              })
              : await tx.beneficiary.create({
                data: {
                  uuid: beneficiaryUuid,
                  gender: row.beneficiary.gender || 'UNKNOWN',
                  walletAddress: row.beneficiary.walletAddress,
                  birthDate: row.beneficiary.birthDate || null,
                  age: row.beneficiary.age || null,
                  location: row.beneficiary.location || null,
                  latitude: row.beneficiary.latitude || null,
                  longitude: row.beneficiary.longitude || null,
                  extras: incomingBeneficiaryExtras,
                  notes: row.beneficiary.notes || null,
                  bankedStatus: row.beneficiary.bankedStatus || 'UNKNOWN',
                  internetStatus: row.beneficiary.internetStatus || 'UNKNOWN',
                  phoneStatus: row.beneficiary.phoneStatus || 'UNKNOWN',
                },
                select: { id: true, uuid: true },
              });

            // Upsert per-chain wallet addresses into tbl_wallet_addresses
            const rowIndex = rowToIndex.get(row);
            const walletResult = rowIndex !== undefined ? multiChainWallets.get(rowIndex) : undefined;
            if (walletResult) {
              for (const wallet of walletResult.wallets) {
                await tx.walletAddress.upsert({
                  where: { address: wallet.address },
                  create: {
                    entityId: beneficiary.uuid,
                    address: wallet.address,
                    isPrimary: wallet.chain === walletResult.defaultChain,
                    isVerified: true,
                    chainType: wallet.chain,
                    config: { privateKey: wallet.privateKey, address: wallet.address, chain: wallet.chain },
                  },
                  update: {
                    entityId: beneficiary.uuid
                  },
                });
              }
            }

            await tx.beneficiaryPii.upsert({
              where: { beneficiaryId: beneficiary.id },
              create: {
                beneficiaryId: beneficiary.id,
                name: row.pii.name || null,
                phone: row.pii.phone,
                email: row.pii.email || null,
                extras: incomingPiiExtras,
              },
              update: {
                name: row.pii.name || null,
                phone: row.pii.phone,
                email: row.pii.email || null,
                extras: mergedPiiExtras,
              },
            });

            await tx.groupedBeneficiaries.upsert({
              where: {
                beneficiaryGroupIdentifier: {
                  beneficiaryGroupId: group.uuid,
                  beneficiaryId: beneficiary.uuid,
                },
              },
              create: {
                beneficiaryGroupId: group.uuid,
                beneficiaryId: beneficiary.uuid,
              },
              update: {
                deletedAt: null,
              },
            });
          }

          processedCount += batch.length;
          const percent = 62 + Math.round((processedCount / totalRows) * 38);
          await job.progress({
            phase: 'importing',
            percent,
            total: totalRows,
            processed: processedCount,
          });

          this.logger.log(
            `Import ${importUuid}: batch ${batchIdx + 1}/${totalBatches} complete (${processedCount}/${totalRows})`,
          );
        }

        // 3. Update import status within the transaction
        await tx.beneficiaryImport.update({
          where: { uuid: importUuid },
          data: { status: 'IMPORTED' },
        });

        return group.uuid;
      },
      {
        timeout: 120000,
      },
    );

    return groupUuid;
  }

  private async failImport(uuid: string, job: Job, message: string) {
    try {
      await this.importsService.updateStatus(uuid, 'FAILED');
      await this.importsService.updateExtras(uuid, {
        failedAt: new Date().toISOString(),
        failureReason: message,
      });
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e));
      this.logger.error(`Failed to update import status: ${err.message}`);
    }

    await job.progress({
      phase: 'failed',
      percent: 0,
      total: 0,
      processed: 0,
      errors: [{ message }],
    });
  }

  private async generateWalletsForRows(
    mappedRows: MappedRow[],
    job: Job,
    totalRows: number
  ): Promise<Map<number, MultiChainWalletResult>> {
    const walletMap = new Map<number, MultiChainWalletResult>();

    // 1. Identify rows without wallet addresses
    const rowsMissingWallets = mappedRows
      .map((row, index) => ({ row, index }))
      .filter(({ row }) => !row.beneficiary.walletAddress);

    if (rowsMissingWallets.length === 0) {
      this.logger.log('All rows have wallet addresses, skipping generation');
      return walletMap;
    }

    // 2. Reuse wallets for beneficiaries that already exist (by uuid), regardless of group
    const uuidsToCheck = rowsMissingWallets
      .map(({ row }) => row.beneficiary.uuid)
      .filter(Boolean);

    const existingWalletByUuid = new Map<string, string>();
    if (uuidsToCheck.length > 0) {
      const existingBeneficiaries = await this.prisma.beneficiary.findMany({
        where: { uuid: { in: uuidsToCheck } },
        select: { uuid: true, walletAddress: true },
      });
      for (const b of existingBeneficiaries) {
        existingWalletByUuid.set(b.uuid, b.walletAddress);
      }
    }

    let walletsReused = 0;
    const rowsNeedingWallets = rowsMissingWallets.filter(({ row, index }) => {
      const existingWallet = row.beneficiary.uuid && existingWalletByUuid.get(row.beneficiary.uuid);
      if (existingWallet) {
        mappedRows[index].beneficiary.walletAddress = existingWallet;
        walletsReused++;
        return false;
      }
      return true;
    });

    if (walletsReused > 0) {
      this.logger.log(`Reused ${walletsReused} existing wallet(s) for previously imported beneficiaries`);
    }

    if (rowsNeedingWallets.length === 0) {
      this.logger.log('No new wallets to generate after reuse check');
      return walletMap;
    }

    this.logger.log(`Generating ${rowsNeedingWallets.length} wallets in bulk`);
    await job.progress({
      phase: 'generating_wallets',
      percent: 60,
      total: totalRows,
      processed: 0,
      walletsGenerated: 0,
    });

    // 3. Create batches for progress tracking
    const batches = createBatches(rowsNeedingWallets, WALLET_GENERATION_BATCH_SIZE);
    let walletsGenerated = 0;

    // 4. Process batches sequentially
    for (let batchIdx = 0; batchIdx < batches.length; batchIdx++) {
      const batch = batches[batchIdx];

      try {
        // Generate multi-chain wallets (same mnemonic across all active chains)
        const wallets = await this.walletService.createBulkForAllChains(batch.length);

        // Assign default-chain address to beneficiary and record full multi-chain result
        batch.forEach(({ index }, i) => {
          mappedRows[index].beneficiary.walletAddress = wallets[i].defaultAddress;
          walletMap.set(index, wallets[i]);
        });

        walletsGenerated += batch.length;

        // Update progress
        const percent = 60 + Math.round((walletsGenerated / rowsNeedingWallets.length) * 2);
        await job.progress({
          phase: 'generating_wallets',
          percent,
          total: totalRows,
          processed: walletsGenerated,
          walletsGenerated,
          walletBatchesCompleted: batchIdx + 1,
          walletBatchesTotal: batches.length,
        });

        this.logger.log(
          `Generated wallet batch ${batchIdx + 1}/${batches.length} (${walletsGenerated}/${rowsNeedingWallets.length})`
        );
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        this.logger.error(`Wallet generation failed for batch ${batchIdx + 1}: ${errorMessage}`);
        throw new Error(`Failed to generate wallets: ${errorMessage}`);
      }
    }

    this.logger.log(`Wallet generation complete: ${walletsGenerated} wallets created, ${walletsReused} reused`);
    return walletMap;
  }
}

function createBatches<T>(items: T[], batchSize: number): T[][] {
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    batches.push(items.slice(i, i + batchSize));
  }
  return batches;
}
