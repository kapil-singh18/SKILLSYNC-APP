import { z } from 'zod';
import {
  JOB_CONTRACT_FILTERS,
  JOB_SEARCH_MAX_PAGE,
  JOB_SORT_OPTIONS,
  SUPPORTED_COUNTRY_CODES,
} from '../config/jobs.js';
import { sanitizeText } from '../utils/sanitize.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const optionalCountry = z.preprocess(
  (v) =>
    typeof v === 'string' && v.trim() === ''
      ? undefined
      : typeof v === 'string'
        ? v.trim().toLowerCase()
        : v,
  z
    .string()
    .refine(
      (val) => SUPPORTED_COUNTRY_CODES.includes(val),
      `Country must be one of: ${SUPPORTED_COUNTRY_CODES.join(', ')}`,
    )
    .optional(),
);

const optionalLocation = z.preprocess(
  (v) => (typeof v === 'string' ? sanitizeText(v) : v),
  z.string().max(80, 'Location cannot exceed 80 characters').optional(),
);

export const searchJobsSchema = z.object({
  query: z
    .object({
      q: z.preprocess(
        (v) => (typeof v === 'string' ? sanitizeText(v) : v),
        z.string().max(120, 'Search query cannot exceed 120 characters').default(''),
      ),
      country: optionalCountry,
      location: optionalLocation,
      page: z.coerce
        .number()
        .int('Page must be an integer')
        .min(1, 'Page must be at least 1')
        .max(JOB_SEARCH_MAX_PAGE, `Page cannot exceed ${JOB_SEARCH_MAX_PAGE}`)
        .default(1),
      sort: z
        .enum(JOB_SORT_OPTIONS, {
          errorMap: () => ({
            message: 'Sort must be relevance or date',
          }),
        })
        .default('relevance'),
      contract: z.preprocess(
        (v) => (typeof v === 'string' ? v.trim().toLowerCase() : v),
        z
          .enum(['', ...JOB_CONTRACT_FILTERS], {
            errorMap: () => ({
              message:
                'Contract filter must be full_time, part_time, contract, or permanent',
            }),
          })
          .default(''),
      ),
    })
    .strict(),
});

export const suggestedJobsSchema = z.object({
  query: z
    .object({
      country: optionalCountry,
      location: optionalLocation,
      cacheOnly: z.preprocess((v) => {
        if (v === true || v === 'true' || v === '1') return true;
        if (v === false || v === 'false' || v === '0' || v === undefined) return false;
        return v;
      }, z.boolean().default(false)),
    })
    .strict(),
});

export const jobIdParamsSchema = z.object({
  params: z.object({
    id: z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid job identifier'),
  }),
});

export const listSavedJobsSchema = z.object({
  query: z
    .object({
      page: z.coerce.number().int().min(1).max(100).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(20),
    })
    .strict(),
});

export const saveJobSchema = z.object({
  body: z
    .object({
      jobId: z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid job identifier'),
    })
    .strict(),
});

export const savedIdParamsSchema = z.object({
  params: z.object({
    savedId: z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid saved job identifier'),
  }),
});

export const updateJobPreferencesSchema = z.object({
  body: z
    .object({
      country: optionalCountry,
      location: optionalLocation,
      roles: z
        .array(
          z.preprocess(
            (v) => (typeof v === 'string' ? sanitizeText(v) : v),
            z
              .string()
              .min(1, 'Role cannot be empty')
              .max(60, 'Role cannot exceed 60 characters'),
          ),
        )
        .max(5, 'You can save up to 5 preferred roles')
        .optional(),
    })
    .strict()
    .refine(
      (data) =>
        data.country !== undefined ||
        data.location !== undefined ||
        data.roles !== undefined,
      {
        message: 'Provide at least one preference field to update',
      },
    ),
});
