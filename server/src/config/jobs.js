export const ADZUNA_ATTRIBUTION_URL = 'https://www.adzuna.com';
export const ADZUNA_API_BASE_URL = 'https://api.adzuna.com/v1/api/jobs';

export const SUPPORTED_JOB_COUNTRIES = Object.freeze({
  in: Object.freeze({ code: 'in', name: 'India', currency: '₹' }),
  us: Object.freeze({ code: 'us', name: 'United States', currency: '$' }),
  gb: Object.freeze({ code: 'gb', name: 'United Kingdom', currency: '£' }),
  au: Object.freeze({ code: 'au', name: 'Australia', currency: 'A$' }),
  ca: Object.freeze({ code: 'ca', name: 'Canada', currency: 'C$' }),
  de: Object.freeze({ code: 'de', name: 'Germany', currency: '€' }),
  fr: Object.freeze({ code: 'fr', name: 'France', currency: '€' }),
  nl: Object.freeze({ code: 'nl', name: 'Netherlands', currency: '€' }),
  sg: Object.freeze({ code: 'sg', name: 'Singapore', currency: 'S$' }),
  nz: Object.freeze({ code: 'nz', name: 'New Zealand', currency: 'NZ$' }),
  za: Object.freeze({ code: 'za', name: 'South Africa', currency: 'R' }),
  br: Object.freeze({ code: 'br', name: 'Brazil', currency: 'R$' }),
  pl: Object.freeze({ code: 'pl', name: 'Poland', currency: 'zł' }),
  at: Object.freeze({ code: 'at', name: 'Austria', currency: '€' }),
  es: Object.freeze({ code: 'es', name: 'Spain', currency: '€' }),
  it: Object.freeze({ code: 'it', name: 'Italy', currency: '€' }),
  ch: Object.freeze({ code: 'ch', name: 'Switzerland', currency: 'CHF' }),
  be: Object.freeze({ code: 'be', name: 'Belgium', currency: '€' }),
  mx: Object.freeze({ code: 'mx', name: 'Mexico', currency: 'MX$' }),
});

export const SUPPORTED_COUNTRY_CODES = Object.freeze(
  Object.keys(SUPPORTED_JOB_COUNTRIES),
);

export const JOB_DEFAULT_COUNTRY = 'in';

export const JOB_SORT_OPTIONS = Object.freeze(['relevance', 'date']);
export const JOB_CONTRACT_FILTERS = Object.freeze([
  'full_time',
  'part_time',
  'contract',
  'permanent',
]);

export const JOB_SEARCH_RESULTS_PER_PAGE = 20;
export const JOB_SEARCH_MAX_PAGE = 20;
export const JOB_SUGGESTED_MAX_QUERIES = 2;
export const JOB_SUGGESTED_LIMIT = 20;
export const JOB_SAVED_MAX_PER_USER = 100;
export const JOB_SEARCH_HOURLY_LIMIT = 30;
export const JOB_AI_EXPLANATION_DAILY_LIMIT = 10;
export const JOB_DAILY_QUOTA_CEILING = 250;

export const JOB_LISTING_TTL_MS = 3 * 24 * 60 * 60 * 1000; // 3 days
export const JOB_SEARCH_CACHE_TTL_SECONDS = 15 * 60; // 15 minutes
export const JOB_AI_INSIGHT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const JOB_DAILY_QUOTA_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export const JOB_EXTRACTED_SKILLS_MAX = 20;

export const JOB_FIT_WEIGHTS = Object.freeze({
  skills: 70,
  titleRole: 20,
  levelFit: 10,
  verifiedSkillWeight: 1.0,
  profileSkillWeight: 0.8,
  resumeSkillWeight: 0.6,
  lowConfidenceSkillThreshold: 2,
});

export const JOB_LEVEL_KEYWORDS = Object.freeze({
  entry: [
    'intern',
    'internship',
    'junior',
    'jr',
    'graduate',
    'grad',
    'entry level',
    'entry-level',
    'trainee',
    'fresher',
    'apprentice',
    'associate',
  ],
  senior: [
    'senior',
    'sr',
    'staff',
    'principal',
    'lead',
    'architect',
    'engineering manager',
    'head of',
    'director',
  ],
  mid: ['mid-level', 'mid level', 'midlevel', 'intermediate'],
});
