export const SESSION_MINUTES_OPTIONS = [30, 45, 60];
export const DEFAULT_SESSION_MINUTES = 30;

export const BUFFER_MINUTES_OPTIONS = [0, 10, 15];
export const DEFAULT_BUFFER_MINUTES = 0;

export const MIN_NOTICE_HOURS_OPTIONS = [2, 6, 12, 24];
export const DEFAULT_MIN_NOTICE_HOURS = 12;

export const MAX_DAYS_AHEAD_OPTIONS = [7, 14, 30, 60];
export const DEFAULT_MAX_DAYS_AHEAD = 14;

export const MAX_SESSIONS_PER_DAY_MIN = 1;
export const MAX_SESSIONS_PER_DAY_MAX = 6;
export const DEFAULT_MAX_SESSIONS_PER_DAY = 3;

export const AVAILABILITY_MAX_RULES = 20;
export const AVAILABILITY_STEP_MINUTES = 15;
export const AVAILABILITY_MIN_WEEKDAY = 0; // Sunday
export const AVAILABILITY_MAX_WEEKDAY = 6; // Saturday
export const AVAILABILITY_MAX_MINUTE = 1440;

export const EXCEPTION_NOTE_MAX = 100;
export const MEETING_LINK_MAX = 300;
export const MEETING_INSTRUCTIONS_MAX = 300;

export const SESSION_TOPIC_MIN = 3;
export const SESSION_TOPIC_MAX = 120;
export const SESSION_AGENDA_MAX = 500;
export const SESSION_CANCEL_REASON_MAX = 200;
export const SESSION_MENTOR_NOTE_MAX = 1000;

export const SESSION_STATUSES = [
  'requested',
  'confirmed',
  'declined',
  'cancelled',
  'completed',
  'no_show',
];

export const SESSION_ACTIVE_STATUSES = ['requested', 'confirmed'];

export const LEARNER_MAX_UPCOMING_TOTAL = 3;
export const LEARNER_MAX_UPCOMING_PER_MENTOR = 1;
export const LEARNER_MAX_DAILY_REQUESTS = 10;

export const SESSION_REQUEST_EXPIRY_HOURS = 48;
export const SESSION_LATE_CANCEL_HOURS = 2;
export const SESSION_COMPLETION_WINDOW_DAYS = 14;

export const REMINDER_24H_MS = 24 * 60 * 60 * 1000;
export const REMINDER_1H_MS = 60 * 60 * 1000;
export const REMINDER_STALE_THRESHOLD_MS = 30 * 60 * 1000;

export const SESSION_JOIN_EARLY_MINUTES = 15;

export const SESSION_LIST_DEFAULT_LIMIT = 20;
export const SESSION_LIST_MAX_LIMIT = 50;

export const SESSION_READ_RATE_LIMIT_MAX = 180;
export const SESSION_WRITE_RATE_LIMIT_MAX = 40;
