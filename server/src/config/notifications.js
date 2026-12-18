export const NOTIFICATION_CATEGORIES = [
  'connections',
  'learning',
  'applications',
  'sessions',
  'system',
];

export const NOTIFICATION_EMAIL_STATUSES = [
  'none',
  'pending',
  'sent',
  'skipped',
  'failed',
];

export const NOTIFICATION_TTL_SECONDS = 90 * 24 * 60 * 60; // 90 days
export const NOTIFICATION_TITLE_MAX = 120;
export const NOTIFICATION_BODY_MAX = 240;
export const NOTIFICATION_LINK_MAX = 240;
export const NOTIFICATION_DATA_MAX_BYTES = 1024;

export const NOTIFICATION_MAX_HOURLY_PER_TYPE = 20;
export const NOTIFICATION_EMAIL_DELAY_MS = 2 * 60 * 1000; // 2 minutes
export const NOTIFICATION_EMAIL_MAX_PER_DAY = 10;
export const NOTIFICATION_EMAIL_MAX_ATTEMPTS = 3;
export const NOTIFICATION_EMAIL_RETRY_BACKOFF_MS = [60 * 1000, 5 * 60 * 1000];

export const NOTIFICATION_SWEEP_INTERVAL_MS = 60 * 1000;
export const NOTIFICATION_SWEEP_BATCH_LIMIT = 50;

export const MESSAGE_REMINDER_UNREAD_THRESHOLD_MS = 10 * 60 * 1000; // 10 minutes
export const MESSAGE_REMINDER_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6 hours

export const NOTIFICATION_DEFAULT_LIMIT = 20;
export const NOTIFICATION_MAX_LIMIT = 50;

export const UNSUBSCRIBE_RATE_LIMIT_MAX = 30;
export const UNSUBSCRIBE_TOKEN_MAX_AGE_SECONDS = 365 * 24 * 60 * 60; // 1 year
