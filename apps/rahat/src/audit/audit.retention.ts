// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '@rumsan/prisma';
import { loadAuditConfig } from './audit.config';

const BATCH = 5000;
const MAX_BATCHES_PER_RUN = 200; // at most 1M rows a night; the rest goes the next night

/**
 * Deletes READ audit entries older than AUDIT_READ_RETENTION_DAYS (default 90; 0 disables).
 * WRITE entries are never deleted: the table's trigger rejects it.
 */
@Injectable()
export class AuditRetentionService {
  private readonly logger = new Logger(AuditRetentionService.name);
  private readonly days = loadAuditConfig().readRetentionDays;

  constructor(private readonly prisma: PrismaService) { }

  @Cron('0 30 2 * * *', { name: 'audit-read-retention' })
  async purgeOldReads(): Promise<number> {
    if (this.days <= 0) return 0;
    const cutoff = new Date(Date.now() - this.days * 24 * 60 * 60 * 1000);
    let total = 0;
    try {
      for (let i = 0; i < MAX_BATCHES_PER_RUN; i++) {
        const deleted = await this.prisma.$executeRaw`
          DELETE FROM "tbl_audit_logs"
          WHERE "id" IN (
            SELECT "id" FROM "tbl_audit_logs"
            WHERE "kind" = 'READ' AND "occurredAt" < ${cutoff}
            LIMIT ${BATCH}
          )`;
        total += deleted;
        if (deleted < BATCH) break;
      }
      if (total) this.logger.log(`Removed ${total} READ audit entries older than ${this.days} days`);
    } catch (e: any) {
      this.logger.error(`Audit retention failed: ${e?.message}`);
    }
    return total;
  }
}
