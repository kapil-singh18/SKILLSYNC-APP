import { z } from 'zod';

const emailField = z
  .string({ required_error: 'Email is required' })
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(254, 'Email is too long');

const nameField = z
  .string({ required_error: 'Name is required' })
  .trim()
  .min(2, 'Name must be at least 2 characters')
  .max(60, 'Name must be at most 60 characters');

export const passwordPolicySchema = z
  .string({ required_error: 'Password is required' })
  .refine(
    (val) => Buffer.byteLength(val, 'utf8') >= 8,
    'Password must be at least 8 characters',
  )
  .refine(
    (val) => Buffer.byteLength(val, 'utf8') <= 72,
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

export const registerSchema = z.object({
  body: z
    .object({
      name: nameField,
      email: emailField,
      password: passwordPolicySchema,
    })
    .superRefine((data, ctx) => {
      if (data.password.trim().toLowerCase() === data.email.trim().toLowerCase()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['password'],
          message: 'Password must not be the same as your email address',
        });
      }
    }),
});

export const verifyEmailSchema = z.object({
  body: z.object({
    token: z
      .string({ required_error: 'Verification token is required' })
      .trim()
      .min(1, 'Verification token is required'),
  }),
});

export const resendVerificationSchema = z.object({
  body: z.object({
    email: emailField,
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: emailField,
    password: z
      .string({ required_error: 'Password is required' })
      .min(1, 'Password is required')
      .refine(
        (val) => Buffer.byteLength(val, 'utf8') <= 72,
        'Invalid email or password',
      ),
  }),
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: emailField,
  }),
});

export const resetPasswordSchema = z.object({
  body: z.object({
    token: z
      .string({ required_error: 'Reset token is required' })
      .trim()
      .min(1, 'Reset token is required'),
    password: passwordPolicySchema,
  }),
});

export const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z
      .string({ required_error: 'Current password is required' })
      .min(1, 'Current password is required'),
    newPassword: passwordPolicySchema,
  }),
});
