import { z } from 'zod';
import { RESUME_IMPORT_MAX_KEYS } from '../config/resumes.js';
import { SKILL_LEVELS } from '../models/User.js';
import { sanitizeText } from '../utils/sanitize.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const uploadResumeSchema = z.object({
  body: z.preprocess(
    (v) => (v && typeof v === 'object' ? { ...v } : {}),
    z
      .object({
        label: z.preprocess(
          (v) => (typeof v === 'string' ? sanitizeText(v) : v),
          z
            .string()
            .min(1, 'Label cannot be empty')
            .max(80, 'Label cannot exceed 80 characters')
            .optional(),
        ),
      })
      .strict(),
  ),
});

export const resumeIdParamsSchema = z.object({
  params: z.object({
    id: z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid resume identifier'),
  }),
});

export const updateResumeSchema = z.object({
  params: z.object({
    id: z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid resume identifier'),
  }),
  body: z
    .object({
      label: z.preprocess(
        (v) => (typeof v === 'string' ? sanitizeText(v) : v),
        z
          .string()
          .min(1, 'Label cannot be empty')
          .max(80, 'Label cannot exceed 80 characters')
          .optional(),
      ),
      isPrimary: z.boolean().optional(),
    })
    .strict()
    .refine(
      (data) => data.label !== undefined || data.isPrimary !== undefined,
      {
        message: 'Provide at least one field to update (label or isPrimary)',
      },
    ),
});

export const importResumeSkillsSchema = z.object({
  params: z.object({
    id: z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid resume identifier'),
  }),
  body: z
    .object({
      keys: z
        .array(
          z
            .string()
            .trim()
            .min(1, 'Skill key cannot be empty')
            .max(60, 'Skill key cannot exceed 60 characters'),
        )
        .min(1, 'Select at least 1 skill to import')
        .max(
          RESUME_IMPORT_MAX_KEYS,
          `You can import up to ${RESUME_IMPORT_MAX_KEYS} skills at once`,
        ),
      levels: z
        .record(
          z.string().trim().min(1).max(60),
          z.enum(SKILL_LEVELS, {
            errorMap: () => ({
              message: 'Skill level must be beginner, intermediate, or advanced',
            }),
          }),
        )
        .optional(),
    })
    .strict(),
});
