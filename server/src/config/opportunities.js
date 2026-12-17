export const OPPORTUNITY_TYPES = [
  'internship',
  'part_time',
  'contract',
  'full_time',
  'project',
  'referral',
];

export const OPPORTUNITY_WORK_MODES = ['remote', 'hybrid', 'onsite'];

export const OPPORTUNITY_EXPERIENCE_LEVELS = [
  'student',
  'entry',
  'mid',
  'senior',
];

export const OPPORTUNITY_STATUSES = [
  'draft',
  'open',
  'closed',
  'filled',
  'removed',
];

export const TRACKED_APPLICATION_STATUSES = [
  'saved',
  'applied',
  'interviewing',
  'offer',
  'rejected',
  'withdrawn',
];

export const OPPORTUNITY_APPLICATION_STATUSES = [
  'submitted',
  'under_review',
  'shortlisted',
  'interview',
  'offered',
  'rejected',
  'withdrawn',
];

export const OPPORTUNITY_APPLICATION_PIPELINE = [
  'submitted',
  'under_review',
  'shortlisted',
  'interview',
  'offered',
];

export const OPPORTUNITY_APPLICATION_FINAL_STATUSES = [
  'offered',
  'rejected',
  'withdrawn',
];

export const OPPORTUNITY_REPORT_REASONS = [
  'spam',
  'misleading',
  'inappropriate',
  'other',
];

export const OPPORTUNITY_REPORT_STATUSES = ['open', 'reviewed'];

export const OPPORTUNITY_MAX_OPEN_PER_MENTOR = 5;
export const OPPORTUNITY_DAILY_CREATE_LIMIT = 5;
export const OPPORTUNITY_MAX_SKILLS = 10;
export const OPPORTUNITY_MAX_URLS = 3;
export const OPPORTUNITY_MAX_OPENINGS = 50;
export const OPPORTUNITY_BROWSE_LIMIT = 20;

export const APPLICATION_DAILY_LIMIT = 15;
export const APPLICATION_MAX_ACTIVE_PER_USER = 40;
export const APPLICATION_LIST_LIMIT = 50;
export const OPPORTUNITY_REPORT_DAILY_LIMIT = 5;
export const APPLICATION_RESUME_SIGNED_URL_TTL_SECONDS = 300;

export const KNOWN_URL_SHORTENERS = new Set([
  'bit.ly',
  'www.bit.ly',
  'tinyurl.com',
  'www.tinyurl.com',
  't.co',
  'goo.gl',
  'ow.ly',
  'is.gd',
  'buff.ly',
  'rebrand.ly',
  'cutt.ly',
  'shorturl.at',
  'rb.gy',
  'tiny.cc',
  'lnkd.in',
  'bl.ink',
  'soo.gd',
  's.id',
  'clck.ru',
  'v.gd',
  'qr.ae',
  'adf.ly',
  'bc.vc',
]);

export const PAYMENT_GUARD_REGEX =
  /\b(?:registration\s+fee|pay\s+to\s+apply|deposit)\b/i;

export function getAllowedPosterNextStatuses(currentStatus) {
  if (
    !currentStatus ||
    OPPORTUNITY_APPLICATION_FINAL_STATUSES.includes(currentStatus)
  ) {
    return [];
  }
  const idx = OPPORTUNITY_APPLICATION_PIPELINE.indexOf(currentStatus);
  if (idx === -1) return [];
  return [...OPPORTUNITY_APPLICATION_PIPELINE.slice(idx + 1), 'rejected'];
}

export function canPosterTransitionApplication(fromStatus, toStatus) {
  return getAllowedPosterNextStatuses(fromStatus).includes(toStatus);
}
