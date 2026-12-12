import { z } from 'zod';

export function isValidIanaTimezone(tz) {
  if (!tz || typeof tz !== 'string') return false;
  const trimmed = tz.trim();
  if (!trimmed) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export function isValidGithubUrl(value) {
  if (!value || value.trim() === '') return true;
  try {
    const parsed = new URL(value.trim());
    const host = parsed.hostname.toLowerCase();
    return (
      parsed.protocol === 'https:' &&
      (host === 'github.com' || host === 'www.github.com')
    );
  } catch {
    return false;
  }
}

export function isValidLinkedinUrl(value) {
  if (!value || value.trim() === '') return true;
  try {
    const parsed = new URL(value.trim());
    const host = parsed.hostname.toLowerCase();
    return (
      parsed.protocol === 'https:' &&
      (host === 'linkedin.com' || host === 'www.linkedin.com') &&
      /^\/in\/[^/]+/i.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}

export function isValidPortfolioUrl(value) {
  if (!value || value.trim() === '') return true;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export const profileEditorSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(60, 'Name cannot exceed 60 characters'),
  headline: z
    .string()
    .trim()
    .max(100, 'Headline cannot exceed 100 characters'),
  bio: z.string().trim().max(600, 'Bio cannot exceed 600 characters'),
  location: z
    .string()
    .trim()
    .max(80, 'Location cannot exceed 80 characters'),
  timezone: z
    .string()
    .trim()
    .refine(
      (val) => val === '' || isValidIanaTimezone(val),
      'Choose a valid IANA timezone (e.g. America/New_York)',
    ),
  education: z.object({
    institution: z
      .string()
      .trim()
      .max(120, 'Institution cannot exceed 120 characters'),
    fieldOfStudy: z
      .string()
      .trim()
      .max(120, 'Field of study cannot exceed 120 characters'),
    graduationYear: z.preprocess(
      (val) => {
        if (val === '' || val === null || val === undefined) return null;
        const num = Number(val);
        return Number.isNaN(num) ? val : num;
      },
      z
        .number({ invalid_type_error: 'Graduation year must be a number' })
        .int('Graduation year must be a whole year')
        .min(1980, 'Graduation year must be 1980 or later')
        .max(2100, 'Graduation year must be 2100 or earlier')
        .nullable(),
    ),
  }),
  links: z.object({
    github: z
      .string()
      .trim()
      .refine(isValidGithubUrl, 'GitHub link must be an https://github.com/... URL'),
    linkedin: z
      .string()
      .trim()
      .refine(
        isValidLinkedinUrl,
        'LinkedIn link must be an https://linkedin.com/in/... URL',
      ),
    portfolio: z
      .string()
      .trim()
      .refine(isValidPortfolioUrl, 'Portfolio link must be a valid https:// URL'),
  }),
});

export const mentorFormSchema = z.object({
  expertise: z
    .array(z.string().trim().min(1).max(40))
    .min(1, 'Add at least 1 area of expertise')
    .max(10, 'Maximum 10 expertise areas allowed'),
  yearsOfExperience: z.preprocess(
    (val) => {
      if (val === '' || val === null || val === undefined) return null;
      const num = Number(val);
      return Number.isNaN(num) ? val : num;
    },
    z
      .number({ invalid_type_error: 'Years of experience is required' })
      .int('Years of experience must be a whole number')
      .min(0, 'Cannot be negative')
      .max(50, 'Cannot exceed 50 years')
      .nullable()
      .refine((val) => val !== null, 'Years of experience is required'),
  ),
  statement: z
    .string()
    .trim()
    .min(30, 'Mentor statement must be at least 30 characters')
    .max(500, 'Mentor statement cannot exceed 500 characters'),
  acceptingMentees: z.boolean(),
});

export const changePasswordClientSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .refine(
        (val) => new TextEncoder().encode(val).length <= 72,
        'New password cannot exceed 72 UTF-8 bytes',
      )
      .refine(
        (val) => /[a-zA-Z]/.test(val) && /\d/.test(val),
        'New password must contain at least one letter and one number',
      ),
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export function mapZodPathErrors(zodError) {
  const fieldErrors = {};
  if (!zodError?.issues) return fieldErrors;
  for (const issue of zodError.issues) {
    const key = issue.path.join('.');
    if (key && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

export function mapApiValidationErrors(apiError) {
  const fieldErrors = {};
  if (!Array.isArray(apiError?.details)) return fieldErrors;
  for (const detail of apiError.details) {
    if (detail?.field && !fieldErrors[detail.field]) {
      fieldErrors[detail.field] = detail.message;
    }
  }
  return fieldErrors;
}
