export const RESUME_MAX_PER_USER = 3;
export const RESUME_MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const RESUME_MAX_PDF_PAGES = 10;
export const RESUME_MIN_TEXT_CHARS = 200;
export const RESUME_MAX_TEXT_CHARS = 30000;
export const RESUME_PARSE_TIMEOUT_MS = 20000;
export const RESUME_ANALYSIS_TIMEOUT_MS = 60000;
export const RESUME_PROMPT_TEXT_MAX_CHARS = 16000;
export const RESUME_PROMPT_VERSION = '1.0';

export const RESUME_UPLOAD_RATE_LIMIT_HOUR = 5;
export const RESUME_UPLOAD_RATE_LIMIT_DAY = 15;
export const RESUME_REANALYSIS_DAILY_LIMIT = 5;
export const RESUME_SIGNED_URL_TTL_SECONDS = 300; // 5 minutes
export const RESUME_IMPORT_MAX_KEYS = 15;
export const RESUME_PROFILE_MAX_SKILLS = 25;

export const RESUME_PDF_MIME = 'application/pdf';
export const RESUME_DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export const ALLOWED_RESUME_MIME_TYPES = new Set([
  RESUME_PDF_MIME,
  RESUME_DOCX_MIME,
]);

export const RESUME_MIME_BY_EXT = {
  pdf: RESUME_PDF_MIME,
  docx: RESUME_DOCX_MIME,
};

export const RESUME_STATUSES = ['uploaded', 'analyzing', 'analyzed', 'failed'];
export const RESUME_EXPERIENCE_LEVELS = ['student', 'entry', 'mid', 'senior'];
export const RESUME_SKILL_CATEGORIES = ['technical', 'tool', 'soft', 'language'];
export const RESUME_SKILL_CONFIDENCE = ['low', 'medium', 'high'];
export const RESUME_TIP_SECTIONS = [
  'summary',
  'experience',
  'skills',
  'education',
  'projects',
  'formatting',
  'other',
];
export const RESUME_TIP_PRIORITIES = ['high', 'medium', 'low'];
export const RESUME_LENGTH_ASSESSMENTS = ['too_short', 'good', 'too_long'];
