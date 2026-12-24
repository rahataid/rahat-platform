// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import { BullModule } from '@nestjs/bull';
import { Module } from '@nestjs/common';
import { BQUEUE } from '@rahataid/sdk';
import { PrismaModule } from '@rumsan/prisma';
import { AuditController } from './audit.controller';
import { AuditExceptionFilter } from './audit.exception-filter';
import { AuditInterceptor } from './audit.interceptor';
import { AuditProcessor } from './audit.processor';
import { AuditRecorder } from './audit.recorder';
import { AuditRetentionService } from './audit.retention';
import { AuditService } from './audit.service';

/**
 * Audit trail of HTTP calls to the gateway. AuditInterceptor and AuditExceptionFilter are
 * registered in main.ts (HTTP only), not as APP_INTERCEPTOR / APP_FILTER. See docs/agent/audit-log.md.
 */
@Module({
  imports: [PrismaModule, BullModule.registerQueue({ name: BQUEUE.AUDIT })],
  controllers: [AuditController],
  providers: [
    AuditRecorder,
    AuditInterceptor,
    AuditExceptionFilter,
    AuditProcessor,
    AuditService,
    AuditRetentionService,
  ],
  exports: [AuditInterceptor, AuditExceptionFilter],
})
export class AuditModule { }
