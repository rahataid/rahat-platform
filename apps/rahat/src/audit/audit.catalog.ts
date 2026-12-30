// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
//
// The action catalog turns raw project-action strings (`aa.payout.triggerPayout`) into
// something a person can read (`AA · Payout → Trigger payout`) and decides whether the
// action is a routine READ or a WRITE. It is built once from MS_ACTIONS, so every action
// gets a sensible default; `audit.catalog.overrides.ts` refines the ones that matter.
import { MS_ACTIONS } from '@rahataid/sdk';
import { AUDIT_CATALOG_OVERRIDES } from './audit.catalog.overrides';
import { AuditKindValue, CatalogEntry, CatalogOverride } from './audit.types';

/** Display names for MS_ACTIONS top-level keys whose plain humanised form reads badly. */
const TOP_LEVEL_NAMES: Record<string, string> = {
  AAPROJECT: 'AA',
  ELPROJECT: 'EL',
  C2CProject: 'C2C',
  CVAProject: 'CVA',
  RPPROJECT: 'RP',
  AIDLINKProject: 'AidLink',
  OTP: 'OTP',
};

/** First word of the key segment that marks a read. */
const READ_VERBS = new Set(['GET', 'LIST', 'FETCH', 'FIND', 'SEARCH', 'CHECK', 'VALIDATE', 'COUNT', 'STATS', 'PREVIEW']);
/** Word anywhere in the key segment that marks a read (`LINE_STATS`, `MS_VERSION`). */
const READ_WORDS = new Set(['STATS', 'COUNT', 'VERSION', 'HEALTH']);

/** Payload/response paths tried, in order, for the entity id when no override names them. */
export const DEFAULT_ENTITY_ID_FROM = [
  'payload.uuid',
  'payload.payoutUUID',
  'payload.payoutUuid',
  'payload.payoutId',
  'payload.groupUuid',
  'payload.groupId',
  'payload.beneficiaryUuid',
  'payload.beneficiaryId',
  'payload.vendorUuid',
  'payload.vendorId',
  'payload.id',
  'response.uuid',
  'response.id',
];

/** `GROUP_CASH_TRANSFER` / `groupCashTransfer` → `['group', 'cash', 'transfer']`. */
export function words(segment: string): string[] {
  return segment
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .split(/[_\-\s]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
}

export const sentenceCase = (segment: string) => {
  const s = words(segment).join(' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export const titleCase = (segment: string) =>
  words(segment)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

const kebab = (segment: string) => words(segment).join('-');

export function inferKind(segment: string): AuditKindValue {
  const w = words(segment).map((x) => x.toUpperCase());
  if (w.length && READ_VERBS.has(w[0])) return 'READ';
  if (w.some((x) => READ_WORDS.has(x))) return 'READ';
  return 'WRITE';
}

function moduleFor(path: string[]): string {
  const [top, second] = path;
  let name: string;
  let sub: string | undefined;
  if (top.startsWith('MS_') && top !== 'MS_ACTIONS') {
    // MS_TRIGGERS, MS_PHASES, ...: the triggers microservice (rahat-project-triggers)
    name = 'Triggers';
    sub = titleCase(top.slice(3));
  } else {
    name = TOP_LEVEL_NAMES[top] ?? titleCase(top);
    sub = path.length >= 3 ? titleCase(second) : undefined;
  }
  return sub && sub !== name ? `${name} · ${sub}` : name;
}

function entityTypeFor(path: string[]): string | null {
  const [top, second] = path;
  if (top.startsWith('MS_')) return kebab(top.slice(3));
  if (path.length >= 3) return kebab(second);
  if (TOP_LEVEL_NAMES[top]) return null; // e.g. C2CProject.CREATE_DISBURSEMENT: no sub-group
  return path.length === 2 ? kebab(top) : null;
}

function buildDefaults(): Map<string, CatalogEntry> {
  const map = new Map<string, CatalogEntry>();
  const walk = (node: Record<string, any>, path: string[]) => {
    for (const [key, value] of Object.entries(node)) {
      const p = [...path, key];
      if (typeof value === 'string') {
        if (map.has(value)) continue; // first definition wins
        map.set(value, {
          keyPath: p.join('.'),
          module: moduleFor(p),
          label: sentenceCase(key),
          kind: inferKind(key),
          entityType: entityTypeFor(p),
          entityIdFrom: DEFAULT_ENTITY_ID_FROM,
        });
      } else if (value && typeof value === 'object') {
        walk(value, p);
      }
    }
  };
  walk(MS_ACTIONS, []);
  return map;
}

/** Entry for an action string that is not in MS_ACTIONS, e.g. `cambodia.app.test`. */
export function fallbackEntry(action: string): CatalogEntry {
  const parts = (action || '').split('.').filter(Boolean);
  const last = parts[parts.length - 1] || action || 'unknown';
  return {
    keyPath: null,
    module: parts.length > 1 ? titleCase(parts[0]) : null,
    label: sentenceCase(last) || action,
    kind: inferKind(last),
    entityType: parts.length > 2 ? kebab(parts[parts.length - 2]) : null,
    entityIdFrom: DEFAULT_ENTITY_ID_FROM,
  };
}

const merge = (base: CatalogEntry, o?: CatalogOverride): CatalogEntry =>
  o ? { ...base, ...o, entityIdFrom: o.entityIdFrom ?? base.entityIdFrom } : base;

let catalog: Map<string, CatalogEntry> | null = null;

export function getCatalog(): Map<string, CatalogEntry> {
  if (!catalog) catalog = buildDefaults();
  return catalog;
}

/** Readable description of a project action. Never throws; unknown actions fall back to their raw string. */
export function resolveProjectAction(action: string): CatalogEntry {
  const base = getCatalog().get(action) ?? fallbackEntry(action);
  return merge(base, AUDIT_CATALOG_OVERRIDES[action]);
}
