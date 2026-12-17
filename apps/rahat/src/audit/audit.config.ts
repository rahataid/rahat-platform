// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.

export interface AuditConfig {
  enabled: boolean;
  logReads: boolean;
  maxBodyBytes: number;
  excludePaths: string[];
  readRetentionDays: number;
}

/** Paths never recorded, on top of AUDIT_EXCLUDE_PATHS. Matched as prefixes of the route path. */
export const DEFAULT_EXCLUDED_PATHS = ['/v1/health', '/health', '/swagger'];

const bool = (v: string | undefined, fallback: boolean) =>
  v === undefined || v === '' ? fallback : !['false', '0', 'no', 'off'].includes(v.toLowerCase());

const int = (v: string | undefined, fallback: number) => {
  const n = parseInt(v ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
};

export function loadAuditConfig(env: NodeJS.ProcessEnv = process.env): AuditConfig {
  return {
    enabled: bool(env.AUDIT_ENABLED, true),
    logReads: bool(env.AUDIT_LOG_READS, true),
    maxBodyBytes: int(env.AUDIT_MAX_BODY_BYTES, 64 * 1024),
    excludePaths: [
      ...DEFAULT_EXCLUDED_PATHS,
      ...(env.AUDIT_EXCLUDE_PATHS || '')
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean),
    ],
    readRetentionDays: int(env.AUDIT_READ_RETENTION_DAYS, 90),
  };
}
