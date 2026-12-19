import { z } from 'zod';
import {
  SEARCH_LIMIT_DEFAULT,
  SEARCH_LIMIT_MAX,
  SEARCH_QUERY_MAX,
  SEARCH_QUERY_MIN,
  SEARCH_TYPES,
} from '../config/search.js';
import { sanitizeText } from '../utils/sanitize.js';

const TYPE_SET = new Set(SEARCH_TYPES);

export const globalSearchSchema = z.object({
  query: z
    .object({
      q: z
        .string({ required_error: 'Search query is required' })
        .transform((val) => sanitizeText(val))
        .refine(
          (val) => val.length >= SEARCH_QUERY_MIN && val.length <= SEARCH_QUERY_MAX,
          `Search query must be between ${SEARCH_QUERY_MIN} and ${SEARCH_QUERY_MAX} characters`,
        ),
      types: z
        .string()
        .optional()
        .transform((val) => {
          if (!val || !val.trim()) return [...SEARCH_TYPES];
          const parts = val
            .split(',')
            .map((p) => sanitizeText(p).toLowerCase())
            .filter(Boolean);
          return Array.from(new Set(parts));
        })
        .refine(
          (arr) => arr.length > 0 && arr.every((t) => TYPE_SET.has(t)),
          `types must be a comma-separated subset of: ${SEARCH_TYPES.join(', ')}`,
        ),
      limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(SEARCH_LIMIT_MAX)
        .optional()
        .default(SEARCH_LIMIT_DEFAULT),
    })
    .strict(),
});
