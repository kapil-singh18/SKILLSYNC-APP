import { z } from 'zod';
import { ASSESSMENT_QUESTION_COUNT } from '../config/assessments.js';
import { SKILL_LEVELS } from '../models/User.js';
import { sanitizeText } from '../utils/sanitize.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const answerItemSchema = z
  .object({
    questionIndex: z
      .number({ invalid_type_error: 'questionIndex must be a number' })
      .int()
      .min(0)
      .max(ASSESSMENT_QUESTION_COUNT - 1),
    selectedDisplayIndex: z
      .number({ invalid_type_error: 'selectedDisplayIndex must be a number' })
      .int()
      .min(0)
      .max(3),
  })
  .strict();

export const startAssessmentSchema = z.object({
  body: z
    .object({
      skillKey: z
        .string({ required_error: 'skillKey is required' })
        .trim()
        .min(1, 'skillKey is required')
        .max(60, 'skillKey cannot exceed 60 characters'),
      level: z.enum(SKILL_LEVELS, {
        errorMap: () => ({
          message: 'Level must be beginner, intermediate, or advanced',
        }),
      }),
    })
    .strict(),
});

export const attemptIdParamsSchema = z.object({
  params: z.object({
    id: z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid attempt identifier'),
  }),
});

export const saveAnswersSchema = z.object({
  params: z.object({
    id: z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid attempt identifier'),
  }),
  body: z
    .object({
      answers: z
        .array(answerItemSchema)
        .max(ASSESSMENT_QUESTION_COUNT, 'Too many answers provided'),
    })
    .strict(),
});

export const submitAttemptSchema = z.object({
  params: z.object({
    id: z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid attempt identifier'),
  }),
  body: z
    .object({
      answers: z
        .array(answerItemSchema)
        .max(ASSESSMENT_QUESTION_COUNT, 'Too many answers provided')
        .optional(),
    })
    .strict()
    .optional(),
});

export const listAttemptsSchema = z.object({
  query: z
    .object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(10),
    })
    .strict(),
});

export const reportQuestionSchema = z.object({
  params: z.object({
    id: z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid question identifier'),
  }),
  body: z
    .object({
      reason: z.preprocess(
        (val) => (typeof val === 'string' ? sanitizeText(val) : val),
        z
          .string({ required_error: 'Reason is required' })
          .min(5, 'Reason must be at least 5 characters')
          .max(300, 'Reason cannot exceed 300 characters'),
      ),
    })
    .strict(),
});
