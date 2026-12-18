# Platform Audit Trail — Design

Date: 2026-12-15
Status: Implemented (2026-12-16) on branch `feature/audit-log`. The developer reference for what was built is [agent/audit-log.md](./agent/audit-log.md). The sections below are the design, updated where the implementation refined it; the additions are listed in §8.
Scope: `rahat-platform`, `apps/rahat` (the only app that serves HTTP)

## 1. Intent

Rahat needs to answer, for any point in time: **who called which platform API or action, on which record, from where, and with what result.** That includes user activity, beneficiary data changes, payment processing and approval requests.

The record lives inside the platform: a table in the platform database, readable through a platform API. It does not live in an external log tool.

## 2. Goals

- Record **every HTTP call** made to the rahat app (the gateway). That covers reads and writes, successes and failures, and calls rejected for missing login or permission.
- For the generic project endpoints (`POST /projects/:uuid/actions`, `POST /projects/actions`, `POST /projects/:uuid/upload`), record the **real action name** from the request body, such as a payout trigger or a disbursement confirmation, and not just the URL.
- Identify the actor for every call: a logged-in user (including vendors), a service client, a service impersonating a user, a signed external app, or anonymous.
- Never slow down or break an API call because of auditing.
- Never store secrets such as passwords, OTPs, private keys, mnemonics or tokens.
- Let authorised admins search the trail through an API.

## 3. Non-goals (for this version)

- Tracking what happens **after** an action reaches a project service (for example, whether a payout later completed or failed). The user decided this on 2026-12-15.
- Old → new values for changed records. The trail stores what was submitted.
- Redis/microservice messages between services (`@MessagePattern` handlers in the rahat app, and the beneficiary and shared-auth services). These are internal calls, not API calls.
- Passing the request ID on to downstream services.
- Admin UI (rahat-ui is a separate repo), CSV export, tamper-evident hash chain, and retention/archiving. Each can follow once real volume and audit needs are known.

## 4. Anti-goals (failure even if it "works")

- An API call fails, or slows noticeably, because the audit write failed or Redis was slow.
- Passwords, OTPs, keys or bearer tokens appear in the audit table or in its API responses.
- Audit entries can be edited or deleted through the application.
- The same call is recorded twice, or a denied call is not recorded at all.

## 5. Context (how the platform works today)

- **One HTTP entry point.** `apps/rahat` is a hybrid Nest app: HTTP plus a Redis microservice listener (`main.ts`). `apps/beneficiary` and `apps/shared-auth` are Redis-only microservices. User, auth and role endpoints come from `@rumsan/user` and are mounted in the same app.
- **Project actions.** Every project action is one HTTP call carrying an `action` string, which `ProjectService.handleProjectActions` maps to a microservice command (`apps/rahat/src/projects/project.service.ts`).
- **Shape of `req.user`, set by the guards from `@rumsan/user`:**
  - User JWT (`JwtGuard` / `HybridJwtGuard`): `{ id, userId, uuid, name, email, phone, wallet, roles[], permissions[], sessionId }`.
  - Service token without impersonation: `{ isServiceRequest: true, role: 'INTERNAL_SERVICE', clientId, serviceName }`.
  - Service token with `X-Impersonate-Id`: the user fields plus `{ isServiceRequest: true, serviceClientId, serviceName, impersonatedBy }`.
  - Signed external apps: `ExternalAppGuard` checks the `auth-address` / `auth-signature` headers against `tbl_auth_apps`.
- **Global pipeline, from `main.ts`:**
  - `ValidationPipe`
  - `GlobalCustomExceptionFilter` and `ResponseTransformInterceptor`, both from `libs/extensions`
  - Prefix `v1`
  - Body limit 500 MB
- **Existing infrastructure:** Bull/Redis queues (names in `libs/sdk/src/constants` → `BQUEUE`), a single Prisma schema shared by all apps (`prisma/schema.prisma`, 44 migrations), and the Winston logger.
- **Existing records:**
  - `tbl_login_attempts` and `tbl_auth_sessions` already record logins. They stay as they are.
  - Winston file logs (`combine.log`, `error.log`) are not queryable by record.
- **Permissions:**
  - Subjects live in `apps/rahat/src/app/app.constants.ts` (`ABILITY_SUBJECTS`).
  - Actions come from `libs/sdk` (`ACTIONS`).
  - Platform routes use `DbAbilitiesGuard`.

## 6. Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| **A. Global interceptor in the gateway → Bull queue → `tbl_audit_logs` in the platform DB, with a read API in the same app** | Reuses Bull, Prisma, Postgres and the permission system, and adds nothing new to deploy. The log grows in the main DB. | **Chosen** |
| B. Separate audit microservice with its own DB | Keeps audit data and volume apart, and project services could send entries to it later. Adds another service, DB and deploy pipeline for the same result today. | Rejected for now. The queue in A means the writer can be moved to B later without touching capture. |
| C. Postgres triggers / Prisma middleware on tables | Gives old → new values for platform tables, but misses reads and every action forwarded to project services. | Rejected: does not record API calls |
| D. Ship logs to an external tool (ELK, Loki) | No schema work needed, but the data sits outside the platform. | Rejected: the trail must live inside the platform |

## 7. Design

### 7.1 Flow

```
HTTP request
  └─ guards (JwtGuard / HybridJwtGuard / DbAbilitiesGuard / ExternalAppGuard)
       ├─ rejected ──► AuditExceptionFilter ──┐  (guards run before interceptors)
       └─ allowed  ──► AuditInterceptor        │
                         ├─ builds audit context (actor, action, entity, masked request)
                         ├─ handler / pipes run
                         ├─ success ──► record ──┤
                         └─ error   ──► rethrow ─► AuditExceptionFilter adds error ─► record
                                                  │
                    auditQueue.add(record)  ◄─────┘   (fire-and-forget, never awaited by the request)
                                                  │
                    AuditProcessor (Bull worker) ─► prisma.auditLog.create / createMany
                                                  │
                    GET /v1/audit-logs  ◄─ admins with the audit read permission
```

**Why there is a filter as well as the interceptor.** Nest runs guards *before* interceptors. A call rejected for missing login or permission never reaches an interceptor. To record denied calls, the existing global exception filter is extended. It records only when the interceptor has not already recorded the call, so nothing is recorded twice. Every other call is recorded by the one generic interceptor.

### 7.2 What one entry holds — `AuditLog` (`tbl_audit_logs`)

| Field | Type | Source / rule |
|---|---|---|
| `id` | Int, autoincrement | Not BigInt: BigInt can't be JSON-serialised by the response interceptor. Int lasts for decades at the volume in §9. |
| `uuid` | uuid | |
| `requestId` | String | Taken from an incoming `X-Request-Id` if present, otherwise generated. Echoed back as the `X-Request-Id` response header so support can find an entry from a user's report. |
| `actorType` | enum `USER`, `SERVICE`, `APP`, `ANONYMOUS` | See 7.3 |
| `actorId` | String? | User `uuid`, service `clientId`, or app address |
| `actorName` | String? | User `name`, or `serviceName` |
| `actorRoles` | String[] | `req.user.roles` |
| `sessionId` | String? | `req.user.sessionId` |
| `impersonatedBy` | String? | `req.user.impersonatedBy` (service name) |
| `kind` | enum `READ`, `WRITE` | Project actions: from the action catalog (7.4). Other routes: `READ` for GET/HEAD. Drives the default view and retention. |
| `method` | String | HTTP method |
| `path` | String | Route template, e.g. `/v1/beneficiaries/:uuid` |
| `url` | String | Actual URL including the query string |
| `action` | String | See 7.4 |
| `actionKey` | String? | MS_ACTIONS path, e.g. `AAPROJECT.PAYOUT.TRIGGER_PAYOUT` |
| `actionLabel` | String | Readable label, e.g. `Trigger payout` |
| `module` | String? | e.g. `AA · Payout` |
| `summary` | String? | One readable sentence, rendered by the worker |
| `entityType` | String? | See 7.4 |
| `entityId` | String? | See 7.4 |
| `resultRef` | String? | `uuid` / `id` / `txHash` from the raw handler result, for successful writes only |
| `projectId` | String? | Route `:uuid` on `/projects/:uuid/...` routes, else `payload.appId` for project actions |
| `projectName`, `projectType` | String? | Looked up from `tbl_projects` by the worker (cached 5 min) |
| `params` | Json? | Route params |
| `query` | Json? | Query string, masked |
| `body` | Json? | Request body, masked and size-capped (7.5) |
| `bodyTruncated` | Boolean | Default false |
| `file` | Json? | For uploads: `{ originalname, mimetype, size }`. The file content is never stored. |
| `outcome` | enum `SUCCESS`, `FAILED`, `DENIED` | `DENIED` = 401/403 |
| `statusCode` | Int | Final HTTP status sent |
| `errorCode` | String? | From the exception (`code` / `name`) |
| `errorMessage` | String? | Exception message, capped at 1 KB |
| `ip` | String? | `x-forwarded-for` first hop, falling back to `req.ip` |
| `userAgent` | String? | |
| `durationMs` | Int | |
| `occurredAt` | DateTime | Request start time |

The response body is not stored. It can be large and may contain personal data, and the outcome, status and error are enough for this version. A successful READ also drops its request body and keeps only `query` and `params`.

Indexes:
- `(occurredAt)`
- `(kind, occurredAt)`
- `(actorId, occurredAt)`
- `(entityType, entityId, occurredAt)`
- `(projectId, kind, occurredAt)`
- `(action, occurredAt)`
- `(outcome, occurredAt)`
- `(requestId)`

The table is append-only. The application has no update path, and the migration adds a Postgres trigger that rejects every `UPDATE`, and every `DELETE` except of `READ` rows (needed by the retention job, 7.6). `TRUNCATE` and `migrate reset` are unaffected.

### 7.3 Actor rules (first match wins)

1. `req.user.uuid` is present → `USER`. Fill the user fields. If `impersonatedBy` is set, record it.
2. `req.user.role === 'INTERNAL_SERVICE'` → `SERVICE`, with `actorId = clientId` and `actorName = serviceName`.
3. The `auth-address` header is present → `APP`, with `actorId` = that address.
4. Otherwise → `ANONYMOUS`. Login, OTP and other public routes land here. For login, the submitted identifier stays visible in the masked body.

Vendors are users with the `Vendor` role. Their role list tells them apart, so no separate actor type is needed.

### 7.4 Action and entity rules

- **Project action routes** (`/projects/:uuid/actions`, `/projects/actions`, `/projects/:uuid/upload`):
  - `action` = `body.action`
  - `projectId` = route `:uuid`, otherwise `payload.appId` (`/projects/actions` has no `:uuid`)
  - The upload route sends `payload` as a JSON string. It is parsed, so its secrets get masked.
  - Everything else comes from the **action catalog** (`audit.catalog.ts`). It is built once from `MS_ACTIONS`, so all ~500 actions get a default entry:
    - `actionKey` is the MS_ACTIONS path
    - `module` comes from the top and group keys (`AA · Payout`)
    - `actionLabel` is the last key in sentence case (`Trigger payout`)
    - `kind` is `READ` when the key is a get/list/stats/etc., otherwise `WRITE`. Every project action is a POST, so the HTTP method can't tell them apart: about 190 of them are reads.
    - `entityType` is the group key (`payout`)
    - `entityId` is the first of a list of common payload id fields, or the returned `uuid`
  - `audit.catalog.overrides.ts` refines the important writes with a better label, the exact id field and a summary template, e.g. `Triggered payout {payload.uuid}`.
  - See [agent/audit-log.md](./agent/audit-log.md#project-actions-and-the-action-catalog).
- **All other routes:**
  - `action` = an explicit `@AuditAction('beneficiary.update')` decorator if present, otherwise `<ControllerClass>.<handlerName>` (e.g. `BeneficiaryController.update`).
  - `entityType` = the controller's base path (e.g. `beneficiaries`, `projects`, `users`).
  - `entityId` = route `:uuid` / `:id` if present.
- **Denied calls** (filter path, where no handler context exists): `action` = `<METHOD> <route template>`.
- `@SkipAudit()` excludes a handler.
- `path` and `body` are read from `req.route.path` and `req.body` when the request starts. That means the body is recorded as the caller sent it, before `ValidationPipe` (`whitelist: true`) strips unknown fields.
- **Excluded by default:** `OPTIONS` requests, health checks, Swagger, and requests that matched no route (404s from scanners).

### 7.5 Masking and size

- Mask any key, at any depth, matching `password|passwd|otp|pin|secret|token|privateKey|private_key|mnemonic|seed|signature|apiKey|api_key|authorization|accessToken|refreshToken` (case-insensitive). The value becomes `"***"`.
- Headers are never stored, apart from the user agent and request ID.
- Personal data such as names, phones and bank details is **kept** as submitted. Showing what was changed is the trail's purpose, so access is restricted by permission (7.7) instead of masking it.
- Cap the stored body at `AUDIT_MAX_BODY_BYTES`, default 64 KB. If the body is larger, store a truncated JSON summary (top-level keys, and array lengths in place of arrays), set `bodyTruncated = true`, and record the original size. This covers bulk beneficiary uploads and 500 MB JSON bodies.

### 7.6 Write path

- The interceptor and filter call `auditQueue.add(record, { attempts: 3, backoff, removeOnComplete: true, removeOnFail: 1000 })` **without awaiting it in the request path.** Every audit failure is caught and logged through Winston, and is never thrown to the caller.
- If the enqueue itself fails (Redis down), write the full record to Winston at `error` level with the tag `AUDIT_FALLBACK`. It then stays recoverable from `error.log`.
- `AuditProcessor` (new `BQUEUE.AUDIT = 'RAHAT.AUDIT'`) inserts the entries. Batching with `createMany` is the builder's call.
- The worker writes one row per job (concurrency 5). It also resolves the project name and type and renders the summary, which keeps those DB reads off the request path.
- Retention: a nightly job (02:30) deletes `READ` rows older than `AUDIT_READ_RETENTION_DAYS`, in batches. `WRITE` rows are kept forever.
- Config:
  - `AUDIT_ENABLED` (default `true`)
  - `AUDIT_LOG_READS` (default `true`; when `false`, successful READs are skipped, including read-type project actions)
  - `AUDIT_MAX_BODY_BYTES` (default 64 KB)
  - `AUDIT_EXCLUDE_PATHS` (comma-separated route prefixes)
  - `AUDIT_READ_RETENTION_DAYS` (default `90`; `0` keeps reads forever)

### 7.7 Read API

- `GET /v1/audit-logs` filters on `actorId`, `actorType`, `action`, `module`, `entityType`, `entityId`, `projectId`, `outcome`, `requestId`, `kind`, `q` (free text) and `from`/`to`. It supports `page` and `perPage` (default 50, max 200) and returns entries sorted by `occurredAt desc`.
- **Default view:** writes plus failed and denied calls. `includeReads=true` shows everything, and `kind=` replaces the default. All calls are recorded; reads are hidden by filtering, not by skipping them.
- The list returns the readable fields only: who, label, module, project name, summary and outcome.
- `GET /v1/audit-logs/:uuid` returns a single entry, including the masked body.
- Bruno requests are in `bruno/audit-logs/`.
- Both routes are guarded by `JwtGuard` + `DbAbilitiesGuard` with `@CheckAbilities({ actions: ACTIONS.READ, subject: ABILITY_SUBJECTS.AUDIT_LOG })`. The new subject `AUDIT_LOG: 'Audit Log'` is added to `app.constants.ts`. The Admin role already has `manage all` (`prisma/seed.user.ts`), so admins get access without a new seed. Other roles get access by being granted `read` on `Audit Log`.
- Reading the audit log is itself recorded by the interceptor, like any other call.

### 7.8 Where the code goes

```
apps/rahat/src/audit/
  audit.module.ts          registers queue, processor, controller, service, interceptor, filter
  audit.interceptor.ts     the generic global interceptor
  audit.exception-filter.ts  extends GlobalCustomExceptionFilter; records calls the interceptor did not
  audit.context.ts         pure helpers: resolveActor, resolveAction/entity, maskPayload, capBody
  audit.catalog.ts         action catalog built from MS_ACTIONS (label, module, kind, entity)
  audit.catalog.overrides.ts  hand-written refinements for important actions
  audit.recorder.ts        per-request draft shared by interceptor + filter; builds and enqueues the record
  audit.config.ts          AUDIT_* env config
  audit.types.ts           record and catalog types
  audit.retention.ts       nightly deletion of old READ entries
  audit.decorators.ts      @SkipAudit(), @AuditAction()
  audit.processor.ts       Bull worker → Prisma
  audit.service.ts         query logic for the read API
  audit.controller.ts      GET /audit-logs, GET /audit-logs/:uuid
  dto/list-audit-logs.dto.ts
libs/sdk/src/constants/index.ts   + BQUEUE.AUDIT
prisma/schema.prisma              + model AuditLog, enums AuditActorType, AuditOutcome
prisma/migrations/<ts>_add_audit_logs/  table, indexes, append-only trigger
apps/rahat/src/main.ts            register interceptor and filter (see 7.9)
```

### 7.9 Registration constraints for the builder

- **HTTP only.** The rahat app is hybrid. Register the interceptor and filter with `app.useGlobalInterceptors(app.get(AuditInterceptor), …)` and `app.useGlobalFilters(app.get(AuditExceptionFilter))` in `main.ts`, resolving them from DI so they can get the queue. Do *not* use `APP_INTERCEPTOR` / `APP_FILTER`: those also apply to the app's `@MessagePattern` handlers. As a safety net, the interceptor also skips any `context.getType() !== 'http'`.
- **Filter.** `AuditExceptionFilter` replaces the current `new GlobalCustomExceptionFilter()` registration. It extends that filter and calls `super.catch()`, so response shapes stay identical.
- **No double recording.** The interceptor attaches its context to the request (e.g. `req.__audit`). On error it adds the error and lets the filter record. On success it records itself. The filter records every exception, using `req.__audit` when present and a minimal context when not (guard denials).
- **Exact status codes.** Read the status after the response is final, not in `tap`. Nest applies `@HttpCode` and the POST default of 201 after interceptors finish. *Implemented with `res.once('close')`, which also fires when the client disconnects; that case is recorded as 499.*
- **Observables.** Many handlers return lazy `ClientProxy` observables. Record on the observable's completion or error, never when the handler returns.
- **No request scope.** The interceptor and filter must not be request-scoped (no `RequestContextService`). Read everything from the `ExecutionContext` / `ArgumentsHost`.

### 7.10 Testing

- Unit tests (pure helpers): actor resolution for each `req.user` shape in §5; action and entity derivation for project-action and regular routes; masking at nested depths and in arrays; body cap and summary.
- Interceptor and filter tests: a success records `SUCCESS` with the correct status (201 for POST); a handler error records `FAILED` once; a `ValidationPipe` error records `FAILED`; a guard rejection records `DENIED` once; an excluded path and `@SkipAudit` record nothing; a queue `add` that rejects does not affect the response.
- Processor test: a record is written with the expected fields.
- Manual check: call a beneficiary update, a project payout action, a login and an unauthorised call, then read them back through `GET /v1/audit-logs`.

## 8. Decisions log

| Decision | By |
|---|---|
| Track every API/action call made through the platform; do not follow outcomes inside project services | User |
| Built into the gateway, stored in the platform DB (approach A) | User |
| One generic global interceptor as the capture point | User |
| Extend the global exception filter so calls rejected by guards are also recorded | Claude (guards run before interceptors) |
| Reads are logged too, with `AUDIT_LOG_READS` to switch them off | Claude |
| Personal data kept, secrets masked, response bodies not stored | Claude |
| Append-only enforced by a DB trigger; no hash chain or retention in v1 | Claude |
| Read API only; UI and CSV export out of scope for this repo | Claude |
| `action` naming: body `action` for project routes, `@AuditAction` or `Controller.handler` elsewhere | Claude |
| Record **all** calls, reads included; show writes + failures by default through filtering (`includeReads`) | User, 2026-12-16 |
| Keep the Bull queue write path | User, 2026-12-16 |
| Action catalog from MS_ACTIONS + hand-written overrides, for readable labels and READ/WRITE kind of project actions | Claude, 2026-12-16 |
| `kind` column; successful READs keep no body; READ retention (90 days) by nightly job; trigger allows DELETE of READ rows only | Claude, 2026-12-16 |
| `projectId` falls back to `payload.appId`; `resultRef` from the handler result; project name/type and summary resolved by the worker | Claude, 2026-12-16 |

## 9. Volume note

With reads included, every dashboard poll creates an entry. At a rough 50 active users × 2,000 calls a day, that is about 100k rows a day, or roughly 15–35 GB a year depending on body sizes. The indexes above keep time-bounded queries fast, and the `(kind, occurredAt)` index keeps the default writes-and-failures view from scanning read rows. READ retention (90 days by default) caps the bulk of the growth, while WRITE rows are kept. Partitioning should be decided after a few weeks of real data. `AUDIT_LOG_READS=false` is the immediate lever if volume becomes a problem.
