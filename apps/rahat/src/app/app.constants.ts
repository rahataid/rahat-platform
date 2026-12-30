export const ABILITY_SUBJECTS = {
  BENEFICIARY: 'beneficiary',
  SETTINGS: 'settings',
  PROJECT: 'project',
  VENDOR: 'vendor',
  VENDOR_PLATFORM: 'platform_vendor',
  BENEFICIARY_GROUP: 'Beneficiary Group',
  STAKEHOLDER: 'Stakeholder',
  STAKEHOLDER_GROUP: 'Stakeholder Group',
  ACTIVITY: 'Activity',
  TRIGGER: 'Trigger',
  PHASE: 'Phase',
  FUND_MANAGEMENT: 'Fund Management',
  MULTI_SIG: 'Multi Sig',
  PAYOUT: 'Payout',
  INKIND: 'Inkind',
  COMMUNICATION_LOG: 'Communication Log',
  GRIEVANCE: 'Grievance',
  GROUP_CASH_TRANSFER: 'Group Cash Transfer',
  AUDIT_LOG: 'Audit Log',
} as const;

export const ABILITY_ACTIONS = {
  DOWNLOAD: 'download',
  ACTIVATE: 'activate',
  REVERT: 'revert',
  DISBURSE: 'disburse',
  DISBURSE_ALL: 'disburse all',
  VIEW: 'view',
  APPROVE: 'approve',
};

export const SITE_INFO = {
  SITE_CACHE_KEY: 'site_settings',
  SITE_CACHE_TTL: 300,
};
