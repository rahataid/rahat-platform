// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { BQUEUE } from '@rahataid/sdk';
import { PrismaService } from '@rumsan/prisma';
import { Job } from 'bull';
import { defaultSummary, parsePayload, renderSummary } from './audit.context';
import { AuditRecord } from './audit.types';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROJECT_CACHE_TTL_MS = 5 * 60 * 1000;
const PROJECT_CACHE_MAX = 500;

type ProjectRef = { name: string; type: string } | null;

/**
 * Writes audit records to tbl_audit_logs. Runs off the request path, so it also does the
 * work that needs the DB: the project name and type, and the summary sentence.
 */
@Processor(BQUEUE.AUDIT)
export class AuditProcessor {
  private readonly logger = new Logger(AuditProcessor.name);
  private readonly projects = new Map<string, { value: ProjectRef; at: number }>();

  constructor(private readonly prisma: PrismaService) { }

  @Process({ concurrency: 5 })
  async write(job: Job<AuditRecord>) {
    const r = job.data;
    const project = await this.project(r.projectId);
    const source = r.body?._truncated ? r.body.outline : r.body;
    const summary = r.summaryTemplate
      ? renderSummary(r.summaryTemplate, {
        payload: parsePayload(source?.payload),
        body: source,
        params: r.params,
        query: r.query,
        resultRef: r.resultRef,
        entityId: r.entityId,
        projectName: project?.name,
      })
      : defaultSummary({
        actionLabel: r.actionLabel,
        entityType: r.entityType,
        entityId: r.entityId,
        projectName: project?.name,
      });

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { summaryTemplate, params, query, body, file, occurredAt, ...rest } = r;
    await this.prisma.auditLog.create({
      data: {
        ...rest,
        summary,
        projectName: project?.name ?? null,
        projectType: project?.type ?? null,
        // Optional JSON columns take `undefined` for "no value" (Prisma rejects plain null)
        params: params ?? undefined,
        query: query ?? undefined,
        body: body ?? undefined,
        file: file ?? undefined,
        occurredAt: new Date(occurredAt),
      },
    });
  }

  /** Project name and type, cached briefly. Invalid or unknown ids resolve to null. */
  private async project(projectId: string | null): Promise<ProjectRef> {
    if (!projectId || !UUID_RE.test(projectId)) return null;
    const hit = this.projects.get(projectId);
    if (hit && Date.now() - hit.at < PROJECT_CACHE_TTL_MS) return hit.value;
    let value: ProjectRef = null;
    try {
      value = await this.prisma.project.findUnique({
        where: { uuid: projectId },
        select: { name: true, type: true },
      });
    } catch (e: any) {
      this.logger.warn(`Project lookup failed for ${projectId}: ${e?.message}`);
    }
    if (this.projects.size >= PROJECT_CACHE_MAX) this.projects.clear();
    this.projects.set(projectId, { value, at: Date.now() });
    return value;
  }
}
