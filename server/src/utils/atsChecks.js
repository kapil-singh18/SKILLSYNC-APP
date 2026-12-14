const EMAIL_REGEX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_REGEX =
  /(?:^|[\s(,;|])(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}(?:$|[\s),.;|])/;
const INTL_PHONE_REGEX =
  /(?:^|[\s(,;|])\+\d{1,3}[\s.-]?\d{2,4}[\s.-]?\d{3,4}[\s.-]?\d{3,4}(?:$|[\s),.;|])/;
const PROFILE_URL_REGEX =
  /(?:https?:\/\/[^\s]+|www\.[^\s]+|(?:linkedin\.com\/in\/|github\.com\/)[A-Za-z0-9._-]+)/i;

const SKILLS_HEADING_REGEX =
  /^\s*(?:[#*\-•]+\s*)?(?:technical\s+skills|core\s+competencies|skills(?:\s*(?:&|and)\s*tools)?|technologies|tech\s+stack|tools\s*(?:&|and)\s*technologies|proficiencies)\s*:?\s*(?:\||$)/im;

const EDUCATION_HEADING_REGEX =
  /^\s*(?:[#*\-•]+\s*)?(?:education|academic\s+background|academic\s+history|educational\s+background|qualifications)\s*:?\s*(?:\||$)/im;

const EXPERIENCE_OR_PROJECTS_HEADING_REGEX =
  /^\s*(?:[#*\-•]+\s*)?(?:work\s+experience|professional\s+experience|experience|employment(?:\s+history)?|career\s+history|internships?|relevant\s+experience|projects?|personal\s+projects?|selected\s+projects?|key\s+projects?)\s*:?\s*(?:\||$)/im;

const ACTION_VERBS = [
  'achieved',
  'architected',
  'automated',
  'boosted',
  'built',
  'conducted',
  'created',
  'cut',
  'decreased',
  'delivered',
  'deployed',
  'designed',
  'developed',
  'drove',
  'engineered',
  'expanded',
  'generated',
  'grew',
  'handled',
  'implemented',
  'improved',
  'increased',
  'launched',
  'led',
  'lowered',
  'managed',
  'mentored',
  'migrated',
  'optimized',
  'processed',
  'raised',
  'reduced',
  'refactored',
  'saved',
  'scaled',
  'served',
  'shipped',
  'sped',
  'streamlined',
  'trimmed',
];

const METRIC_TOKEN_REGEX =
  /(?:\$\s*\d[\d,]*(?:\.\d+)?(?:\s*[kmb])?|\d[\d,]*(?:\.\d+)?\s*%|\b\d+(?:\.\d+)?x\b|\b\d[\d,]*(?:\.\d+)?\s*[kmb]\+?\b|\b\d[\d,]*\+\s*(?:users?|customers?|clients?|requests?|reqs?|engineers?|members?|projects?|apis?|endpoints?|services?|microservices?|pages?|tests?|students?|mentees?)\b|\b\d[\d,]*(?:\.\d+)?\s*(?:users?|customers?|clients?|requests?|ms|seconds?|mins?|minutes?|hours?|days?|percent|team\s+members?|engineers?|microservices?|apis?|endpoints?)\b)/i;

const ACTION_VERB_SET = new Set(ACTION_VERBS);

export function countWords(text) {
  if (typeof text !== 'string' || !text.trim()) return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function assessResumeLength(wordCount) {
  if (wordCount < 150) return 'too_short';
  if (wordCount <= 1000) return 'good';
  return 'too_long';
}

export function hasContactInfoInText(text) {
  if (typeof text !== 'string' || !text) return false;
  return (
    EMAIL_REGEX.test(text) ||
    PHONE_REGEX.test(text) ||
    INTL_PHONE_REGEX.test(text) ||
    PROFILE_URL_REGEX.test(text)
  );
}

export function hasSkillsSectionHeading(text) {
  if (typeof text !== 'string' || !text) return false;
  return SKILLS_HEADING_REGEX.test(text);
}

export function hasEducationHeading(text) {
  if (typeof text !== 'string' || !text) return false;
  return EDUCATION_HEADING_REGEX.test(text);
}

export function hasExperienceOrProjectsHeading(text) {
  if (typeof text !== 'string' || !text) return false;
  return EXPERIENCE_OR_PROJECTS_HEADING_REGEX.test(text);
}

/**
 * Detects quantified achievements where an action verb appears in the same line/clause
 * as a percentage, currency figure, multiplier, or unit/count metric.
 */
export function hasQuantifiedAchievementsInText(text) {
  if (typeof text !== 'string' || !text) return false;
  const lines = text.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Split long paragraphs by sentence boundary while keeping line-based bullets intact
    const clauses = line.split(/(?<=[.!?])\s+/);
    for (const clause of clauses) {
      if (!METRIC_TOKEN_REGEX.test(clause)) continue;

      const words = clause
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(Boolean);

      if (words.some((w) => ACTION_VERB_SET.has(w))) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Pure deterministic ATS checks computed strictly from normalized extracted resume text.
 */
export function computeAtsChecks(normalizedText) {
  const safeText = typeof normalizedText === 'string' ? normalizedText : '';
  const words = countWords(safeText);

  return {
    hasContactInfo: hasContactInfoInText(safeText),
    hasSkillsSection: hasSkillsSectionHeading(safeText),
    hasEducation: hasEducationHeading(safeText),
    hasExperienceOrProjects: hasExperienceOrProjectsHeading(safeText),
    lengthAssessment: assessResumeLength(words),
    hasQuantifiedAchievements: hasQuantifiedAchievementsInText(safeText),
  };
}
