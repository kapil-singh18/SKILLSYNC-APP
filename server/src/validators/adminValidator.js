import mongoose from 'mongoose';
import { z } from 'zod';
import {
  ADMIN_PAGE_LIMIT_DEFAULT,
  ADMIN_PAGE_LIMIT_MAX,
  ADMIN_REASON_MAX,
  ADMIN_REASON_MIN,
  AUDIT_ACTIONS,
} from '../config/admin.js';
import { sanitizeText } from '../utils/sanitize.js';

const objectIdParam = z
  .string()
  .trim()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid identifier');

const reasonField = z
  .string({ required_error: 'Reason is required' })
  .transform((val) => sanitizeText(val))
  .refine(
    (val) => val.length >= ADMIN_REASON_MIN && val.length <= ADMIN_REASON_MAX,
    `Reason must be between ${ADMIN_REASON_MIN} and ${ADMIN_REASON_MAX} characters`,
  );

const pageField = z.coerce.number().int().min(1).optional().default(1);
const limitField = z.coerce
  .number()
  .int()
  .min(1)
  .max(ADMIN_PAGE_LIMIT_MAX)
  .optional()
  .default(ADMIN_PAGE_LIMIT_DEFAULT);

export const adminListUsersSchema = z.object({
  query: z
    .object({
      q: z
        .string()
        .optional()
        .transform((val) => (val ? sanitizeText(val).slice(0, 80) : '')),
      role: z.enum(['learner', 'mentor', 'admin', '']).optional().default(''),
      status: z
        .enum(['active', 'suspended', 'unverified', ''])
        .optional()
        .default(''),
      page: pageField,
      limit: limitField,
    })
    .strict(),
});

export const adminUserIdParamSchema = z.object({
  params: z
    .object({
      id: objectIdParam,
    })
    .strict(),
});

export const adminReasonActionSchema = z.object({
  params: z
    .object({
      id: objectIdParam,
    })
    .strict(),
  body: z
    .object({
      reason: reasonField,
    })
    .strict(),
});

export const adminMentorStatusSchema = z.object({
  params: z
    .object({
      id: objectIdParam,
    })
    .strict(),
  body: z
    .object({
      acceptingMentees: z.literal(false, {
        errorMap: () => ({
          message: 'Admins can only disable mentor mentee intake (acceptingMentees: false)',
        }),
      }),
      reason: reasonField,
    })
    .strict(),
});

export const adminListReportsSchema = z.object({
  query: z
    .object({
      status: z.enum(['open', 'reviewed', 'all']).optional().default('open'),
      page: pageField,
      limit: limitField,
    })
    .strict(),
});

export const adminReportOpportunityParamSchema = z.object({
  params: z
    .object({
      opportunityId: objectIdParam,
    })
    .strict(),
});

export const adminModerateOpportunitySchema = z.object({
  params: z
    .object({
      id: objectIdParam,
    })
    .strict(),
  body: z
    .object({
      action: z.enum(['remove', 'dismiss']),
      reason: reasonField,
    })
    .strict(),
});

export const adminListOpportunitiesSchema = z.object({
  query: z
    .object({
      status: z
        .enum(['draft', 'open', 'closed', 'filled', 'removed', 'all', ''])
        .optional()
        .default('all'),
      q: z
        .string()
        .optional()
        .transform((val) => (val ? sanitizeText(val).slice(0, 80) : '')),
      page: pageField,
      limit: limitField,
    })
    .strict(),
});

export const adminListAuditSchema = z.object({
  query: z
    .object({
      action: z
        .enum([...AUDIT_ACTIONS, ''])
        .optional()
        .default(''),
      targetId: z
        .string()
        .optional()
        .transform((val) => (val ? val.trim() : ''))
        .refine(
          (val) => !val || mongoose.Types.ObjectId.isValid(val),
          'Invalid targetId',
        ),
      actorId: z
        .string()
        .optional()
        .transform((val) => (val ? val.trim() : ''))
        .refine(
          (val) => !val || mongoose.Types.ObjectId.isValid(val),
          'Invalid actorId',
        ),
      page: pageField,
      limit: limitField,
    })
    .strict(),
});
