// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import { InjectQueue } from '@nestjs/bull';
import { Injectable, Logger } from '@nestjs/common';
import { BQUEUE } from '@rahataid/sdk';
import { Queue } from 'bull';
import { randomUUID } from 'crypto';
import { AuditConfig, loadAuditConfig } from './audit.config';
import {
  captureBody,
  extractError,
  isProjectActionRoute,
  maskPayload,
  outcomeFromStatus,
  parsePayload,
  pickEntityId,
  projectActionInfo,
  resolveActor,
  resolveIp,
  routeActionInfo,
} from './audit.context';
import { AuditActionMeta } from './audit.decorators';
import { AuditActor, AuditRecord } from './audit.types';

/** Per-request state, attached to the request as `req.__audit`. */
export interface AuditDraft {
  requestId: string;
  startedAt: number;
  handler: { controller?: string; handler?: string; meta?: AuditActionMeta } | null;
  body: { body: any; truncated: boolean } | null;
  resultRef: string | null;
  /** Set on login routes, where `req.user` is empty. */
  actor: AuditActor | null;
  error: { errorCode: string | null; errorMessage: string | null } | null;
}

export const AUDIT_DRAFT = '__audit';
export const AUDIT_SKIP = '__auditSkip';

const ENQUEUE_TIMEOUT_MS = 5000;

/**
 * Shared by AuditInterceptor and AuditExceptionFilter. One request gets one draft and
 * one `close` listener, so a call is recorded exactly once, after the final status is known.
 * Nothing here may throw into the request: every failure is logged and dropped.
 */
@Injectable()
export class AuditRecorder {
  private readonly logger = new Logger('Audit');
  readonly config: AuditConfig = loadAuditConfig();

  constructor(@InjectQueue(BQUEUE.AUDIT) private readonly queue: Queue) { }

  /** True when this request must not be recorded. */
  shouldSkip(req: any): boolean {
    if (!this.config.enabled || !req || req[AUDIT_SKIP]) return true;
    if (req.method === 'OPTIONS') return true;
    const path: string | undefined = req.route?.path;
    if (!path) return true; // no matched route: 404s from scanners
    return this.config.excludePaths.some((p) => path.startsWith(p));
  }

  /** Start (or return) the draft for this request and arrange for it to be recorded once the response closes. */
  begin(req: any, res: any, handler: AuditDraft['handler']): AuditDraft {
    const existing: AuditDraft | undefined = req[AUDIT_DRAFT];
    if (existing) {
      if (handler && !existing.handler) existing.handler = handler;
      return existing;
    }
    const incoming = req.headers?.['x-request-id'];
    const draft: AuditDraft = {
      requestId: (typeof incoming === 'string' && incoming.slice(0, 128)) || randomUUID(),
      startedAt: Date.now(),
      handler,
      body: null,
      resultRef: null,
      actor: null,
      error: null,
    };
    req[AUDIT_DRAFT] = draft;
    // Snapshot JSON bodies now, before the handler can change them. Multipart bodies are
    // only parsed later by the route's FileInterceptor, so those are captured at close.
    if (!this.isMultipart(req)) draft.body = this.snapshotBody(req);
    try {
      if (!res.headersSent) res.setHeader('X-Request-Id', draft.requestId);
    } catch {
      /* ignore */
    }
    res.once('close', () => this.finish(req, res));
    return draft;
  }

  setError(req: any, exception: any) {
    const draft: AuditDraft | undefined = req?.[AUDIT_DRAFT];
    if (draft && !draft.error) draft.error = this.safe(() => extractError(exception), null);
  }

  private isMultipart(req: any) {
    return String(req.headers?.['content-type'] || '').startsWith('multipart/');
  }

  private snapshotBody(req: any) {
    let body = req.body;
    // The upload route sends `payload` as a JSON string: parse it so its secrets get masked too.
    if (body && typeof body.payload === 'string' && isProjectActionRoute(req.route?.path)) {
      body = { ...body, payload: parsePayload(body.payload) ?? body.payload };
    }
    const len = this.isMultipart(req) ? undefined : parseInt(req.headers?.['content-length'] || '', 10) || undefined;
    return captureBody(body, this.config.maxBodyBytes, len);
  }

  private finish(req: any, res: any) {
    try {
      const record = this.build(req, res);
      if (record) this.enqueue(record);
    } catch (e: any) {
      this.logger.error(`Audit record could not be built: ${e?.message}`);
    }
  }

  /** Turns the request, response and draft into the stored record. Null means "do not store". */
  build(req: any, res: any): AuditRecord | null {
    const draft: AuditDraft = req[AUDIT_DRAFT];
    if (!draft) return null;
    if (!draft.body) draft.body = this.snapshotBody(req);

    const path: string = req.route?.path ?? req.path;
    const params = req.params && Object.keys(req.params).length ? { ...req.params } : null;
    const statusCode = res.writableFinished ? res.statusCode : 499; // 499: client went away
    const outcome = outcomeFromStatus(statusCode);

    const info = isProjectActionRoute(path)
      ? projectActionInfo(req.body, req.params)
      : routeActionInfo({
        method: req.method,
        controller: draft.handler?.controller,
        handler: draft.handler?.handler,
        routePath: path,
        params: req.params,
        body: req.body,
        meta: draft.handler?.meta,
      });

    if (info.kind === 'READ' && outcome === 'SUCCESS' && !this.config.logReads) return null;

    const isWriteSuccess = info.kind === 'WRITE' && outcome === 'SUCCESS';
    const resultRef = isWriteSuccess ? draft.resultRef : null;
    const payload = parsePayload(req.body?.payload);
    const entityId = pickEntityId(info.entityIdFrom, {
      payload,
      body: req.body,
      params: req.params,
      query: req.query,
      response: resultRef ? { uuid: resultRef, id: resultRef } : {},
    });
    const file = req.file
      ? { originalname: req.file.originalname, mimetype: req.file.mimetype, size: req.file.size }
      : null;
    // Routine reads keep only their query and params; their body is kept when they fail.
    const keepBody = !(info.kind === 'READ' && outcome === 'SUCCESS');
    const query = req.query && Object.keys(req.query).length ? maskPayload(req.query) : null;

    return {
      requestId: draft.requestId,
      ...(draft.actor ?? resolveActor(req.user, req.headers)),
      method: req.method,
      path,
      url: String(req.originalUrl ?? req.url ?? '').slice(0, 2048),
      kind: info.kind,
      action: info.action,
      actionKey: info.actionKey,
      actionLabel: info.actionLabel,
      module: info.module,
      summaryTemplate: info.summaryTemplate,
      attemptTemplate: info.attemptTemplate,
      entityType: info.entityType,
      entityId,
      resultRef,
      projectId: info.projectId,
      params,
      query,
      body: keepBody ? draft.body.body : null,
      bodyTruncated: keepBody ? draft.body.truncated : false,
      file,
      outcome,
      statusCode,
      errorCode: outcome === 'SUCCESS' ? null : draft.error?.errorCode ?? null,
      errorMessage: outcome === 'SUCCESS' ? null : draft.error?.errorMessage ?? null,
      ip: resolveIp(req.headers, req.ip),
      userAgent: String(req.headers?.['user-agent'] ?? '').slice(0, 512) || null,
      durationMs: Date.now() - draft.startedAt,
      occurredAt: new Date(draft.startedAt).toISOString(),
    };
  }

  /** Fire-and-forget: never awaited by the request. If Redis is down the record goes to the error log. */
  enqueue(record: AuditRecord) {
    const fallback = (reason: string) =>
      this.logger.error(`AUDIT_FALLBACK ${reason} ${JSON.stringify(record)}`);
    try {
      let timer: NodeJS.Timeout;
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('enqueue timed out')), ENQUEUE_TIMEOUT_MS);
        timer.unref?.();
      });
      Promise.race([
        this.queue.add(record, {
          attempts: 3,
          backoff: { type: 'exponential', delay: 2000 },
          removeOnComplete: true,
          removeOnFail: 1000,
        }),
        timeout,
      ])
        .catch((e: any) => fallback(e?.message ?? 'enqueue failed'))
        .finally(() => clearTimeout(timer));
    } catch (e: any) {
      fallback(e?.message ?? 'enqueue failed');
    }
  }

  private safe<T>(fn: () => T, fallback: T): T {
    try {
      return fn();
    } catch {
      return fallback;
    }
  }
}
