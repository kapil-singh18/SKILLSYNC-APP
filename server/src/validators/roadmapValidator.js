import { z } from 'zod';
import {
  ROADMAP_LEVELS,
  ROADMAP_MAX_DURATION_WEEKS,
  ROADMAP_MAX_WEEKLY_HOURS,
  ROADMAP_MIN_DURATION_WEEKS,
  ROADMAP_MIN_WEEKLY_HOURS,
  ROADMAP_MUTABLE_STATUSES,
  ROADMAP_STATUSES,
} from '../config/roadmaps.js';
import { sanitizeText } from '../utils/sanitize.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const generateRoadmapSchema = z.object({
  body: z
    .object({
      goal: z.preprocess(
        (v) => (typeof v === 'string' ? sanitizeText(v) : v),
        z
          .string({ required_error: 'Learning goal is required' })
          .min(3, 'Learning goal must be at least 3 characters')
          .max(120, 'Learning goal cannot exceed 120 characters'),
      ),
      startingLevel: z.enum(ROADMAP_LEVELS, {
        errorMap: () => ({
          message: 'Starting level must be beginner, intermediate, or advanced',
        }),
      }),
      weeklyHours: z
        .number({ invalid_type_error: 'Weekly hours must be a number' })
        .int('Weekly hours must be a whole number')
        .min(ROADMAP_MIN_WEEKLY_HOURS)
        .max(ROADMAP_MAX_WEEKLY_HOURS),
      durationWeeks: z
        .number({ invalid_type_error: 'Duration weeks must be a number' })
        .int('Duration weeks must be a whole number')
        .min(ROADMAP_MIN_DURATION_WEEKS)
        .max(ROADMAP_MAX_DURATION_WEEKS),
    })
    .strict(),
});

export const listRoadmapsSchema = z.object({
  query: z
    .object({
      status: z.enum(ROADMAP_STATUSES).optional(),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(10),
    })
    .strict(),
});

export const roadmapIdParamsSchema = z.object({
  params: z.object({
    id: z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid roadmap identifier'),
  }),
});

export const toggleStepSchema = z.object({
  params: z.object({
    id: z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid roadmap identifier'),
    stepId: z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid step identifier'),
  }),
  body: z
    .object({
      completed: z.boolean({
        required_error: 'completed must be a boolean',
        invalid_type_error: 'completed must be a boolean',
      }),
    })
    .strict(),
});

export const updateRoadmapStatusSchema = z.object({
  params: z.object({
    id: z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid roadmap identifier'),
  }),
  body: z
    .object({
      status: z.enum(ROADMAP_MUTABLE_STATUSES, {
        errorMap: () => ({
          message: 'Status must be active or archived',
        }),
      }),
    })
    .strict(),
});
