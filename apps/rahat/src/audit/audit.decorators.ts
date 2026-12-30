// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import { SetMetadata } from '@nestjs/common';
import { AuditKindValue } from './audit.types';

export const SKIP_AUDIT_KEY = 'audit:skip';
export const AUDIT_ACTION_KEY = 'audit:action';

export interface AuditActionMeta {
  action: string;
  label?: string;
  module?: string;
  kind?: AuditKindValue;
  entityType?: string;
}

/** Do not record calls to this handler (or every handler of this controller). */
export const SkipAudit = () => SetMetadata(SKIP_AUDIT_KEY, true);

/**
 * Give a regular (non project-action) route a stable action name and readable label.
 * Without it the action is `<Controller>.<handler>` and the label is the humanised handler name.
 *
 * @example @AuditAction('beneficiary.update', { label: 'Update beneficiary', module: 'Beneficiary' })
 */
export const AuditAction = (action: string, meta: Omit<AuditActionMeta, 'action'> = {}) =>
  SetMetadata(AUDIT_ACTION_KEY, { action, ...meta } as AuditActionMeta);
