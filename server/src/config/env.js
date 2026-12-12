import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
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
