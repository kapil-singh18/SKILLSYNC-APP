import { z } from 'zod';
import {
  AVAILABILITY_DAYS,
  AVAILABILITY_SLOTS,
  SKILL_LEVELS,
} from '../models/User.js';
import {
  isValidGithubUrl,
  isValidIanaTimezone,
  isValidLinkedinUrl,
  isValidPortfolioUrl,
  sanitizeMultilineText,
  sanitizeText,
  slugifySkill,
} from '../utils/sanitize.js';

const cleanText = (max, { min = 0, label = 'Field', multiline = false } = {}) =>
  z.preprocess(
    (val) => {
      if (typeof val !== 'string') return val;
      return multiline ? sanitizeMultilineText(val) : sanitizeText(val);
    },
    z
      .string({ invalid_type_error: `${label} must be text` })
      .min(min, `${label} must be at least ${min} characters`)
      .max(max, `${label} cannot exceed ${max} characters`),
  );

const optionalGraduationYear = z.preprocess(
  (val) => {
    if (val === '' || val === undefined || val === null) return null;
    if (typeof val === 'string' && val.trim() !== '') {
      const num = Number(val);
      return Number.isNaN(num) ? val : num;
    }
    return val;
  },
  z
    .number({ invalid_type_error: 'Graduation year must be a number' })
    .int('Graduation year must be a whole year')
    .min(1980, 'Graduation year must be 1980 or later')
    .max(2100, 'Graduation year must be 2100 or earlier')
    .nullable(),
);

const optionalYearsOfExperience = z.preprocess(
  (val) => {
    if (val === '' || val === undefined || val === null) return null;
    if (typeof val === 'string' && val.trim() !== '') {
      const num = Number(val);
      return Number.isNaN(num) ? val : num;
    }
    return val;
  },
  z
    .number({ invalid_type_error: 'Years of experience must be a number' })
    .int('Years of experience must be a whole number')
    .min(0, 'Years of experience cannot be negative')
    .max(50, 'Years of experience cannot exceed 50')
    .nullable(),
);

const skillInputSchema = z
  .object({
    name: cleanText(40, { min: 1, label: 'Skill name' }).refine(
      (val) => slugifySkill(val).length > 0,
      'Skill name must contain letters or numbers',
    ),
    level: z.enum(SKILL_LEVELS, {
      errorMap: () => ({
        message: 'Skill level must be beginner, intermediate, or advanced',
      }),
    }),
  })
  .strict();

const availabilityInputSchema = z
  .object({
    day: z.enum(AVAILABILITY_DAYS, {
      errorMap: () => ({ message: 'Invalid day of week' }),
    }),
    slot: z.enum(AVAILABILITY_SLOTS, {
      errorMap: () => ({ message: 'Invalid time slot' }),
    }),
  })
  .strict();

const educationInputSchema = z
  .object({
    institution: cleanText(120, { label: 'Institution' }).optional(),
    fieldOfStudy: cleanText(120, { label: 'Field of study' }).optional(),
    graduationYear: optionalGraduationYear.optional(),
  })
  .strict();

const linksInputSchema = z
  .object({
    github: z
      .string()
      .trim()
      .refine(isValidGithubUrl, 'GitHub link must be an https://github.com URL')
      .optional(),
    linkedin: z
      .string()
      .trim()
      .refine(
        isValidLinkedinUrl,
        'LinkedIn link must be an https://linkedin.com/in/... URL',
      )
      .optional(),
    portfolio: z
      .string()
      .trim()
      .refine(isValidPortfolioUrl, 'Portfolio link must be a valid https:// URL')
      .optional(),
  })
  .strict();

export const mentorInputSchema = z
  .object({
    expertise: z
      .array(cleanText(40, { min: 1, label: 'Expertise area' }))
      .max(10, 'You can list up to 10 expertise areas')
      .optional(),
    yearsOfExperience: optionalYearsOfExperience.optional(),
    statement: cleanText(500, {
      label: 'Mentor statement',
      multiline: true,
    }).optional(),
    acceptingMentees: z.boolean().optional(),
  })
  .strict();

export const updateProfileSchema = z.object({
  body: z
    .object({
      name: cleanText(60, { min: 2, label: 'Name' }).optional(),
      headline: cleanText(100, { label: 'Headline' }).optional(),
      bio: cleanText(600, { label: 'Bio', multiline: true }).optional(),
      location: cleanText(80, { label: 'Location' }).optional(),
      timezone: z
        .string()
        .trim()
        .max(80, 'Timezone is too long')
        .refine(
          (val) => val === '' || isValidIanaTimezone(val),
          'Timezone must be a valid IANA timezone (e.g. America/New_York)',
        )
        .optional(),
      education: educationInputSchema.optional(),
      skills: z
        .array(skillInputSchema)
        .max(25, 'You can add up to 25 skills')
        .optional(),
      interests: z
        .array(cleanText(40, { min: 1, label: 'Interest' }))
        .max(15, 'You can add up to 15 interests')
        .optional(),
      learningGoals: z
        .array(cleanText(100, { min: 1, label: 'Learning goal' }))
        .max(10, 'You can add up to 10 learning goals')
        .optional(),
      availability: z
        .array(availabilityInputSchema)
        .max(28, 'Maximum 28 availability slots allowed')
        .optional(),
      links: linksInputSchema.optional(),
      isDiscoverable: z.boolean().optional(),
      mentor: mentorInputSchema.optional(),
    })
    .strict(),
});

export const switchRoleSchema = z.object({
  body: z
    .object({
      role: z.enum(['learner', 'mentor'], {
        errorMap: () => ({ message: 'Role must be learner or mentor' }),
      }),
      mentor: mentorInputSchema.optional(),
    })
    .strict(),
});

export const suggestSkillsSchema = z.object({
  query: z.object({
    q: z
      .string({ required_error: 'Search query q is required' })
      .trim()
      .min(2, 'Search query must be at least 2 characters')
      .max(40, 'Search query cannot exceed 40 characters'),
  }),
});

export const userIdParamsSchema = z.object({
  params: z.object({
    id: z
      .string()
      .trim()
      .regex(/^[0-9a-fA-F]{24}$/, 'Invalid user identifier'),
  }),
});

export const updateOnboardingSchema = z.object({
  body: z
    .object({
      status: z
        .enum(['completed', 'skipped'], {
          errorMap: () => ({
            message: 'Onboarding status must be completed or skipped',
          }),
        })
        .optional(),
      step: z
        .number({ invalid_type_error: 'Step must be a number' })
        .int('Step must be a whole number')
        .min(0, 'Step must be 0 or greater')
        .max(10, 'Step cannot exceed 10')
        .optional(),
    })
    .strict()
    .refine(
      (data) => data.status !== undefined || data.step !== undefined,
      'Provide status or step to update onboarding',
    ),
});
