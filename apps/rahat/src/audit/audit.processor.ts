// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { BQUEUE } from '@rahataid/sdk';
import { PrismaService } from '@rumsan/prisma';
import { Job } from 'bull';
import {
  actorDisplayName,
  defaultSummary,
  isProjectActionRoute,
  parsePayload,
  renderSummary,
} from './audit.context';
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
    const summary = this.summary(r, source, project?.name);

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { summaryTemplate, attemptTemplate, params, query, body, file, occurredAt, ...rest } = r;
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

  /** A failed or refused call to a regular route must never read as if it happened. */
  private summary(r: AuditRecord, source: any, projectName?: string): string {
    const vars = {
      user_name: actorDisplayName(r),
      payload: parsePayload(source?.payload),
      body: source,
      params: r.params,
      query: r.query,
      resultRef: r.resultRef,
      entityId: r.entityId,
      projectName,
    };
    const fallback = () =>
      defaultSummary({ actionLabel: r.actionLabel, entityType: r.entityType, entityId: r.entityId, projectName });
    const failed = r.outcome !== 'SUCCESS' && !isProjectActionRoute(r.path);
    const denied = r.outcome === 'DENIED';
    // The client left or the service timed out: the work may still have finished.
    const unknown = r.statusCode === 499 || r.errorCode === 'TimeoutError';
    if (failed && unknown) {
      return r.attemptTemplate
        ? renderSummary(`{user_name} tried to ${r.attemptTemplate}, but no result was received`, vars)
        : `No result received: ${fallback()}`;
    }
    if (failed && r.attemptTemplate) {
      const verb = denied ? 'was not allowed to' : 'could not';
      return renderSummary(`{user_name} ${verb} ${r.attemptTemplate}`, vars);
    }
    if (failed) return `${denied ? 'Denied' : 'Failed'}: ${fallback()}`;
    return r.summaryTemplate ? renderSummary(r.summaryTemplate, vars) : fallback();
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
