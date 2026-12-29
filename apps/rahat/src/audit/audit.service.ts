// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService, paginator, PaginatorTypes } from '@rumsan/prisma';
import { ListAuditLogsDto } from './dto/list-audit-logs.dto';

const paginate: PaginatorTypes.PaginateFunction = paginator({ perPage: 50 });

/** Fields of the list view: what a person needs to read the trail. The detail view returns everything. */
const LIST_SELECT = {
  uuid: true,
  occurredAt: true,
  requestId: true,
  actorType: true,
  actorId: true,
  actorName: true,
  actorRoles: true,
  impersonatedBy: true,
  kind: true,
  action: true,
  actionLabel: true,
  module: true,
  summary: true,
  entityType: true,
  entityId: true,
  resultRef: true,
  projectId: true,
  projectName: true,
  projectType: true,
  method: true,
  path: true,
  outcome: true,
  statusCode: true,
  errorMessage: true,
  durationMs: true,
} satisfies Prisma.AuditLogSelect;

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) { }

  buildWhere(dto: ListAuditLogsDto): Prisma.AuditLogWhereInput {
    const and: Prisma.AuditLogWhereInput[] = [];
    if (dto.kind) and.push({ kind: dto.kind });
    else if (!dto.includeReads) {
      // Default view: every write, plus reads that failed or were denied.
      and.push({ OR: [{ kind: 'WRITE' }, { outcome: { in: ['FAILED', 'DENIED'] } }] });
    }
    if (dto.outcome) and.push({ outcome: dto.outcome });
    if (dto.actorType) and.push({ actorType: dto.actorType });
    if (dto.actorId) and.push({ actorId: dto.actorId });
    if (dto.action) and.push({ action: dto.action });
    if (dto.module) and.push({ module: { startsWith: dto.module } });
    if (dto.entityType) and.push({ entityType: dto.entityType });
    if (dto.entityId) and.push({ entityId: dto.entityId });
    if (dto.projectId) and.push({ projectId: dto.projectId });
    if (dto.requestId) and.push({ requestId: dto.requestId });
    if (dto.from || dto.to) {
      and.push({ occurredAt: { ...(dto.from && { gte: dto.from }), ...(dto.to && { lte: dto.to }) } });
    }
    if (dto.q) {
      const contains = { contains: dto.q, mode: 'insensitive' as const };
      and.push({ OR: [{ actionLabel: contains }, { summary: contains }, { actorName: contains }] });
    }
    return and.length ? { AND: and } : {};
  }

  list(dto: ListAuditLogsDto) {
    return paginate(
      this.prisma.auditLog,
      { where: this.buildWhere(dto), select: LIST_SELECT, orderBy: { occurredAt: 'desc' } },
      { page: dto.page, perPage: Math.min(dto.perPage ?? 50, 200) }
    );
  }

  async findOne(uuid: string) {
    const row = await this.prisma.auditLog.findUnique({ where: { uuid } });
    if (!row) throw new NotFoundException(`Audit log ${uuid} not found`);
    return row;
  }
}
