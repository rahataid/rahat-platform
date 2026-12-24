// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
//
// Plain-language wording for the platform's own routes, keyed by `METHOD /path` (no `/v1`).
// Keyed by route, not handler, so calls rejected by a guard are worded too. Much of
// auth, user and role lives in @rumsan/user, where no decorator can be added.
// Project actions are worded in audit.catalog.overrides.ts instead.

export interface RouteWording {
  /** e.g. `Deleted group`. */
  label: string;
  /** Sentence for a successful call; placeholders as in audit.catalog.overrides.ts. */
  summary: string;
  /** What was tried, e.g. `delete a group`: used when the call failed or was refused. */
  attempt: string;
  /** Used instead when the body carries a `projectId`: the call then acts on that project only. */
  inProject?: { summary: string; attempt: string };
}

export const ROUTE_WORDING: Record<string, RouteWording> = {
  'POST /auth/login': {
    label: 'Logged in with OTP',
    summary: '{user_name} logged in using OTP',
    attempt: 'log in using OTP',
  },
  'POST /auth/login/password': {
    label: 'Logged in with password',
    summary: '{user_name} logged in using a password',
    attempt: 'log in using a password',
  },
  'POST /auth/wallet': {
    label: 'Logged in with wallet',
    summary: '{user_name} logged in using a wallet',
    attempt: 'log in using a wallet',
  },
  'POST /auth/otp': {
    label: 'Requested login code',
    summary: 'A login code was requested for {body.address}',
    attempt: 'request a login code',
  },
  'POST /users': {
    label: 'Created user',
    summary: '{user_name} created user {body.name|resultRef}',
    attempt: 'create a user',
  },
  'PATCH /users/:uuid': {
    label: 'Updated user',
    summary: '{user_name} updated user {body.name|params.uuid}',
    attempt: 'update a user',
  },
  'DELETE /users/:uuid': {
    label: 'Deleted user',
    summary: '{user_name} deleted user {params.uuid}',
    attempt: 'delete a user',
  },
  'POST /roles': {
    label: 'Created role',
    summary: '{user_name} created role {body.name}',
    attempt: 'create a role',
  },
  'PATCH /roles/:name': {
    label: 'Updated role',
    summary: '{user_name} updated role {params.name}',
    attempt: 'update a role',
  },
  'DELETE /roles/:name': {
    label: 'Deleted role',
    summary: '{user_name} deleted role {params.name}',
    attempt: 'delete a role',
  },
  'POST /beneficiaries': {
    label: 'Added beneficiary',
    summary: '{user_name} added a beneficiary',
    attempt: 'add a beneficiary',
  },
  'PATCH /beneficiaries/:uuid': {
    label: 'Updated beneficiary',
    summary: '{user_name} updated beneficiary {params.uuid}',
    attempt: 'update a beneficiary',
  },
  'PATCH /beneficiaries/remove/:uuid': {
    label: 'Removed beneficiary',
    summary: '{user_name} removed beneficiary {params.uuid}',
    attempt: 'remove a beneficiary',
  },
  'DELETE /beneficiaries/:uuid': {
    label: 'Deleted beneficiary',
    summary: '{user_name} deleted beneficiary {params.uuid}',
    attempt: 'delete a beneficiary',
  },
  'POST /beneficiaries/bulk': {
    label: 'Imported beneficiaries',
    summary: '{user_name} added beneficiaries in bulk',
    attempt: 'import beneficiaries',
  },
  'POST /beneficiaries/upload': {
    label: 'Imported beneficiaries',
    summary: '{user_name} imported beneficiaries from a file',
    attempt: 'import beneficiaries',
  },
  'POST /beneficiaries/upload-queue': {
    label: 'Started beneficiary import',
    summary: '{user_name} started an import of beneficiaries from a file',
    attempt: 'import beneficiaries',
  },
  'POST /beneficiaries/groups/:uuid/upload': {
    label: 'Imported beneficiaries',
    summary: '{user_name} imported beneficiaries from a file into a group',
    attempt: 'import beneficiaries',
  },
  'POST /beneficiaries/import-tools': {
    label: 'Staged beneficiaries',
    summary: '{user_name} sent beneficiaries from the Community Tool to a temporary group',
    attempt: 'send beneficiaries to a temporary group',
  },
  'POST /beneficiaries/import-temp': {
    label: 'Started beneficiary import',
    summary: '{user_name} started importing beneficiaries from a temporary group',
    attempt: 'import beneficiaries',
  },
  'POST /beneficiaries/groups': {
    label: 'Created group',
    summary: '{user_name} created group {body.name}',
    attempt: 'create a group',
  },
  'PATCH /beneficiaries/groups/:uuid': {
    label: 'Updated group',
    summary: '{user_name} updated group {body.name|params.uuid}',
    attempt: 'update a group',
  },
  'DELETE /beneficiaries/groups/:uuid': {
    label: 'Deleted group',
    summary: '{user_name} deleted group {params.uuid}',
    attempt: 'delete a group',
  },
  'PATCH /beneficiaries/groups/:uuid/addGroupPurpose': {
    label: 'Set group purpose',
    summary: "{user_name} set a group's purpose to {body.groupPurpose}",
    attempt: "set a group's purpose",
  },
  'POST /vendors': {
    label: 'Registered vendor',
    summary: '{user_name} registered vendor {body.name}',
    attempt: 'register a vendor',
  },
  'PATCH /vendors/update/:uuid': {
    label: 'Updated vendor',
    summary: '{user_name} updated vendor {body.name|params.uuid}',
    attempt: 'update a vendor',
  },
  'PATCH /vendors/remove/:vendorId': {
    label: 'Removed vendor',
    summary: '{user_name} removed vendor {params.vendorId}',
    attempt: 'remove a vendor',
    inProject: {
      summary: '{user_name} removed vendor {params.vendorId} from project {projectName|body.projectId}',
      attempt: 'remove a vendor from a project',
    },
  },
};

export function routeWording(method: string, routePath?: string): RouteWording | undefined {
  if (!routePath) return undefined;
  const path = routePath.replace(/^\/v1(?=\/)/, '').replace(/\/$/, '');
  return ROUTE_WORDING[`${method.toUpperCase()} ${path}`];
}
