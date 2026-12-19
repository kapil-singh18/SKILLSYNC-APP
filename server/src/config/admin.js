export const AUDIT_ACTIONS = [
  'user_suspended',
  'user_reactivated',
  'user_sessions_revoked',
  'mentor_disabled',
  'opportunity_removed',
  'opportunity_reports_dismissed',
];

export const AUDIT_TARGET_TYPES = ['user', 'opportunity'];

export const ADMIN_REASON_MIN = 10;
export const ADMIN_REASON_MAX = 300;
export const AUDIT_SUMMARY_MAX = 200;
export const AUDIT_RETENTION_DAYS = 365;
export const AUDIT_RETENTION_SECONDS = AUDIT_RETENTION_DAYS * 24 * 60 * 60;

export const ADMIN_PAGE_LIMIT_DEFAULT = 20;
export const ADMIN_PAGE_LIMIT_MAX = 25;
export const ADMIN_RATE_LIMIT_PER_MIN = 120;
