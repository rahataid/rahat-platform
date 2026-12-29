// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
//
// Hand-written refinements of the action catalog (see audit.catalog.ts).
// Every MS_ACTIONS value already gets a label, module and READ/WRITE kind automatically.
// Add an entry here only when you need one of these:
//   - a better label than the humanised key (`Trigger payout` is fine; `Assgin to project` is not)
//   - to fix the READ/WRITE guess (a key named like a write that only reads, or the reverse)
//   - a named entity (`entityType`) and where its id lives (`entityIdFrom`)
//   - a summary sentence for the audit list
//
// Summary templates use `{path}` placeholders over the masked request and the result:
//   {payload.x}  {body.x}  {params.x}  {query.x}  {resultRef}  {entityId}  {projectName}
// A missing value renders as `—`. Secrets are masked before rendering, so they can never leak here.
// Keep payload field names in step with the receiving project microservice.
import { MS_ACTIONS } from '@rahataid/sdk';
import { CatalogOverride } from './audit.types';

const A = MS_ACTIONS.AAPROJECT;

export const AUDIT_CATALOG_OVERRIDES: Record<string, CatalogOverride> = {
  // ---------- AA payouts (rahat-project-aa payouts.controller.ts) ----------
  [A.PAYOUT.CREATE]: {
    entityType: 'payout',
    entityIdFrom: ['response.uuid', 'response.id'],
    summary: 'Created {payload.type} payout ({payload.mode}) for group {payload.groupId}',
  },
  [A.PAYOUT.UPDATE]: {
    entityType: 'payout',
    entityIdFrom: ['payload.uuid'],
    summary: 'Updated payout {payload.uuid}',
  },
  [A.PAYOUT.TRIGGER_PAYOUT]: {
    entityType: 'payout',
    entityIdFrom: ['payload.uuid'],
    summary: 'Triggered payout {payload.uuid}',
  },
  [A.PAYOUT.TRIGGER_FAILED_PAYOUT_REQUEST]: {
    label: 'Retry failed payouts',
    entityType: 'payout',
    entityIdFrom: ['payload.payoutUUID'],
    summary: 'Retried failed transfers of payout {payload.payoutUUID}',
  },
  [A.PAYOUT.TRIGGER_ONE_FAILED_PAYOUT_REQUEST]: {
    label: 'Retry one failed payout',
    entityType: 'payout',
  },
  [A.PAYOUT.VERIFY_MANUAL_PAYOUT]: { entityType: 'payout' },
  [A.PAYOUT.COMPLETE_PAYOUT]: { label: 'Complete payout', entityType: 'payout' },
  [A.PAYOUT.ASSIGN_TOKEN]: { label: 'Assign tokens to payout', entityType: 'payout' },
  [A.PAYOUT.SEND_OTP]: { label: 'Send payout OTP', entityType: 'payout' },
  [A.PAYOUT.EXPORT_PAYOUT_LOGS]: { label: 'Export payout logs (Excel)' },
  [A.PAYOUT.EXPORT_PAYOUT_LOGS_PDF_FILE]: { label: 'Export payout logs (PDF)' },

  // ---------- AA group cash transfer (group-cash-transfer.controller.ts) ----------
  [A.GROUP_CASH_TRANSFER.ALLOCATE_FUND]: {
    label: 'Allocate funds to group cash transfer',
    entityType: 'group-cash-transfer',
  },
  [A.GROUP_CASH_TRANSFER.DISBURSE]: {
    label: 'Disburse group cash transfer',
    entityType: 'group-cash-transfer',
    entityIdFrom: ['payload.uuid'],
    summary: 'Disbursed group cash transfer {payload.uuid}',
  },
  [A.GROUP_CASH_TRANSFER.CONFIRM_DISBURSE]: {
    label: 'Confirm group cash transfer disbursement',
    entityType: 'group-cash-transfer',
    entityIdFrom: ['payload.uuid'],
    summary: 'Confirmed disbursement of group cash transfer {payload.uuid} via provider {payload.paymentProviderId}',
  },

  // ---------- AA chain / Stellar ----------
  [A.CHAIN.DISBURSE]: { label: 'Disburse tokens (chain)' },
  [A.STELLAR.DISBURSE]: { label: 'Disburse tokens (Stellar)' },
  [A.STELLAR.SEND_ASSET]: { label: 'Send asset (Stellar)' },
  [A.STELLAR.TRANSFER_TO_OFFRAMP]: { label: 'Transfer to off-ramp (Stellar)' },

  // ---------- Platform beneficiaries and vendors ----------
  [MS_ACTIONS.BENEFICIARY.ASSGIN_TO_PROJECT]: { label: 'Assign beneficiary to project', entityType: 'beneficiary' },
  [MS_ACTIONS.BENEFICIARY.ASSGIN_GROUP_TO_PROJECT]: { label: 'Assign beneficiary group to project', entityType: 'beneficiary-group' },
  [MS_ACTIONS.BENEFICIARY.BULK_ASSIGN_TO_PROJECT]: { label: 'Bulk assign beneficiaries to project' },
  [MS_ACTIONS.VENDOR.UPDATE_IS_VERIFIED]: { label: 'Verify vendor' },

  // ---------- EL ----------
  [MS_ACTIONS.ELPROJECT.SEND_SUCCESS_MESSAGE]: { label: 'Send redemption success message' },
  [MS_ACTIONS.ELPROJECT.ASSIGN_DISCOUNT_VOUCHER]: { label: 'Assign discount voucher' },

  // ---------- Key names that read like writes but only fetch data ----------
  [MS_ACTIONS.CAMBODIA.APP.PROJECT_SETTINGS]: { kind: 'READ' },
  [MS_ACTIONS.CAMBODIA.VENDOR.HEALTH_WORKERS]: { kind: 'READ' },
  [MS_ACTIONS.CAMBODIA.VENDOR.LEAD_CONVERSIONS]: { kind: 'READ' },
};
