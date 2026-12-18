import mongoose from 'mongoose';
import { z } from 'zod';
import {
  AVAILABILITY_MAX_MINUTE,
  AVAILABILITY_MAX_RULES,
  AVAILABILITY_MAX_WEEKDAY,
  AVAILABILITY_MIN_WEEKDAY,
  AVAILABILITY_STEP_MINUTES,
  BUFFER_MINUTES_OPTIONS,
  EXCEPTION_NOTE_MAX,
  MAX_DAYS_AHEAD_OPTIONS,
  MAX_SESSIONS_PER_DAY_MAX,
  MAX_SESSIONS_PER_DAY_MIN,
  MEETING_INSTRUCTIONS_MAX,
  MEETING_LINK_MAX,
  MIN_NOTICE_HOURS_OPTIONS,
  SESSION_MINUTES_OPTIONS,
} from '../config/sessions.js';
import { parseHttpsUrl, sanitizeMultilineText, sanitizeText } from '../utils/sanitize.js';

const objectIdSchema = z
  .string()
  .trim()
  .refine((v) => mongoose.Types.ObjectId.isValid(v), {
    message: 'Invalid identifier format.',
  });

const cleanSingle = (max, label) =>
  z.preprocess(
    (v) => (typeof v === 'string' ? sanitizeText(v) : v),
    z
      .string({ invalid_type_error: `${label} must be text.` })
      .max(max, `${label} cannot exceed ${max} characters.`),
  );

const cleanMulti = (max, label) =>
  z.preprocess(
    (v) => (typeof v === 'string' ? sanitizeMultilineText(v) : v),
    z
      .string({ invalid_type_error: `${label} must be text.` })
      .max(max, `${label} cannot exceed ${max} characters.`),
  );

export const updateMentorSettingsSchema = z.object({
  body: z
    .object({
      sessionMinutes: z
        .number()
        .int()
        .refine((v) => SESSION_MINUTES_OPTIONS.includes(v), {
          message: `Session length must be one of ${SESSION_MINUTES_OPTIONS.join(', ')} minutes.`,
        })
        .optional(),
      bufferMinutes: z
        .number()
        .int()
        .refine((v) => BUFFER_MINUTES_OPTIONS.includes(v), {
          message: `Buffer must be one of ${BUFFER_MINUTES_OPTIONS.join(', ')} minutes.`,
        })
        .optional(),
      minNoticeHours: z
        .number()
        .int()
        .refine((v) => MIN_NOTICE_HOURS_OPTIONS.includes(v), {
          message: `Minimum notice must be one of ${MIN_NOTICE_HOURS_OPTIONS.join(', ')} hours.`,
        })
        .optional(),
      maxDaysAhead: z
        .number()
        .int()
        .refine((v) => MAX_DAYS_AHEAD_OPTIONS.includes(v), {
          message: `Booking window must be one of ${MAX_DAYS_AHEAD_OPTIONS.join(', ')} days.`,
        })
        .optional(),
      maxSessionsPerDay: z
        .number()
        .int()
        .min(MAX_SESSIONS_PER_DAY_MIN, `Max sessions per day must be at least ${MAX_SESSIONS_PER_DAY_MIN}.`)
        .max(MAX_SESSIONS_PER_DAY_MAX, `Max sessions per day cannot exceed ${MAX_SESSIONS_PER_DAY_MAX}.`)
        .optional(),
      meetingLink: z
        .string()
        .trim()
        .max(MEETING_LINK_MAX, `Meeting link cannot exceed ${MEETING_LINK_MAX} characters.`)
        .refine(
          (val) => val === '' || parseHttpsUrl(val) !== null,
          'Meeting link must be a valid https:// URL.',
        )
        .optional(),
      meetingInstructions: cleanMulti(
        MEETING_INSTRUCTIONS_MAX,
        'Meeting instructions',
      ).optional(),
      acceptingBookings: z.boolean().optional(),
    })
    .strict(),
});

const availabilityRuleItemSchema = z
  .object({
    weekday: z
      .number()
      .int('Weekday must be a whole number.')
      .min(AVAILABILITY_MIN_WEEKDAY, 'Weekday must be between 0 and 6.')
      .max(AVAILABILITY_MAX_WEEKDAY, 'Weekday must be between 0 and 6.'),
    startMinute: z
      .number()
      .int('Start minute must be a whole number.')
      .min(0, 'Start time must be >= 00:00.')
      .max(
        AVAILABILITY_MAX_MINUTE - AVAILABILITY_STEP_MINUTES,
        'Start time must be before 24:00.',
      )
      .refine(
        (v) => v % AVAILABILITY_STEP_MINUTES === 0,
        'Start time must be in 15-minute increments.',
      ),
    endMinute: z
      .number()
      .int('End minute must be a whole number.')
      .min(AVAILABILITY_STEP_MINUTES, 'End time must be at least 00:15.')
      .max(AVAILABILITY_MAX_MINUTE, 'End time cannot exceed 24:00.')
      .refine(
        (v) => v % AVAILABILITY_STEP_MINUTES === 0,
        'End time must be in 15-minute increments.',
      ),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((r) => r.endMinute > r.startMinute, {
    message: 'End time must be after start time.',
    path: ['endMinute'],
  });

export const putAvailabilitySchema = z.object({
  body: z
    .object({
      rules: z
        .array(availabilityRuleItemSchema)
        .max(
          AVAILABILITY_MAX_RULES,
          `You can configure at most ${AVAILABILITY_MAX_RULES} availability rules.`,
        ),
    })
    .strict(),
});

export const createExceptionSchema = z.object({
  body: z
    .object({
      date: z
        .string()
        .trim()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format.'),
      note: cleanSingle(EXCEPTION_NOTE_MAX, 'Note').optional(),
    })
    .strict(),
});

export const exceptionIdParamsSchema = z.object({
  params: z
    .object({
      id: objectIdSchema,
    })
    .strict(),
});
