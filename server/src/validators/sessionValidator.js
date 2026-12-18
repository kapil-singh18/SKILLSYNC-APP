import mongoose from 'mongoose';
import { z } from 'zod';
import {
  MAX_DAYS_AHEAD_OPTIONS,
  MEETING_LINK_MAX,
  SESSION_AGENDA_MAX,
  SESSION_CANCEL_REASON_MAX,
  SESSION_LIST_DEFAULT_LIMIT,
  SESSION_LIST_MAX_LIMIT,
  SESSION_MENTOR_NOTE_MAX,
  SESSION_STATUSES,
  SESSION_TOPIC_MAX,
  SESSION_TOPIC_MIN,
} from '../config/sessions.js';
import {
  parseHttpsUrl,
  sanitizeMultilineText,
  sanitizeText,
} from '../utils/sanitize.js';

const objectIdSchema = z
  .string()
  .trim()
  .refine((v) => mongoose.Types.ObjectId.isValid(v), {
    message: 'Invalid identifier format.',
  });

const cleanSingle = (max, { min = 0, label = 'Field' } = {}) =>
  z.preprocess(
    (v) => (typeof v === 'string' ? sanitizeText(v) : v),
    z
      .string({ invalid_type_error: `${label} must be text.` })
      .min(min, `${label} must be at least ${min} characters.`)
      .max(max, `${label} cannot exceed ${max} characters.`),
  );

const cleanMulti = (max, label) =>
  z.preprocess(
    (v) => (typeof v === 'string' ? sanitizeMultilineText(v) : v),
    z
      .string({ invalid_type_error: `${label} must be text.` })
      .max(max, `${label} cannot exceed ${max} characters.`),
  );

export const mentorIdParamsSchema = z.object({
  params: z
    .object({
      mentorId: objectIdSchema,
    })
    .strict(),
});

export const sessionIdParamsSchema = z.object({
  params: z
    .object({
      id: objectIdSchema,
    })
    .strict(),
});

export const slotsQuerySchema = z.object({
  params: z
    .object({
      mentorId: objectIdSchema,
    })
    .strict(),
  query: z
    .object({
      from: z
        .string()
        .trim()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'from must use YYYY-MM-DD format.')
        .optional(),
      days: z.coerce
        .number()
        .int()
        .min(1)
        .max(Math.max(...MAX_DAYS_AHEAD_OPTIONS))
        .optional(),
    })
    .strict(),
});

export const createSessionSchema = z.object({
  body: z
    .object({
      mentorId: objectIdSchema,
      startsAt: z
        .string()
        .trim()
        .refine((v) => !Number.isNaN(Date.parse(v)), {
          message: 'startsAt must be a valid ISO timestamp.',
        }),
      topic: cleanSingle(SESSION_TOPIC_MAX, {
        min: SESSION_TOPIC_MIN,
        label: 'Topic',
      }),
      agenda: cleanMulti(SESSION_AGENDA_MAX, 'Agenda').optional(),
    })
    .strict(),
});

export const listSessionsQuerySchema = z.object({
  query: z
    .object({
      role: z.enum(['learner', 'mentor']).optional(),
      status: z.enum(SESSION_STATUSES).optional(),
      when: z.enum(['upcoming', 'past']).optional(),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(SESSION_LIST_MAX_LIMIT)
        .default(SESSION_LIST_DEFAULT_LIMIT),
    })
    .strict(),
});

export const confirmSessionSchema = z.object({
  params: z
    .object({
      id: objectIdSchema,
    })
    .strict(),
  body: z
    .object({
      meetingLink: z
        .string()
        .trim()
        .max(MEETING_LINK_MAX, `Meeting link cannot exceed ${MEETING_LINK_MAX} characters.`)
        .refine(
          (val) => val === '' || parseHttpsUrl(val) !== null,
          'Meeting link must be a valid https:// URL.',
        )
        .optional(),
    })
    .strict(),
});

export const declineSessionSchema = z.object({
  params: z
    .object({
      id: objectIdSchema,
    })
    .strict(),
  body: z
    .object({
      reason: cleanSingle(SESSION_CANCEL_REASON_MAX, {
        label: 'Decline reason',
      }).optional(),
    })
    .strict(),
});

export const cancelSessionSchema = z.object({
  params: z
    .object({
      id: objectIdSchema,
    })
    .strict(),
  body: z
    .object({
      reason: cleanSingle(SESSION_CANCEL_REASON_MAX, {
        label: 'Cancel reason',
      }).optional(),
    })
    .strict(),
});

export const completeSessionSchema = z.object({
  params: z
    .object({
      id: objectIdSchema,
    })
    .strict(),
  body: z
    .object({
      note: cleanMulti(SESSION_MENTOR_NOTE_MAX, 'Mentor note').optional(),
    })
    .strict(),
});
