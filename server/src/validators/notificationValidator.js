import mongoose from 'mongoose';
import { z } from 'zod';
import {
  NOTIFICATION_DEFAULT_LIMIT,
  NOTIFICATION_MAX_LIMIT,
} from '../config/notifications.js';

const objectIdSchema = z
  .string()
  .trim()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), {
    message: 'Invalid identifier format.',
  });

export const listNotificationsSchema = z.object({
  query: z
    .object({
      cursor: objectIdSchema.optional(),
      limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(NOTIFICATION_MAX_LIMIT)
        .default(NOTIFICATION_DEFAULT_LIMIT),
      unread: z
        .enum(['true', 'false'])
        .optional()
        .transform((val) => val === 'true'),
    })
    .strict(),
});

export const notificationIdParamsSchema = z.object({
  params: z
    .object({
      id: objectIdSchema,
    })
    .strict(),
});

export const deleteReadNotificationsSchema = z.object({
  query: z
    .object({
      read: z.literal('true'),
    })
    .strict(),
});

const inAppEmailToggleSchema = z
  .object({
    inApp: z.boolean().optional(),
    email: z.boolean().optional(),
  })
  .strict();

const emailOnlyToggleSchema = z
  .object({
    email: z.boolean().optional(),
  })
  .strict();

export const updatePreferencesSchema = z.object({
  body: z
    .object({
      emailEnabled: z.boolean().optional(),
      categories: z
        .object({
          connections: inAppEmailToggleSchema.optional(),
          learning: inAppEmailToggleSchema.optional(),
          applications: inAppEmailToggleSchema.optional(),
          sessions: inAppEmailToggleSchema.optional(),
          messages: emailOnlyToggleSchema.optional(),
          system: inAppEmailToggleSchema.optional(),
        })
        .strict()
        .optional(),
    })
    .strict()
    .refine(
      (data) =>
        typeof data.emailEnabled === 'boolean' ||
        (data.categories && Object.keys(data.categories).length > 0),
      {
        message: 'Provide at least one preference setting to update.',
      },
    ),
});

export const unsubscribeBodySchema = z.object({
  body: z
    .object({
      token: z.string().trim().min(10, 'Unsubscribe token is required.').max(500),
    })
    .strict(),
});
