// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
//
// Pure helpers used by the audit interceptor and exception filter. No Nest, no I/O.
import { resolveProjectAction, sentenceCase, titleCase } from './audit.catalog';
import { AuditActionMeta } from './audit.decorators';
import { routeWording } from './audit.route.wording';
import {
  AuditActor,
  AuditActorTypeValue,
  AuditKindValue,
  AuditOutcomeValue,
  CatalogEntry,
} from './audit.types';

export const MASK = '***';

// ---------------------------------------------------------------------------
// Actor
// ---------------------------------------------------------------------------

const roleNames = (roles: any): string[] =>
  Array.isArray(roles)
    ? roles.map((r) => (typeof r === 'string' ? r : r?.name)).filter(Boolean)
    : [];

/** Who made the call. First match wins: user, service, signed app, anonymous. */
export function resolveActor(user: any, headers: Record<string, any> = {}): AuditActor {
  const empty = { actorRoles: [], sessionId: null, impersonatedBy: null };
  if (user?.uuid) {
    return {
      actorType: 'USER',
      actorId: String(user.uuid),
      actorName: user.name ?? user.email ?? user.phone ?? null,
      actorRoles: roleNames(user.roles),
      sessionId: user.sessionId ?? null,
      impersonatedBy: user.impersonatedBy ?? null,
    };
  }
  if (user?.role === 'INTERNAL_SERVICE' || user?.isServiceRequest) {
    return {
      ...empty,
      actorType: 'SERVICE',
      actorId: user.clientId ?? user.serviceClientId ?? null,
      actorName: user.serviceName ?? null,
      actorRoles: ['INTERNAL_SERVICE'],
    };
  }
  const appAddress = headers['auth-address'];
  if (appAddress) {
    return { ...empty, actorType: 'APP', actorId: String(appAddress), actorName: null };
  }
  return { ...empty, actorType: 'ANONYMOUS', actorId: null, actorName: null };
}

/** How a summary names the actor. */
export function actorDisplayName(r: { actorName: string | null; actorType: AuditActorTypeValue }): string {
  if (r.actorName) return r.actorName;
  if (r.actorType === 'APP') return 'An external app';
  return r.actorType === 'SERVICE' ? 'A service' : 'A user';
}

const LOGIN_ROUTE = /^(\/v1)?\/auth\/(login|login\/password|wallet)$/;

/**
 * Who a successful login was for: a login request carries no user, so this reads the token
 * the handler returned. Not verified: the server issued it in this same request.
 */
export function actorFromLogin(method: string, routePath: string | undefined, result: any): AuditActor | null {
  if (method !== 'POST' || !LOGIN_ROUTE.test(routePath ?? '')) return null;
  try {
    const user = JSON.parse(Buffer.from(result.accessToken.split('.')[1], 'base64url').toString());
    return user?.uuid ? resolveActor(user) : null;
  } catch {
    return null;
  }
}

export function resolveIp(headers: Record<string, any> = {}, ip?: string): string | null {
  const fwd = headers['x-forwarded-for'];
  const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim();
  return first || ip || null;
}

// ---------------------------------------------------------------------------
// Masking and size
// ---------------------------------------------------------------------------

// Keys are compared lower-cased with `_` and `-` removed. Exact names, suffixes and
// prefixes are listed separately so that domain fields such as `tokenAddress`,
// `tokens` or `shipping` are kept while `otp`, `adminPrivateKey` or `otpCode` are masked.
const SECRET_EXACT = new Set([
  'password', 'passwd', 'pass', 'otp', 'pin', 'pincode', 'secret', 'token', 'jwt', 'bearer',
  'mnemonic', 'seed', 'seedphrase', 'signature', 'apikey', 'authorization', 'cookie',
  'accesstoken', 'refreshtoken', 'idtoken', 'privatekey', 'secretkey', 'clientsecret',
]);
const SECRET_SUFFIX = [
  'password', 'privatekey', 'secretkey', 'secret', 'mnemonic', 'seedphrase', 'apikey',
  'accesstoken', 'refreshtoken', 'authtoken', 'signature', 'otp',
];
const SECRET_PREFIX = ['otp', 'password', 'privatekey', 'mnemonic'];

export function isSecretKey(key: string): boolean {
  const k = key.toLowerCase().replace(/[_\-\s]/g, '');
  return (
    SECRET_EXACT.has(k) ||
    SECRET_SUFFIX.some((s) => k.endsWith(s)) ||
    SECRET_PREFIX.some((p) => k.startsWith(p))
  );
}

/** Deep copy with every secret-looking key replaced by `***`. Safe on cycles and odd values. */
export function maskPayload(value: any, depth = 0, seen = new WeakSet()): any {
  if (value === null || value === undefined) return value;
  if (typeof value === 'bigint') return value.toString();
  if (typeof value !== 'object') return value;
  if (value instanceof Date) return value.toISOString();
  if (Buffer.isBuffer(value)) return `[Buffer ${value.length} bytes]`;
  if (seen.has(value)) return '[Circular]';
  if (depth > 20) return '[Too deep]';
  seen.add(value);
  if (Array.isArray(value)) return value.map((v) => maskPayload(v, depth + 1, seen));
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = isSecretKey(k) ? MASK : maskPayload(v, depth + 1, seen);
  }
  return out;
}

/**
 * Cheap outline of a large value: keys kept to `maxDepth`, arrays replaced by their length,
 * long strings shortened. Secrets are masked. Used for bodies above AUDIT_MAX_BODY_BYTES.
 */
export function summarize(value: any, maxDepth = 2, depth = 0): any {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return value.length > 200 ? `${value.slice(0, 200)}…` : value;
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return `[Array(${value.length})]`;
  if (depth >= maxDepth) return `[Object(${Object.keys(value).length} keys)]`;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = isSecretKey(k) ? MASK : summarize(v, maxDepth, depth + 1);
  }
  return out;
}

const byteSize = (value: any): number => {
  try {
    return Buffer.byteLength(JSON.stringify(value) ?? '');
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
};

/**
 * Masked copy of a request body, capped at `maxBytes`.
 * `knownBytes` (the Content-Length) lets a huge body be outlined without copying it first.
 */
export function captureBody(
  body: any,
  maxBytes: number,
  knownBytes?: number
): { body: any; truncated: boolean } {
  if (body === undefined || body === null) return { body: null, truncated: false };
  if (typeof body === 'object' && !Array.isArray(body) && Object.keys(body).length === 0) {
    return { body: null, truncated: false };
  }
  if (knownBytes && knownBytes > maxBytes) {
    return { body: { _truncated: true, originalBytes: knownBytes, outline: summarize(body) }, truncated: true };
  }
  const masked = maskPayload(body);
  const size = byteSize(masked);
  if (size <= maxBytes) return { body: masked, truncated: false };
  return { body: { _truncated: true, originalBytes: size, outline: summarize(masked) }, truncated: true };
}

// ---------------------------------------------------------------------------
// Action, entity, project
// ---------------------------------------------------------------------------

const PROJECT_ACTION_ROUTE = /\/projects(\/:uuid)?\/(actions|upload)$/;

export const isProjectActionRoute = (routePath: string | undefined) =>
  !!routePath && PROJECT_ACTION_ROUTE.test(routePath);

/** Dotted path lookup: `get({payload: {uuid: 1}}, 'payload.uuid') === 1`. */
export function getPath(source: any, path: string): any {
  return path.split('.').reduce((acc, key) => (acc == null ? undefined : acc[key]), source);
}

const asId = (v: any): string | null =>
  v === undefined || v === null || v === '' || typeof v === 'object' ? null : String(v);

/** Payload of a project action; the upload route sends it as a JSON string. */
export function parsePayload(payload: any): any {
  if (typeof payload !== 'string') return payload ?? null;
  try {
    return JSON.parse(payload);
  } catch {
    return null;
  }
}

export interface ActionInfo {
  kind: AuditKindValue;
  action: string;
  actionKey: string | null;
  actionLabel: string;
  module: string | null;
  summaryTemplate: string | null;
  attemptTemplate: string | null;
  entityType: string | null;
  entityIdFrom: string[];
  projectId: string | null;
}

/** For `/projects/:uuid/actions`, `/projects/actions` and `/projects/:uuid/upload`. */
export function projectActionInfo(body: any, params: Record<string, any> = {}): ActionInfo {
  const action = typeof body?.action === 'string' && body.action ? body.action : 'unknown';
  const entry: CatalogEntry = resolveProjectAction(action);
  const payload = parsePayload(body?.payload);
  return {
    kind: entry.kind,
    action,
    actionKey: entry.keyPath,
    actionLabel: entry.label,
    module: entry.module,
    summaryTemplate: entry.summary ?? null,
    attemptTemplate: null,
    entityType: entry.entityType,
    entityIdFrom: entry.entityIdFrom,
    projectId: asId(params?.uuid) ?? asId(payload?.appId),
  };
}

/** For every other route: `@AuditAction` metadata, else the route wording table, else `<Controller>.<handler>`. */
export function routeActionInfo(opts: {
  method: string;
  controller?: string;
  handler?: string;
  routePath?: string;
  params?: Record<string, any>;
  body?: any;
  meta?: AuditActionMeta;
}): ActionInfo {
  const { method, controller, handler, routePath, params = {}, body, meta } = opts;
  const controllerName = controller?.replace(/Controller$/, '');
  const action =
    meta?.action ??
    (controller && handler ? `${controller}.${handler}` : `${method} ${routePath ?? ''}`.trim());
  const isRead = ['GET', 'HEAD'].includes(method.toUpperCase());
  const segments = (routePath || '').split('/').filter((s) => s && !s.startsWith(':'));
  // `/v1/beneficiaries/:uuid` → `beneficiaries` (skip the version prefix)
  const base = segments.find((s) => !/^v\d+$/.test(s)) ?? null;
  const wording = meta ? undefined : routeWording(method, routePath);
  const bodyProjectId = wording?.inProject ? asId(body?.projectId) : null;
  const sentences = bodyProjectId ? wording?.inProject : wording;
  return {
    kind: meta?.kind ?? (isRead ? 'READ' : 'WRITE'),
    action,
    actionKey: null,
    actionLabel: meta?.label ?? wording?.label ?? (handler ? sentenceCase(handler) : action),
    module: meta?.module ?? (controllerName ? titleCase(controllerName) : base ? titleCase(base) : null),
    summaryTemplate: sentences?.summary ?? null,
    attemptTemplate: sentences?.attempt ?? null,
    entityType: meta?.entityType ?? base,
    entityIdFrom: ['params.uuid', 'params.id', 'params.walletAddress', 'params.address'],
    projectId: /\/projects\/:uuid/.test(routePath || '') ? asId(params.uuid) : bodyProjectId,
  };
}

/** First non-empty id from `paths`, looked up in `{ payload, body, params, query, response }`. */
export function pickEntityId(paths: string[], sources: Record<string, any>): string | null {
  for (const p of paths) {
    const v = asId(getPath(sources, p));
    if (v) return v;
  }
  return null;
}

/** Id of what a write created or changed, from the raw handler result. */
export function pickResultRef(result: any): string | null {
  if (!result || typeof result !== 'object') return null;
  const r = result.data && typeof result.data === 'object' && !Array.isArray(result.data) ? result.data : result;
  return asId(r.uuid) ?? asId(r.id) ?? asId(r.txHash) ?? null;
}

// ---------------------------------------------------------------------------
// Outcome, error, summary
// ---------------------------------------------------------------------------

export function outcomeFromStatus(status: number): AuditOutcomeValue {
  if (status === 401 || status === 403) return 'DENIED';
  if (status >= 400) return 'FAILED';
  return 'SUCCESS';
}

const cap = (s: string | null | undefined, n: number) =>
  s == null ? null : s.length > n ? `${s.slice(0, n)}…` : s;

const textOf = (m: any): string | null =>
  m == null ? null : Array.isArray(m) ? m.join('; ') : typeof m === 'string' ? m : JSON.stringify(m);

/** Code and message from any exception shape the gateway sees (HTTP, RPC, microservice object, timeout). */
export function extractError(exception: any): { errorCode: string | null; errorMessage: string | null } {
  if (exception == null) return { errorCode: null, errorMessage: null };
  if (typeof exception === 'string') return { errorCode: null, errorMessage: cap(exception, 1024) };
  let detail: any = exception;
  if (typeof exception.getResponse === 'function') detail = exception.getResponse();
  else if (typeof exception.getError === 'function') detail = exception.getError();
  const obj = detail && typeof detail === 'object' ? detail : {};
  const code = obj.code ?? obj.name ?? exception.code ?? exception.name ?? null;
  const message =
    textOf(obj.message) ?? textOf(typeof detail === 'string' ? detail : null) ?? textOf(exception.message);
  return { errorCode: code == null ? null : String(code), errorMessage: cap(message, 1024) };
}

/** Fills `{a.b}` placeholders from `vars`; `{a|b}` takes the first value present; missing values become `—`. */
export function renderSummary(template: string, vars: Record<string, any>): string {
  const out = template.replace(/\{([\w.|]+)\}/g, (_, paths: string) => {
    for (const path of paths.split('|')) {
      const v = getPath(vars, path);
      if (v !== undefined && v !== null && v !== '' && typeof v !== 'object') return String(v);
    }
    return '—';
  });
  return cap(out, 500) as string;
}

/** Sentence used when an action has no summary template. */
export function defaultSummary(r: {
  actionLabel: string;
  entityType?: string | null;
  entityId?: string | null;
  projectName?: string | null;
}): string {
  let s = r.actionLabel;
  if (r.entityId) s += ` · ${r.entityType ?? 'record'} ${r.entityId}`;
  if (r.projectName) s += ` · in ${r.projectName}`;
  return cap(s, 500) as string;
}
