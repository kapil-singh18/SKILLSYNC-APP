import { z } from 'zod';
import {
  OPPORTUNITY_APPLICATION_STATUSES,
  TRACKED_APPLICATION_STATUSES,
} from '../config/opportunities.js';
import {
  parseHttpsUrl,
  sanitizeMultilineText,
  sanitizeText,
} from '../utils/sanitize.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const objectIdString = z
  .string()
  .trim()
  .regex(OBJECT_ID_REGEX, 'Invalid identifier format.');

const optionalHttpsRedirectUrl = z.preprocess(
  (v) => (typeof v === 'string' ? v.trim() : v),
  z
    .string()
    .max(2048, 'URL cannot exceed 2048 characters.')
    .refine((val) => val === '' || parseHttpsUrl(val) !== null, {
      message: 'Redirect URL must be a valid https:// link.',
    })
    .optional(),
);

const optionalActionDate = z.preprocess((v) => {
  if (v === undefined) return undefined;
  if (v === '' || v === null) return null;
  return v;
}, z
  .union([
    z.null(),
    z
      .string()
      .trim()
      .refine((val) => !Number.isNaN(new Date(val).getTime()), {
        message: 'Invalid date format.',
      }),
  ])
  .optional());

export const listApplicationsSchema = z.object({
  query: z
    .object({
      kind: z.enum(['tracked', 'opportunity'], {
        errorMap: () => ({ message: 'Kind must be tracked or opportunity.' }),
      }),
      status: z.preprocess(
        (v) => (typeof v === 'string' ? v.trim().toLowerCase() : v),
        z.string().max(40).default(''),
      ),
      page: z.coerce.number().int().min(1).max(100).default(1),
    })
    .strict()
    .superRefine((data, ctx) => {
      if (!data.status) return;
      const allowed =
        data.kind === 'tracked'
          ? TRACKED_APPLICATION_STATUSES
          : OPPORTUNITY_APPLICATION_STATUSES;
      if (!allowed.includes(data.status)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['status'],
          message: `Invalid ${data.kind} application status filter.`,
        });
      }
    }),
});

export const applicationIdParamsSchema = z.object({
  params: z
    .object({
      id: objectIdString,
    })
    .strict(),
});

export const opportunityIdParamSchema = z.object({
  params: z
    .object({
      id: objectIdString,
    })
    .strict(),
});

export const createTrackedApplicationSchema = z.object({
  body: z
    .object({
      savedJobId: objectIdString.optional(),
      jobListingId: objectIdString.optional(),
      title: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeText(v) : v),
          z
            .string()
            .min(2, 'Title must be at least 2 characters.')
            .max(160, 'Title cannot exceed 160 characters.'),
        )
        .optional(),
      company: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeText(v) : v),
          z.string().max(120, 'Company cannot exceed 120 characters.'),
        )
        .optional(),
      location: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeText(v) : v),
          z.string().max(120, 'Location cannot exceed 120 characters.'),
        )
        .optional(),
      redirectUrl: optionalHttpsRedirectUrl,
      status: z
        .enum(TRACKED_APPLICATION_STATUSES)
        .default('saved'),
      notes: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeMultilineText(v) : v),
          z.string().max(1000, 'Notes cannot exceed 1000 characters.'),
        )
        .optional(),
      nextActionAt: optionalActionDate,
    })
    .strict()
    .superRefine((data, ctx) => {
      const refCount =
        (data.savedJobId ? 1 : 0) + (data.jobListingId ? 1 : 0);
      if (refCount > 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['savedJobId'],
          message: 'Provide either savedJobId or jobListingId, not both.',
        });
      }
      if (refCount === 0 && !data.title) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['title'],
          message: 'Title is required for a manual tracked application.',
        });
      }
    }),
});

export const updateTrackedApplicationSchema = z.object({
  params: z
    .object({
      id: objectIdString,
    })
    .strict(),
  body: z
    .object({
      status: z.enum(TRACKED_APPLICATION_STATUSES).optional(),
      notes: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeMultilineText(v) : v),
          z.string().max(1000, 'Notes cannot exceed 1000 characters.'),
        )
        .optional(),
      nextActionAt: optionalActionDate,
    })
    .strict()
    .refine(
      (data) =>
        data.status !== undefined ||
        data.notes !== undefined ||
        data.nextActionAt !== undefined,
      {
        message: 'Provide at least one field to update.',
      },
    ),
});

export const applyToOpportunitySchema = z.object({
  params: z
    .object({
      id: objectIdString,
    })
    .strict(),
  body: z
    .object({
      coverNote: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeMultilineText(v) : v),
          z.string().max(1000, 'Cover note cannot exceed 1000 characters.'),
        )
        .default(''),
      resumeId: z
        .union([objectIdString, z.null()])
        .optional()
        .default(null),
    })
    .strict(),
});

export const listOpportunityApplicantsSchema = z.object({
  params: z
    .object({
      id: objectIdString,
    })
    .strict(),
  query: z
    .object({
      status: z.preprocess(
        (v) => (typeof v === 'string' ? v.trim().toLowerCase() : v),
        z.enum(['', ...OPPORTUNITY_APPLICATION_STATUSES]).default(''),
      ),
      page: z.coerce.number().int().min(1).max(100).default(1),
    })
    .strict(),
});

export const updateApplicationStatusSchema = z.object({
  params: z
    .object({
      id: objectIdString,
    })
    .strict(),
  body: z
    .object({
      status: z.enum(OPPORTUNITY_APPLICATION_STATUSES),
      note: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeMultilineText(v) : v),
          z.string().max(1000, 'Note cannot exceed 1000 characters.'),
        )
        .optional(),
    })
    .strict(),
});

export const updatePosterNotesSchema = z.object({
  params: z
    .object({
      id: objectIdString,
    })
    .strict(),
  body: z
    .object({
      posterNotes: z.preprocess(
        (v) => (typeof v === 'string' ? sanitizeMultilineText(v) : v),
        z.string().max(1000, 'Poster notes cannot exceed 1000 characters.'),
      ),
    })
    .strict(),
});
