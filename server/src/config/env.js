import dotenv from 'dotenv';
import { z } from 'zod';
import { JOB_DEFAULT_COUNTRY, SUPPORTED_COUNTRY_CODES } from './jobs.js';

dotenv.config();

const optionalNonEmpty = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
  z.string().trim().min(1).optional(),
);

const optionalEmail = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
  z.string().trim().email('Must be a valid email address').optional(),
);

const envSchema = z
  .object({
    PORT: z.coerce
      .number({
        invalid_type_error: 'PORT must be a valid number',
      })
      .int('PORT must be an integer')
      .min(1, 'PORT must be between 1 and 65535')
      .max(65535, 'PORT must be between 1 and 65535')
      .default(5000),
    NODE_ENV: z
      .enum(['development', 'test', 'production'], {
        errorMap: () => ({
          message: 'NODE_ENV must be one of: development, test, production',
        }),
      })
      .default('development'),
    MONGO_URI: z
      .string({
        required_error: 'MONGO_URI is required',
      })
      .trim()
      .min(1, 'MONGO_URI is required')
      .refine(
        (val) => val.startsWith('mongodb://') || val.startsWith('mongodb+srv://'),
        'MONGO_URI must start with mongodb:// or mongodb+srv://',
      ),
    CLIENT_URL: z
      .string({
        required_error: 'CLIENT_URL is required',
      })
      .trim()
      .min(1, 'CLIENT_URL is required')
      .url('CLIENT_URL must be a valid URL (e.g. http://localhost:3000)'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'], {
        errorMap: () => ({
          message:
            'LOG_LEVEL must be one of: fatal, error, warn, info, debug, trace, silent',
        }),
      })
      .default('info'),
    JWT_SECRET: z
      .string({
        required_error: 'JWT_SECRET is required',
      })
      .min(32, 'JWT_SECRET must be at least 32 characters long'),
    JWT_EXPIRES_IN: z.string().trim().min(1).default('7d'),
    EMAIL_PROVIDER: z
      .enum(['brevo', 'console'], {
        errorMap: () => ({
          message: 'EMAIL_PROVIDER must be one of: brevo, console',
        }),
      })
      .default('console'),
    BREVO_API_KEY: optionalNonEmpty,
    EMAIL_FROM_NAME: z.string().trim().min(1).default('SkillSync'),
    EMAIL_FROM_ADDRESS: optionalEmail,
    ADMIN_EMAIL: optionalEmail,
    ADMIN_PASSWORD: optionalNonEmpty,
    CLOUDINARY_CLOUD_NAME: optionalNonEmpty,
    CLOUDINARY_API_KEY: optionalNonEmpty,
    CLOUDINARY_API_SECRET: optionalNonEmpty,
    GEMINI_API_KEY: optionalNonEmpty,
    GEMINI_MODEL: z.string().trim().min(1).default('gemini-2.5-flash'),
    GEMINI_TIMEOUT_MS: z.coerce
      .number({
        invalid_type_error: 'GEMINI_TIMEOUT_MS must be a valid number',
      })
      .int('GEMINI_TIMEOUT_MS must be an integer')
      .min(1000, 'GEMINI_TIMEOUT_MS must be at least 1000ms')
      .max(120000, 'GEMINI_TIMEOUT_MS cannot exceed 120000ms')
      .default(25000),
    ADZUNA_APP_ID: optionalNonEmpty,
    ADZUNA_APP_KEY: optionalNonEmpty,
    ADZUNA_DEFAULT_COUNTRY: z
      .string()
      .trim()
      .toLowerCase()
      .refine(
        (val) => SUPPORTED_COUNTRY_CODES.includes(val),
        `ADZUNA_DEFAULT_COUNTRY must be a supported 2-letter country code (${SUPPORTED_COUNTRY_CODES.join(', ')})`,
      )
      .default(JOB_DEFAULT_COUNTRY),
    ADZUNA_TIMEOUT_MS: z.coerce
      .number({
        invalid_type_error: 'ADZUNA_TIMEOUT_MS must be a valid number',
      })
      .int('ADZUNA_TIMEOUT_MS must be an integer')
      .min(1000, 'ADZUNA_TIMEOUT_MS must be at least 1000ms')
      .max(60000, 'ADZUNA_TIMEOUT_MS cannot exceed 60000ms')
      .default(10000),
    ENABLE_API_DOCS: z
      .preprocess((val) => {
        if (typeof val === 'boolean') return val;
        if (typeof val === 'string') return val.trim().toLowerCase() === 'true';
        return false;
      }, z.boolean())
      .default(false),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production' && data.EMAIL_PROVIDER !== 'brevo') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['EMAIL_PROVIDER'],
        message: 'EMAIL_PROVIDER must be "brevo" in production',
      });
    }

    if (data.NODE_ENV === 'production' || data.EMAIL_PROVIDER === 'brevo') {
      if (!data.BREVO_API_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['BREVO_API_KEY'],
          message:
            'BREVO_API_KEY is required when EMAIL_PROVIDER is "brevo" or in production',
        });
      }
      if (!data.EMAIL_FROM_ADDRESS) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['EMAIL_FROM_ADDRESS'],
          message:
            'EMAIL_FROM_ADDRESS is required when EMAIL_PROVIDER is "brevo" or in production',
        });
      }
    }

    if (data.NODE_ENV === 'production') {
      if (!data.CLOUDINARY_CLOUD_NAME) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CLOUDINARY_CLOUD_NAME'],
          message: 'CLOUDINARY_CLOUD_NAME is required in production',
        });
      }
      if (!data.CLOUDINARY_API_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CLOUDINARY_API_KEY'],
          message: 'CLOUDINARY_API_KEY is required in production',
        });
      }
      if (!data.CLOUDINARY_API_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CLOUDINARY_API_SECRET'],
          message: 'CLOUDINARY_API_SECRET is required in production',
        });
      }
      if (!data.GEMINI_API_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['GEMINI_API_KEY'],
          message: 'GEMINI_API_KEY is required in production',
        });
      }
      if (!data.ADZUNA_APP_ID) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ADZUNA_APP_ID'],
          message: 'ADZUNA_APP_ID is required in production',
        });
      }
      if (!data.ADZUNA_APP_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ADZUNA_APP_KEY'],
          message: 'ADZUNA_APP_KEY is required in production',
        });
      }
    }
  });

export function parseEnv(rawEnv = process.env) {
  const result = envSchema.safeParse(rawEnv);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => {
      const key = issue.path.join('.') || 'ENV';
      return `  - ${key}: ${issue.message}`;
    });
    const message = `Invalid or missing environment configuration:\n${issues.join('\n')}`;
    const err = new Error(message);
    err.issues = result.error.issues;
    throw err;
  }

  return Object.freeze({
    ...result.data,
    isProduction: result.data.NODE_ENV === 'production',
    isTest: result.data.NODE_ENV === 'test',
    isDevelopment: result.data.NODE_ENV === 'development',
    isCloudinaryConfigured: Boolean(
      result.data.CLOUDINARY_CLOUD_NAME &&
        result.data.CLOUDINARY_API_KEY &&
        result.data.CLOUDINARY_API_SECRET,
    ),
    isGeminiConfigured: Boolean(result.data.GEMINI_API_KEY),
    isAdzunaConfigured: Boolean(
      result.data.ADZUNA_APP_ID && result.data.ADZUNA_APP_KEY,
    ),
  });
}

let config;

try {
  config = parseEnv(process.env);
} catch (error) {
  console.error(`\n[SkillSync Server Startup Error]\n${error.message}\n`);
  process.exit(1);
}

export default config;
