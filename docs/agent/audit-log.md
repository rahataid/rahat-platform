# Audit log: what is recorded and how to work with it

The rahat app records every HTTP call it serves in `tbl_audit_logs`: who called which API or project action, on which record and project, from where, and with what result. Admins read it through `GET /v1/audit-logs`. The code is in `apps/rahat/src/audit/`. The design background and its decisions are in [../audit-trail-ideas.md](../audit-trail-ideas.md).

## Flow

```
HTTP request
  ├─ guard rejects ──► AuditExceptionFilter ── starts the entry (DENIED)
  └─ guard passes  ──► AuditInterceptor ─────── starts the entry, notes the result id
                         └─ handler / pipes / microservice observable
                              └─ error ──► AuditExceptionFilter adds the error
response 'close' ──► AuditRecorder.build() ──► Bull queue RAHAT.AUDIT  (never awaited by the request)
                                                  └─► AuditProcessor: project name/type, summary ──► tbl_audit_logs
GET /v1/audit-logs ◄── AuditController / AuditService
```

- **One entry per call.** The interceptor and the filter share one draft on the request (`req.__audit`). The entry is built once, when the response closes, so `statusCode` is the final one (201 for POST, `@HttpCode`, and so on).
- **HTTP only.** Both classes are registered in `main.ts` with `app.useGlobalFilters` / `useGlobalInterceptors`, not with `APP_FILTER` / `APP_INTERCEPTOR`. Redis `@MessagePattern` handlers are not recorded.
- **Never breaks a call.** Every audit step is wrapped. If Redis is down or the enqueue takes longer than 5 s, the full record goes to the Winston error log tagged `AUDIT_FALLBACK`.
- **Not recorded:** `OPTIONS`, unmatched routes (404s), `/v1/health`, Swagger, `AUDIT_EXCLUDE_PATHS`, and handlers or controllers marked `@SkipAudit()`. A guard rejection on a `@SkipAudit` route is still recorded, because the filter cannot see handler metadata.

## What one entry holds

| Group | Fields |
|---|---|
| Who | `actorType` (`USER`, `SERVICE`, `APP`, `ANONYMOUS`), `actorId` (user uuid / service client id / app address), `actorName`, `actorRoles`, `sessionId`, `impersonatedBy` |
| What | `kind` (`READ` / `WRITE`), `action` (raw), `actionKey` (MS_ACTIONS path), `actionLabel`, `module`, `summary` |
| On what | `entityType`, `entityId`, `resultRef` (id returned by a successful write), `projectId`, `projectName`, `projectType` |
| Request | `method`, `path` (route template), `url`, `params`, `query`, `body` (masked, capped), `bodyTruncated`, `file` (name/type/size only) |
| Result | `outcome` (`SUCCESS`, `FAILED`, `DENIED` = 401/403), `statusCode`, `errorCode`, `errorMessage` |
| Context | `requestId` (also sent back as the `X-Request-Id` header; an incoming one is kept), `ip`, `userAgent`, `durationMs`, `occurredAt` |

- The response body is never stored.
- A **successful READ** keeps its `query` and `params` but not its `body`.
- Labels and the summary are stored when the entry is written, so old entries stay readable after an action is renamed.

## Project actions and the action catalog

All project actions arrive as `POST /projects/:uuid/actions`, `POST /projects/actions` or `POST /projects/:uuid/upload` with `{ action, payload }`. For these routes:
- `action` comes from the body.
- `projectId` is the route `:uuid`, or `payload.appId` when the route has none.
- The upload route's JSON-string `payload` is parsed, so it gets masked too.

`audit.catalog.ts` walks `MS_ACTIONS` once and gives **every** action a default entry:

| Field | Rule | Example (`aa.payout.triggerPayout`) |
|---|---|---|
| `actionKey` | path in MS_ACTIONS | `AAPROJECT.PAYOUT.TRIGGER_PAYOUT` |
| `module` | top key (named, e.g. `AAPROJECT` → `AA`; `MS_*` → `Triggers`) + group | `AA · Payout` |
| `actionLabel` | last key, sentence case | `Trigger payout` |
| `kind` | `READ` if the key starts with GET, LIST, FETCH, FIND, SEARCH, CHECK, VALIDATE, COUNT, STATS or PREVIEW, or contains STATS, COUNT, VERSION or HEALTH; otherwise `WRITE` | `WRITE` |
| `entityType` | the group key, kebab case | `payout` |
| `entityId` | first of `payload.uuid`, `payload.payoutUUID`, `payload.groupId`, …, `response.uuid` | from the payload |

`EXPORT_*` actions count as `WRITE`, so data exports show up in the default view. An action string that is not in MS_ACTIONS still gets a label from its last dotted segment.

### Making a new action readable

1. Add the action to `MS_ACTIONS` as usual ([action-dispatch.md](./action-dispatch.md)). It now has a default entry, and nothing else is required.
2. If the default is not good enough, add an entry to `apps/rahat/src/audit/audit.catalog.overrides.ts`:

```ts
[MS_ACTIONS.AAPROJECT.GROUP_CASH_TRANSFER.CONFIRM_DISBURSE]: {
  label: 'Confirm group cash transfer disbursement',  // better wording
  kind: 'WRITE',                                       // fix a wrong READ/WRITE guess
  entityType: 'group-cash-transfer',
  entityIdFrom: ['payload.uuid'],                      // where the id lives
  summary: 'Confirmed disbursement of group cash transfer {payload.uuid} via provider {payload.paymentProviderId}',
},
```

- Summary placeholders: `{payload.x}`, `{body.x}`, `{params.x}`, `{query.x}`, `{resultRef}`, `{entityId}`, `{projectName}`. A missing value renders as `—`. Templates are rendered from the **masked** body, so a secret can never appear in a summary.
- Use the field names the receiving microservice actually reads (check its `@Payload()` type).
- `audit.catalog.spec.ts` fails if an override key is not in MS_ACTIONS.

### Regular (non project-action) routes

- `action` = `<Controller>.<handler>`, `actionLabel` = the handler name in sentence case, `module` = the controller name, `entityType` = the first path segment, and `entityId` = `:uuid` / `:id`.
- `kind` is `READ` for GET/HEAD and `WRITE` otherwise.
- To name a route explicitly:

```ts
@AuditAction('beneficiary.update', { label: 'Update beneficiary', module: 'Beneficiary', kind: 'WRITE' })
```

- A guard rejection is recorded without handler context, so its action is `<METHOD> <route template>`, for example `DELETE /v1/projects/:uuid`. On project-action routes it still uses `body.action`.

## Masking and size

- Any key, at any depth and in arrays, is replaced by `***` when it is a secret. Keys are compared lower-cased with `_` and `-` removed.
  - Exact names: `password`, `otp`, `pin`, `secret`, `token`, `mnemonic`, `seed`, `signature`, `apikey`, `authorization`, `privatekey`, `secretkey`, …
  - Endings: `…password`, `…privatekey`, `…secret`, `…apikey`, `…accesstoken`, `…signature`, `…otp`, …
  - Beginnings: `otp…`, `password…`, `privatekey…`, `mnemonic…`
- Domain fields such as `tokenAddress` or `tokens` are kept.
- To add a key, edit `SECRET_EXACT`, `SECRET_SUFFIX` or `SECRET_PREFIX` in `audit.context.ts` and add a case to `audit.context.spec.ts`.
- Headers are never stored, apart from the user agent and request id.
- Personal data (names, phones, bank details) is kept as submitted. Access is controlled by permission instead.
- Bodies above `AUDIT_MAX_BODY_BYTES` are stored as `{ _truncated, originalBytes, outline }`, where the outline holds the keys to depth 2, arrays as `[Array(n)]` and long strings shortened. `bodyTruncated` is then `true`.

## Configuration (`.env`)

| Variable | Default | Effect |
|---|---|---|
| `AUDIT_ENABLED` | `true` | Turns recording off entirely |
| `AUDIT_LOG_READS` | `true` | `false` skips successful READs; failed or denied reads are still recorded |
| `AUDIT_MAX_BODY_BYTES` | `65536` | Size above which a body is outlined |
| `AUDIT_EXCLUDE_PATHS` | — | Comma-separated route prefixes, e.g. `/v1/stats,/v1/queue` |
| `AUDIT_READ_RETENTION_DAYS` | `90` | READ entries older than this are deleted nightly at 02:30; `0` keeps them |

## Read API

`GET /v1/audit-logs`, `GET /v1/audit-logs/:uuid`. Both are guarded by `JwtGuard` + `DbAbilitiesGuard` with `read` on the subject `Audit Log` (`ABILITY_SUBJECTS.AUDIT_LOG`). Admins have it through `manage all`; grant `read` on `Audit Log` to any other role.

- **Default view:** every `WRITE`, plus `READ`s that `FAILED` or were `DENIED`.
  - `includeReads=true` shows everything.
  - `kind=READ|WRITE` replaces the default view.
- **Filters:** `outcome`, `actorType`, `actorId`, `action`, `module` (prefix), `entityType`, `entityId`, `projectId`, `requestId`, `q` (text in label, summary or actor name), `from`, `to`.
- **Paging:** `page`, `perPage` (default 50, max 200), newest first.
- **List vs detail:** the list returns the readable fields only. `/:uuid` returns the full entry with the masked body.
- Reading the audit log is itself recorded, as a READ.
- Bruno requests: `bruno/audit-logs/`.

## Storage rules

- **Append-only.** A Postgres trigger (`tbl_audit_logs_append_only`) rejects every `UPDATE`. It rejects `DELETE` too, except for `kind = 'READ'` rows. `TRUNCATE` and `prisma migrate reset` are unaffected.
- **Retention.** `AuditRetentionService` deletes old READ rows in batches of 5,000, up to 1M a night. WRITE rows are kept.
- **Volume.** Expect roughly 100k rows a day with reads included. Every query path is covered by an index on `occurredAt`: kind, actor, entity, project + kind, action, outcome and request id. Consider monthly partitioning once real volume is known.

## Tests

`apps/rahat/src/audit/*.spec.ts`:
- `audit.catalog.spec.ts`: catalog coverage and the READ/WRITE rules
- `audit.context.spec.ts`: actor, masking, body cap, action/entity rules, errors, summaries
- `audit.http.spec.ts`: a real Nest HTTP app with the production global pipeline, covering success, POST 201, microservice errors, `INVALID_ACTION`, guard denial, `ValidationPipe` failure, `@SkipAudit`, 404, request id, and queue failure
- `audit.processor.spec.ts`: worker mapping and the read API filters

```
npx jest --config apps/rahat/jest.config.ts apps/rahat/src/audit
```

_Last updated: 2026-12-16_
