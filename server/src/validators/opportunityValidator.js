import { z } from 'zod';
import {
  OPPORTUNITY_EXPERIENCE_LEVELS,
  OPPORTUNITY_MAX_OPENINGS,
  OPPORTUNITY_MAX_SKILLS,
  OPPORTUNITY_REPORT_REASONS,
  OPPORTUNITY_TYPES,
  OPPORTUNITY_WORK_MODES,
} from '../config/opportunities.js';
import { sanitizeMultilineText, sanitizeText } from '../utils/sanitize.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const objectIdParam = z
  .string()
  .trim()
  .regex(OBJECT_ID_REGEX, 'Invalid opportunity identifier.');

const cleanOptionalShortString = (max, label) =>
  z.preprocess(
    (v) => (typeof v === 'string' ? sanitizeText(v) : v),
    z.string().max(max, `${label} cannot exceed ${max} characters.`).optional(),
  );

const optionalStipend = z.preprocess((v) => {
  if (v === '' || v === undefined) return undefined;
  if (v === null) return null;
  return v;
}, z.coerce.number().min(0, 'Stipend cannot be negative.').max(100000000).nullable().optional());

const optionalCurrency = z.preprocess(
  (v) => {
    if (v === undefined) return undefined;
    if (v === null) return '';
    if (typeof v === 'string') return sanitizeText(v).toUpperCase();
    return v;
  },
  z
    .string()
    .refine((val) => val === '' || /^[A-Z]{3}$/.test(val), {
      message: 'Currency must be a 3-letter ISO code (e.g. USD, INR).',
    })
    .optional(),
);

const optionalFutureDeadline = z.preprocess((v) => {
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
        message: 'Invalid apply deadline date.',
      }),
  ])
  .optional());

export const opportunityIdParamsSchema = z.object({
  params: z
    .object({
      id: objectIdParam,
    })
    .strict(),
});

export const browseOpportunitiesSchema = z.object({
  query: z
    .object({
      q: cleanOptionalShortString(120, 'Search query').default(''),
      type: z.preprocess(
        (v) => (typeof v === 'string' ? v.trim().toLowerCase() : v),
        z.enum(['', ...OPPORTUNITY_TYPES]).default(''),
      ),
      workMode: z.preprocess(
        (v) => (typeof v === 'string' ? v.trim().toLowerCase() : v),
        z.enum(['', ...OPPORTUNITY_WORK_MODES]).default(''),
      ),
      skill: cleanOptionalShortString(60, 'Skill filter').default(''),
      location: cleanOptionalShortString(120, 'Location filter').default(''),
      page: z.coerce.number().int().min(1).max(100).default(1),
    })
    .strict(),
});

export const createOpportunitySchema = z.object({
  body: z
    .object({
      title: z.preprocess(
        (v) => (typeof v === 'string' ? sanitizeText(v) : v),
        z
          .string()
          .min(5, 'Title must be at least 5 characters.')
          .max(120, 'Title cannot exceed 120 characters.'),
      ),
      organization: cleanOptionalShortString(120, 'Organization').default(''),
      description: z.preprocess(
        (v) => (typeof v === 'string' ? sanitizeMultilineText(v) : v),
        z
          .string()
          .min(20, 'Description must be at least 20 characters.')
          .max(4000, 'Description cannot exceed 4000 characters.'),
      ),
      type: z.enum(OPPORTUNITY_TYPES, {
        errorMap: () => ({ message: 'Invalid opportunity type.' }),
      }),
      workMode: z.enum(OPPORTUNITY_WORK_MODES, {
        errorMap: () => ({ message: 'Work mode must be remote, hybrid, or onsite.' }),
      }),
      location: cleanOptionalShortString(120, 'Location').default(''),
      requiredSkills: z
        .array(
          z.preprocess(
            (v) => (typeof v === 'string' ? sanitizeText(v) : v),
            z
              .string()
              .min(1, 'Skill cannot be empty.')
              .max(40, 'Skill name cannot exceed 40 characters.'),
          ),
        )
        .max(
          OPPORTUNITY_MAX_SKILLS,
          `You can specify up to ${OPPORTUNITY_MAX_SKILLS} required skills.`,
        )
        .default([]),
      experienceLevel: z.enum(OPPORTUNITY_EXPERIENCE_LEVELS, {
        errorMap: () => ({
          message: 'Experience level must be student, entry, mid, or senior.',
        }),
      }),
      stipendMin: optionalStipend,
      stipendMax: optionalStipend,
      currency: optionalCurrency.default(''),
      applyDeadline: optionalFutureDeadline,
      openings: z.coerce
        .number()
        .int('Openings must be a whole number.')
        .min(1, 'Openings must be at least 1.')
        .max(OPPORTUNITY_MAX_OPENINGS, `Openings cannot exceed ${OPPORTUNITY_MAX_OPENINGS}.`)
        .default(1),
      status: z.enum(['draft', 'open']).default('open'),
    })
    .strict()
    .superRefine((data, ctx) => {
      if (data.workMode !== 'remote' && !data.location) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['location'],
          message: 'Location is required for hybrid and onsite opportunities.',
        });
      }
      if (
        typeof data.stipendMin === 'number' &&
        typeof data.stipendMax === 'number' &&
        data.stipendMax < data.stipendMin
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['stipendMax'],
          message: 'Maximum stipend must be greater than or equal to minimum stipend.',
        });
      }
      if (data.applyDeadline) {
        const dt = new Date(data.applyDeadline);
        if (dt.getTime() <= Date.now()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['applyDeadline'],
            message: 'Apply deadline must be in the future.',
          });
        }
      }
    }),
});

export const updateOpportunitySchema = z.object({
  params: z
    .object({
      id: objectIdParam,
    })
    .strict(),
  body: z
    .object({
      version: z.coerce.number().int().min(1, 'Version is required.'),
      title: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeText(v) : v),
          z
            .string()
            .min(5, 'Title must be at least 5 characters.')
            .max(120, 'Title cannot exceed 120 characters.'),
        )
        .optional(),
      organization: cleanOptionalShortString(120, 'Organization'),
      description: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeMultilineText(v) : v),
          z
            .string()
            .min(20, 'Description must be at least 20 characters.')
            .max(4000, 'Description cannot exceed 4000 characters.'),
        )
        .optional(),
      type: z.enum(OPPORTUNITY_TYPES).optional(),
      workMode: z.enum(OPPORTUNITY_WORK_MODES).optional(),
      location: cleanOptionalShortString(120, 'Location'),
      requiredSkills: z
        .array(
          z.preprocess(
            (v) => (typeof v === 'string' ? sanitizeText(v) : v),
            z
              .string()
              .min(1, 'Skill cannot be empty.')
              .max(40, 'Skill name cannot exceed 40 characters.'),
          ),
        )
        .max(
          OPPORTUNITY_MAX_SKILLS,
          `You can specify up to ${OPPORTUNITY_MAX_SKILLS} required skills.`,
        )
        .optional(),
      experienceLevel: z.enum(OPPORTUNITY_EXPERIENCE_LEVELS).optional(),
      stipendMin: optionalStipend,
      stipendMax: optionalStipend,
      currency: optionalCurrency,
      applyDeadline: optionalFutureDeadline,
      openings: z.coerce
        .number()
        .int('Openings must be a whole number.')
        .min(1, 'Openings must be at least 1.')
        .max(OPPORTUNITY_MAX_OPENINGS, `Openings cannot exceed ${OPPORTUNITY_MAX_OPENINGS}.`)
        .optional(),
    })
    .strict()
    .superRefine((data, ctx) => {
      if (
        typeof data.stipendMin === 'number' &&
        typeof data.stipendMax === 'number' &&
        data.stipendMax < data.stipendMin
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['stipendMax'],
          message: 'Maximum stipend must be greater than or equal to minimum stipend.',
        });
      }
      if (data.applyDeadline) {
        const dt = new Date(data.applyDeadline);
        if (dt.getTime() <= Date.now()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['applyDeadline'],
            message: 'Apply deadline must be in the future.',
          });
        }
      }
    }),
});

export const updateOpportunityStatusSchema = z.object({
  params: z
    .object({
      id: objectIdParam,
    })
    .strict(),
  body: z
    .object({
      status: z.enum(['open', 'closed', 'filled', 'removed'], {
        errorMap: () => ({
          message: 'Status must be open, closed, filled, or removed.',
        }),
      }),
    })
    .strict(),
});

export const reportOpportunitySchema = z.object({
  params: z
    .object({
      id: objectIdParam,
    })
    .strict(),
  body: z
    .object({
      reason: z.enum(OPPORTUNITY_REPORT_REASONS, {
        errorMap: () => ({
          message: 'Reason must be spam, misleading, inappropriate, or other.',
        }),
      }),
      details: cleanOptionalShortString(300, 'Details').default(''),
    })
    .strict(),
});
