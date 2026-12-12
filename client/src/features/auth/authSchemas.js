import { z } from 'zod';

const encoder = new TextEncoder();

export function getUtf8ByteLength(value) {
  return encoder.encode(String(value ?? '')).length;
}

export function getPasswordRuleStatus(password = '', email = '') {
  const bytes = getUtf8ByteLength(password);
  const trimmedEmail = email.trim().toLowerCase();
  const trimmedPassword = password.trim().toLowerCase();

  return [
    {
      id: 'length',
      label: '8 to 72 characters',
      met: bytes >= 8 && bytes <= 72,
    },
    {
      id: 'letter',
      label: 'At least one letter',
      met: /[A-Za-z]/.test(password),
    },
    {
      id: 'number',
      label: 'At least one number',
      met: /\d/.test(password),
    },
    {
      id: 'notEmail',
      label: 'Different from your email address',
      met: Boolean(password) && (!trimmedEmail || trimmedPassword !== trimmedEmail),
    },
  ];
}

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Email is required')
  .email('Enter a valid email address');

export const passwordPolicyClientSchema = z
  .string()
  .min(1, 'Password is required')
  .refine(
    (val) => getUtf8ByteLength(val) >= 8,
    'Password must be at least 8 characters',
  )
  .refine(
    (val) => getUtf8ByteLength(val) <= 72,
    'Password must be at most 72 bytes',
  )
  .refine(
    (val) => /[A-Za-z]/.test(val),
    'Password must contain at least one letter',
  )
  .refine(
    (val) => /\d/.test(val),
    'Password must contain at least one number',
  );

export const registerClientSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(60, 'Name must be at most 60 characters'),
    email: emailSchema,
    password: passwordPolicyClientSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .superRefine((data, ctx) => {
    if (data.password.trim().toLowerCase() === data.email.trim().toLowerCase()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['password'],
        message: 'Password must not be the same as your email address',
      });
    }
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: 'Passwords do not match',
      });
    }
  });

export const loginClientSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordClientSchema = z.object({
  email: emailSchema,
});

export const resetPasswordClientSchema = z
  .object({
    password: passwordPolicyClientSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export function mapZodErrors(zodError) {
  const fieldErrors = {};
  for (const issue of zodError.issues) {
    const field = issue.path[0];
    if (field && !fieldErrors[field]) {
      fieldErrors[field] = issue.message;
    }
  }
  return fieldErrors;
}

export function mapApiFieldErrors(apiError) {
  const fieldErrors = {};
  if (Array.isArray(apiError?.details)) {
    for (const item of apiError.details) {
      if (item?.field && !fieldErrors[item.field]) {
        fieldErrors[item.field] = item.message;
      }
    }
  }
  return fieldErrors;
}
