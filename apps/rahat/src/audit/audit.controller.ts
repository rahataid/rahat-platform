// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ACTIONS, APP } from '@rahataid/sdk';
import { CheckAbilities, JwtGuard } from '@rumsan/user';
import { ABILITY_SUBJECTS } from '../app/app.constants';
import { DbAbilitiesGuard } from '../decorators/db-abilities.guard';
import { AuditService } from './audit.service';
import { ListAuditLogsDto } from './dto/list-audit-logs.dto';

@Controller('audit-logs')
@ApiTags('Audit Logs')
@ApiBearerAuth(APP.JWT_BEARER)
// DbAbilitiesGuard reads @CheckAbilities from the handler only, so it must sit on each route.
@UseGuards(JwtGuard, DbAbilitiesGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) { }

  @Get()
  @CheckAbilities({ actions: ACTIONS.READ, subject: ABILITY_SUBJECTS.AUDIT_LOG })
  @ApiOperation({
    summary: 'Search the audit trail',
    description:
      'Newest first. By default shows writes plus failed and denied calls; pass includeReads=true for everything.',
  })
  list(@Query() dto: ListAuditLogsDto) {
    return this.auditService.list(dto);
  }

  @Get(':uuid')
  @CheckAbilities({ actions: ACTIONS.READ, subject: ABILITY_SUBJECTS.AUDIT_LOG })
  @ApiOperation({ summary: 'One audit entry, including the masked request body' })
  @ApiParam({ name: 'uuid', required: true })
  findOne(@Param('uuid', new ParseUUIDPipe()) uuid: string) {
    return this.auditService.findOne(uuid);
  }
}
