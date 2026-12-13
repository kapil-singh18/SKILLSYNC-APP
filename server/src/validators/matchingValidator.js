import { z } from 'zod';
import {
  CONNECTION_TYPES,
  DISCOVER_DEFAULT_LIMIT,
  DISCOVER_MAX_LIMIT,
} from '../config/matching.js';
import { sanitizeText } from '../utils/sanitize.js';

const objectIdString = z
  .string({ required_error: 'Identifier is required' })
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

const optionalPositiveInt = (defaultVal, maxVal) =>
  z.preprocess(
    (val) => {
      if (val === undefined || val === '') return defaultVal;
      const num = Number(val);
      return Number.isNaN(num) ? val : num;
    },
    z.number().int().min(1).max(maxVal),
  );

export const discoverMatchesSchema = z.object({
  query: z
    .object({
      type: z.enum(['peer', 'mentor']).default('peer'),
      skill: z.preprocess(
        (v) => (typeof v === 'string' ? sanitizeText(v).slice(0, 60) : ''),
        z.string().max(60),
      ),
      page: optionalPositiveInt(1, 500),
      limit: optionalPositiveInt(DISCOVER_DEFAULT_LIMIT, DISCOVER_MAX_LIMIT),
      insights: z.enum(['true', 'false']).default('true'),
    })
    .strict(),
});

export const targetUserParamsSchema = z.object({
  params: z
    .object({
      userId: objectIdString,
    })
    .strict(),
});

export const connectionIdParamsSchema = z.object({
  params: z
    .object({
      id: objectIdString,
    })
    .strict(),
});

export const createConnectionSchema = z.object({
  body: z
    .object({
      userId: objectIdString,
      type: z.enum(CONNECTION_TYPES, {
        errorMap: () => ({ message: 'Type must be peer or mentorship' }),
      }),
      message: z
        .preprocess(
          (val) => (typeof val === 'string' ? sanitizeText(val) : ''),
          z
            .string()
            .max(300, 'Message cannot exceed 300 characters'),
        )
        .default(''),
    })
    .strict(),
});

export const listConnectionsSchema = z.object({
  query: z
    .object({
      status: z.enum(['accepted']).default('accepted'),
      type: z.enum(CONNECTION_TYPES).optional(),
      page: optionalPositiveInt(1, 500),
      limit: optionalPositiveInt(20, 50),
    })
    .strict(),
});

export const listRequestsSchema = z.object({
  query: z
    .object({
      page: optionalPositiveInt(1, 500),
      limit: optionalPositiveInt(20, 50),
    })
    .strict(),
});
