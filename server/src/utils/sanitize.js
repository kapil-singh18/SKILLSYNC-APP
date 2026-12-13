/**
 * Strips ASCII control characters and HTML tags from user-supplied text,
 * collapses excessive whitespace, and trims leading/trailing spaces.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function sanitizeText(value) {
  if (typeof value !== 'string') return '';
  return value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strips control characters and HTML tags while preserving intentional line breaks
 * for longer multi-line fields like bio and mentor statement.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function sanitizeMultilineText(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Sanitizes chat messages as strict PLAIN TEXT: preserves literal characters
 * (including angle brackets / HTML syntax), strips ASCII control characters,
 * normalizes line endings, collapses more than 3 consecutive blank lines, and trims.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function sanitizePlainMessageText(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\t/g, ' ')
    .replace(/\n(?:[ \t]*\n){4,}/g, '\n\n\n\n')
    .trim();
}

/**
 * Builds a single-line plain-text preview (up to 120 chars) for conversation summaries.
 *
 * @param {string} plainText
 * @param {number} maxLen
 * @returns {string}
 */
export function buildPlainMessagePreview(plainText, maxLen = 120) {
  if (typeof plainText !== 'string') return '';
  return plainText.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

/**
 * Produces a deterministic lowercase slug for skill matching and deduplication.
 *
 * @param {unknown} name
 * @returns {string}
 */
export function slugifySkill(name) {
  const cleaned = sanitizeText(name)
    .toLowerCase()
    .replace(/\+/g, ' plus ')
    .replace(/#/g, ' sharp ')
    .replace(/&/g, ' and ')
    .replace(/\.([a-z0-9]+)/g, '$1')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned;
}

/**
 * Validates an IANA timezone identifier using the runtime Intl API.
 *
 * @param {string} tz
 * @returns {boolean}
 */
export function isValidIanaTimezone(tz) {
  if (!tz || typeof tz !== 'string') return false;
  const trimmed = tz.trim();
  if (!trimmed) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

/**
 * Parses and validates an HTTPS URL, returning the parsed URL or null.
 *
 * @param {string} value
 * @returns {URL | null}
 */
export function parseHttpsUrl(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (!parsed.hostname) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isValidGithubUrl(value) {
  if (value === '') return true;
  const parsed = parseHttpsUrl(value);
  if (!parsed) return false;
  const host = parsed.hostname.toLowerCase();
  return host === 'github.com' || host === 'www.github.com';
}

export function isValidLinkedinUrl(value) {
  if (value === '') return true;
  const parsed = parseHttpsUrl(value);
  if (!parsed) return false;
  const host = parsed.hostname.toLowerCase();
  if (host !== 'linkedin.com' && host !== 'www.linkedin.com') {
    return false;
  }
  return /^\/in\/[^/]+/i.test(parsed.pathname);
}

export function isValidPortfolioUrl(value) {
  if (value === '') return true;
  return parseHttpsUrl(value) !== null;
}

/**
 * Deduplicates string arrays case-insensitively while preserving first occurrence order.
 *
 * @param {string[]} items
 * @returns {string[]}
 */
export function dedupeStrings(items) {
  const seen = new Set();
  const result = [];
  for (const raw of items) {
    const cleaned = sanitizeText(raw);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(cleaned);
    }
  }
  return result;
}

export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
