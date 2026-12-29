// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.

export type AuditKindValue = 'READ' | 'WRITE';
export type AuditActorTypeValue = 'USER' | 'SERVICE' | 'APP' | 'ANONYMOUS';
export type AuditOutcomeValue = 'SUCCESS' | 'FAILED' | 'DENIED';

/** How one action is shown in the trail. */
export interface CatalogEntry {
  /** MS_ACTIONS path, e.g. `AAPROJECT.PAYOUT.TRIGGER_PAYOUT`. Null for unknown actions. */
  keyPath: string | null;
  /** e.g. `AA · Payout`. */
  module: string | null;
  /** e.g. `Trigger payout`. */
  label: string;
  /** READ entries are routine look-ups: hidden by default in the read API and subject to retention. */
  kind: AuditKindValue;
  /** What the action is about, e.g. `payout`. */
  entityType: string | null;
  /** Dotted paths tried in order for the entity id, e.g. `payload.uuid`, `response.uuid`. */
  entityIdFrom: string[];
  /** Optional sentence template, e.g. `Triggered payout {payload.uuid}`. */
  summary?: string;
}

/** Override for one action in `audit.catalog.overrides.ts`. Every field is optional. */
export type CatalogOverride = Partial<
  Pick<CatalogEntry, 'module' | 'label' | 'kind' | 'entityType' | 'summary'>
> & { entityIdFrom?: string[] };

export interface AuditActor {
  actorType: AuditActorTypeValue;
  actorId: string | null;
  actorName: string | null;
  actorRoles: string[];
  sessionId: string | null;
  impersonatedBy: string | null;
}

/** Everything the gateway knows about one call; this is the Bull job payload. */
export interface AuditRecord extends AuditActor {
  requestId: string;
  method: string;
  path: string;
  url: string;
  kind: AuditKindValue;
  action: string;
  actionKey: string | null;
  actionLabel: string;
  module: string | null;
  summaryTemplate: string | null;
  attemptTemplate: string | null;
  entityType: string | null;
  entityId: string | null;
  resultRef: string | null;
  projectId: string | null;
  params: Record<string, any> | null;
  query: Record<string, any> | null;
  body: any;
  bodyTruncated: boolean;
  file: { originalname?: string; mimetype?: string; size?: number } | null;
  outcome: AuditOutcomeValue;
  statusCode: number;
  errorCode: string | null;
  errorMessage: string | null;
  ip: string | null;
  userAgent: string | null;
  durationMs: number;
  occurredAt: string;
}
