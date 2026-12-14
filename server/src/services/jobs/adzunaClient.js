import config from '../../config/env.js';
import {
  ADZUNA_API_BASE_URL,
  JOB_SEARCH_MAX_PAGE,
  JOB_SEARCH_RESULTS_PER_PAGE,
  SUPPORTED_COUNTRY_CODES,
  SUPPORTED_JOB_COUNTRIES,
} from '../../config/jobs.js';
import logger from '../../config/logger.js';
import AppError from '../../utils/AppError.js';
import { sanitizeText } from '../../utils/sanitize.js';

const MAX_RETRIES = 2;

const NAMED_HTML_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '-',
  mdash: '-',
  rsquo: "'",
  lsquo: "'",
  rdquo: '"',
  ldquo: '"',
  hellip: '...',
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status) {
  return status === 429 || (status >= 500 && status <= 599);
}

/**
 * Strips Adzuna credentials from arbitrary strings or URLs before logging/errors.
 *
 * @param {unknown} value
 * @param {string} [appId]
 * @param {string} [appKey]
 * @returns {string}
 */
export function redactAdzunaSecrets(value, appId = '', appKey = '') {
  let str = typeof value === 'string' ? value : String(value || '');
  str = str
    .replace(/([?&])app_id=[^&\s]*/gi, '$1app_id=[REDACTED]')
    .replace(/([?&])app_key=[^&\s]*/gi, '$1app_key=[REDACTED]');
  if (appId) {
    str = str.split(appId).join('[REDACTED]');
  }
  if (appKey) {
    str = str.split(appKey).join('[REDACTED]');
  }
  return str;
}

/**
 * Decodes common HTML entities and strips tags from Adzuna text fields.
 *
 * @param {unknown} raw
 * @returns {string}
 */
export function stripAdzunaHtml(raw) {
  if (typeof raw !== 'string') return '';
  const withSpaces = raw
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(?:p|div|li|h[1-6])>/gi, ' ');
  const stripped = sanitizeText(withSpaces);
  return stripped
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity) => {
      const lower = entity.toLowerCase();
      if (lower.startsWith('#x')) {
        const code = Number.parseInt(lower.slice(2), 16);
        return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : ' ';
      }
      if (lower.startsWith('#')) {
        const code = Number.parseInt(lower.slice(1), 10);
        return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : ' ';
      }
      return NAMED_HTML_ENTITIES[lower] ?? match;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Validates that an external job redirect URL uses HTTPS and has no embedded credentials.
 *
 * @param {unknown} rawUrl
 * @returns {string | null}
 */
export function validateHttpsRedirectUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (!parsed.hostname) return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function clampString(value, maxLen) {
  const cleaned = stripAdzunaHtml(value);
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen).trim() : cleaned;
}

function parseFiniteSalary(val) {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num);
}

function parsePostedAt(rawDate) {
  if (!rawDate) return null;
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

/**
 * Normalizes a single Adzuna result object and drops malformed or insecure entries.
 *
 * @param {unknown} item
 * @param {string} country
 * @returns {object | null}
 */
export function normalizeAdzunaResult(item, country) {
  if (!item || typeof item !== 'object') return null;

  const rawId = item.id !== undefined && item.id !== null ? String(item.id).trim() : '';
  const externalId = sanitizeText(rawId).slice(0, 120);
  const title = clampString(item.title, 160);
  const redirectUrl = validateHttpsRedirectUrl(item.redirect_url);

  if (!externalId || !title || !redirectUrl) {
    return null;
  }

  const company = clampString(item.company?.display_name || '', 120);
  const location = clampString(item.location?.display_name || '', 120);
  const snippet = clampString(item.description || '', 1500);
  const category = clampString(item.category?.label || '', 80);
  const contractType = clampString(item.contract_type || '', 40);
  const contractTime = clampString(item.contract_time || '', 40);

  let salaryMin = parseFiniteSalary(item.salary_min);
  let salaryMax = parseFiniteSalary(item.salary_max);
  if (salaryMin !== null && salaryMax !== null && salaryMin > salaryMax) {
    const tmp = salaryMin;
    salaryMin = salaryMax;
    salaryMax = tmp;
  }

  const salaryIsPredicted =
    item.salary_is_predicted === true ||
    item.salary_is_predicted === 1 ||
    String(item.salary_is_predicted || '').trim() === '1';

  const countryInfo = SUPPORTED_JOB_COUNTRIES[country];
  const currency = countryInfo?.currency || '';

  return {
    source: 'adzuna',
    externalId,
    country,
    title,
    company,
    location,
    snippet,
    category,
    contractType,
    contractTime,
    salaryMin,
    salaryMax,
    salaryIsPredicted,
    currency,
    redirectUrl,
    postedAt: parsePostedAt(item.created),
  };
}

/**
 * Creates a server-side Adzuna REST client.
 */
export function createAdzunaClient({
  appId = config.ADZUNA_APP_ID,
  appKey = config.ADZUNA_APP_KEY,
  timeoutMs = config.ADZUNA_TIMEOUT_MS,
  fetchImpl = globalThis.fetch,
  retryBaseDelayMs = 300,
} = {}) {
  function isConfigured() {
    return Boolean(appId && appKey);
  }

  function ensureConfigured() {
    if (!isConfigured()) {
      throw new AppError(
        'Live job search is not configured on this server. Set ADZUNA_APP_ID and ADZUNA_APP_KEY.',
        503,
        'SERVICE_NOT_CONFIGURED',
      );
    }
  }

  async function search({
    country = config.ADZUNA_DEFAULT_COUNTRY,
    page = 1,
    what = '',
    where = '',
    sort = 'relevance',
    contract = '',
    resultsPerPage = JOB_SEARCH_RESULTS_PER_PAGE,
  } = {}) {
    ensureConfigured();

    const normalizedCountry = String(country || '')
      .trim()
      .toLowerCase();
    if (!SUPPORTED_COUNTRY_CODES.includes(normalizedCountry)) {
      throw new AppError(
        `Unsupported job search country: ${normalizedCountry || 'unknown'}.`,
        422,
        'VALIDATION_ERROR',
      );
    }

    const safePage = Math.min(
      JOB_SEARCH_MAX_PAGE,
      Math.max(1, Number.parseInt(String(page || 1), 10) || 1),
    );
    const safePerPage = Math.min(
      JOB_SEARCH_RESULTS_PER_PAGE,
      Math.max(1, Number.parseInt(String(resultsPerPage || 20), 10) || 20),
    );

    const url = new URL(
      `${ADZUNA_API_BASE_URL}/${encodeURIComponent(normalizedCountry)}/search/${safePage}`,
    );
    url.searchParams.set('app_id', appId);
    url.searchParams.set('app_key', appKey);
    url.searchParams.set('results_per_page', String(safePerPage));

    const cleanWhat = sanitizeText(what).slice(0, 120);
    if (cleanWhat) {
      url.searchParams.set('what', cleanWhat);
    }

    const cleanWhere = sanitizeText(where).slice(0, 80);
    if (cleanWhere) {
      url.searchParams.set('where', cleanWhere);
    }

    if (sort === 'date') {
      url.searchParams.set('sort_by', 'date');
    } else if (sort === 'relevance') {
      url.searchParams.set('sort_by', 'relevance');
    }

    if (contract === 'full_time') {
      url.searchParams.set('full_time', '1');
    } else if (contract === 'part_time') {
      url.searchParams.set('part_time', '1');
    } else if (contract === 'contract') {
      url.searchParams.set('contract', '1');
    } else if (contract === 'permanent') {
      url.searchParams.set('permanent', '1');
    }

    const startedAt = Date.now();
    let lastStatus = null;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      const attemptsMade = attempt + 1;
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetchImpl(url.toString(), {
          method: 'GET',
          headers: {
            Accept: 'application/json',
          },
          signal: controller.signal,
        });

        clearTimeout(timeoutHandle);
        lastStatus = response.status;

        if (!response.ok) {
          if (isRetryableStatus(response.status) && attempt < MAX_RETRIES) {
            await sleep(retryBaseDelayMs * 2 ** attempt);
            continue;
          }

          logger.warn(
            {
              country: normalizedCountry,
              page: safePage,
              latencyMs: Date.now() - startedAt,
              outcome: 'http_error',
              statusCode: response.status,
              attempts: attemptsMade,
            },
            'Adzuna job search request failed',
          );

          if (response.status === 429) {
            throw new AppError(
              'Job search provider rate limit reached. Please try again shortly.',
              429,
              'JOBS_RATE_LIMITED',
            );
          }

          throw new AppError(
            'Job search provider is temporarily unavailable. Please try again shortly.',
            503,
            'JOBS_UNAVAILABLE',
          );
        }

        let payload;
        try {
          payload = await response.json();
        } catch {
          logger.warn(
            {
              country: normalizedCountry,
              page: safePage,
              latencyMs: Date.now() - startedAt,
              outcome: 'invalid_json',
              statusCode: response.status,
              attempts: attemptsMade,
            },
            'Adzuna returned invalid JSON',
          );
          throw new AppError(
            'Job search provider returned an unexpected response.',
            502,
            'JOBS_BAD_RESPONSE',
          );
        }

        if (!payload || !Array.isArray(payload.results)) {
          logger.warn(
            {
              country: normalizedCountry,
              page: safePage,
              latencyMs: Date.now() - startedAt,
              outcome: 'unexpected_shape',
              statusCode: response.status,
              attempts: attemptsMade,
            },
            'Adzuna response missing results array',
          );
          throw new AppError(
            'Job search provider returned an unexpected response format.',
            502,
            'JOBS_BAD_RESPONSE',
          );
        }

        const results = [];
        const seenIds = new Set();
        for (const item of payload.results) {
          const normalized = normalizeAdzunaResult(item, normalizedCountry);
          if (!normalized || seenIds.has(normalized.externalId)) continue;
          seenIds.add(normalized.externalId);
          results.push(normalized);
        }

        const total =
          Number.isFinite(Number(payload.count)) && Number(payload.count) >= 0
            ? Math.round(Number(payload.count))
            : results.length;

        logger.info(
          {
            country: normalizedCountry,
            page: safePage,
            latencyMs: Date.now() - startedAt,
            outcome: 'success',
            statusCode: response.status,
            attempts: attemptsMade,
            returnedCount: results.length,
          },
          'Adzuna job search succeeded',
        );

        return {
          results,
          total,
          country: normalizedCountry,
          page: safePage,
        };
      } catch (err) {
        clearTimeout(timeoutHandle);

        if (err instanceof AppError) {
          throw err;
        }

        if (attempt < MAX_RETRIES) {
          await sleep(retryBaseDelayMs * 2 ** attempt);
          continue;
        }

        const isTimeout = err?.name === 'AbortError';
        const safeErrMsg = redactAdzunaSecrets(
          err?.message || 'Network error',
          appId,
          appKey,
        );

        logger.warn(
          {
            country: normalizedCountry,
            page: safePage,
            latencyMs: Date.now() - startedAt,
            outcome: isTimeout ? 'timeout' : 'network_error',
            statusCode: lastStatus,
            attempts: attemptsMade,
            reason: safeErrMsg,
          },
          'Adzuna job search request failed',
        );

        throw new AppError(
          isTimeout
            ? 'Job search timed out. Please try again shortly.'
            : 'Job search provider is temporarily unavailable. Please try again shortly.',
          503,
          'JOBS_UNAVAILABLE',
        );
      }
    }

    throw new AppError(
      'Job search provider is temporarily unavailable. Please try again shortly.',
      503,
      'JOBS_UNAVAILABLE',
    );
  }

  return {
    isConfigured,
    ensureConfigured,
    search,
  };
}

const defaultAdzunaClient = createAdzunaClient();

export default defaultAdzunaClient;
