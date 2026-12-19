import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import defaultEmailService from './email/emailService.js';
import AppError from '../utils/AppError.js';
import {
  generateOneTimeToken,
  hashToken,
  signAccessToken,
} from '../utils/tokens.js';

const BCRYPT_COST = 12;
const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;
const EMAIL_COOLDOWN_MS = 60 * 1000;
const MAX_FAILED_LOGINS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

// Valid bcrypt cost-12 hash used to equalize login timing on unknown emails
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('SkillSync_Timing_Guard_99', BCRYPT_COST);

export function createAuthService({ emailService = defaultEmailService } = {}) {
  return {
    async register({ name, email, password }) {
      const normalizedEmail = email.trim().toLowerCase();
      const existing = await User.findOne({ email: normalizedEmail }).lean();

      if (existing) {
        throw new AppError(
          'Unable to create account with this email address',
          409,
          'EMAIL_IN_USE',
        );
      }

      const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
      const { rawToken, tokenHash } = generateOneTimeToken();
      const now = new Date();

      const user = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
        role: 'learner',
        emailVerified: false,
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpires: new Date(now.getTime() + VERIFICATION_TTL_MS),
        lastVerificationEmailAt: now,
        onboarding: {
          status: 'pending',
          step: 0,
        },
      });

      const emailResult = await emailService.sendVerificationEmail({
        user,
        rawToken,
      });

      return {
        user: user.toSafeJSON(),
        emailSent: emailResult.sent,
        ...(emailResult.sent
          ? {
              message:
                'Account created. Please check your email to verify your address.',
            }
          : {
              emailErrorCode: 'EMAIL_SEND_FAILED',
              message:
                'Account created, but we could not send the verification email. Please try resending it.',
            }),
      };
    },

    async verifyEmail({ token }) {
      const tokenHash = hashToken(token);
      const user = await User.findOne({
        emailVerificationTokenHash: tokenHash,
      }).select('+emailVerificationTokenHash +emailVerificationExpires');

      if (!user) {
        throw new AppError(
          'Verification link is invalid or has expired',
          400,
          'INVALID_OR_EXPIRED_TOKEN',
        );
      }

      if (user.emailVerified) {
        user.emailVerificationTokenHash = undefined;
        user.emailVerificationExpires = undefined;
        await user.save();
        return {
          alreadyVerified: true,
          message: 'Email address is already verified.',
        };
      }

      if (
        !user.emailVerificationExpires ||
        user.emailVerificationExpires <= new Date()
      ) {
        throw new AppError(
          'Verification link is invalid or has expired',
          400,
          'INVALID_OR_EXPIRED_TOKEN',
        );
      }

      user.emailVerified = true;
      user.emailVerificationTokenHash = undefined;
      user.emailVerificationExpires = undefined;
      await user.save();

      return {
        alreadyVerified: false,
        message: 'Email address verified. You can now sign in.',
      };
    },

    async resendVerification({ email }) {
      const normalizedEmail = email.trim().toLowerCase();
      const genericResponse = {
        message:
          'If an unverified account exists for that email, a verification link has been sent.',
      };

      const user = await User.findOne({ email: normalizedEmail });
      if (!user || user.emailVerified || !user.isActive) {
        return genericResponse;
      }

      const now = new Date();
      if (
        user.lastVerificationEmailAt &&
        now.getTime() - user.lastVerificationEmailAt.getTime() < EMAIL_COOLDOWN_MS
      ) {
        return genericResponse;
      }

      const { rawToken, tokenHash } = generateOneTimeToken();
      user.emailVerificationTokenHash = tokenHash;
      user.emailVerificationExpires = new Date(now.getTime() + VERIFICATION_TTL_MS);
      user.lastVerificationEmailAt = now;
      await user.save();

      const emailResult = await emailService.sendVerificationEmail({
        user,
        rawToken,
      });

      if (!emailResult.sent) {
        throw new AppError(
          'Unable to send verification email right now. Please try again.',
          502,
          'EMAIL_SEND_FAILED',
        );
      }

      return genericResponse;
    },

    async login({ email, password }) {
      const normalizedEmail = email.trim().toLowerCase();
      const user = await User.findOne({ email: normalizedEmail }).select(
        '+passwordHash',
      );

      const now = new Date();
      if (user && user.lockUntil && user.lockUntil > now) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((user.lockUntil.getTime() - now.getTime()) / 1000),
        );
        const retryMinutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
        throw new AppError(
          `Account temporarily locked due to too many failed attempts. Try again in ${retryMinutes} minute(s).`,
          423,
          'ACCOUNT_LOCKED',
          {
            retryAfterSeconds,
            lockUntil: user.lockUntil.toISOString(),
          },
        );
      }

      const passwordMatches = await bcrypt.compare(
        password,
        user ? user.passwordHash : DUMMY_PASSWORD_HASH,
      );

      if (!user || !passwordMatches) {
        if (user) {
          const previousCount =
            user.lockUntil && user.lockUntil <= now ? 0 : user.failedLoginAttempts;
          const nextAttempts = previousCount + 1;
          user.failedLoginAttempts = nextAttempts;

          if (nextAttempts >= MAX_FAILED_LOGINS) {
            user.lockUntil = new Date(now.getTime() + LOCKOUT_DURATION_MS);
          } else {
            user.lockUntil = null;
          }
          await user.save();
        }

        throw new AppError(
          'Invalid email or password',
          401,
          'INVALID_CREDENTIALS',
        );
      }

      if (!user.isActive) {
        throw new AppError(
          'This account has been disabled',
          403,
          'ACCOUNT_DISABLED',
        );
      }

      if (!user.emailVerified) {
        if (user.failedLoginAttempts > 0 || user.lockUntil) {
          user.failedLoginAttempts = 0;
          user.lockUntil = null;
          await user.save();
        }
        throw new AppError(
          'Please verify your email address before signing in.',
          403,
          'EMAIL_NOT_VERIFIED',
        );
      }

      user.failedLoginAttempts = 0;
      user.lockUntil = null;
      user.lastLoginAt = now;
      await user.save();

      const token = signAccessToken(user);
      return {
        token,
        user: user.toSafeJSON(),
      };
    },

    async forgotPassword({ email }) {
      const normalizedEmail = email.trim().toLowerCase();
      const genericResponse = {
        message:
          'If an account exists for that email, a password reset link has been sent.',
      };

      const user = await User.findOne({ email: normalizedEmail });
      if (!user || !user.isActive) {
        return genericResponse;
      }

      const now = new Date();
      if (
        user.lastPasswordResetEmailAt &&
        now.getTime() - user.lastPasswordResetEmailAt.getTime() < EMAIL_COOLDOWN_MS
      ) {
        return genericResponse;
      }

      const { rawToken, tokenHash } = generateOneTimeToken();
      user.passwordResetTokenHash = tokenHash;
      user.passwordResetExpires = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);
      user.lastPasswordResetEmailAt = now;
      await user.save();

      const emailResult = await emailService.sendPasswordResetEmail({
        user,
        rawToken,
      });

      if (!emailResult.sent) {
        throw new AppError(
          'Unable to send password reset email right now. Please try again.',
          502,
          'EMAIL_SEND_FAILED',
        );
      }

      return genericResponse;
    },

    async resetPassword({ token, password }) {
      const tokenHash = hashToken(token);
      const now = new Date();

      const user = await User.findOne({
        passwordResetTokenHash: tokenHash,
        passwordResetExpires: { $gt: now },
      }).select('+passwordResetTokenHash +passwordResetExpires +passwordHash');

      if (!user) {
        throw new AppError(
          'Password reset link is invalid or has expired',
          400,
          'INVALID_OR_EXPIRED_TOKEN',
        );
      }

      if (password.trim().toLowerCase() === user.email.trim().toLowerCase()) {
        throw new AppError('Validation failed', 422, 'VALIDATION_ERROR', [
          {
            location: 'body',
            field: 'password',
            message: 'Password must not be the same as your email address',
          },
        ]);
      }

      user.passwordHash = await bcrypt.hash(password, BCRYPT_COST);
      user.tokenVersion += 1;
      user.passwordResetTokenHash = undefined;
      user.passwordResetExpires = undefined;
      user.failedLoginAttempts = 0;
      user.lockUntil = null;
      await user.save();

      const noticeResult = await emailService.sendPasswordChangedNotice({ user });

      return {
        message: 'Your password has been reset. You can now sign in.',
        emailSent: noticeResult.sent,
      };
    },

    async changePassword({ userId, currentPassword, newPassword }) {
      const user = await User.findById(userId).select('+passwordHash');
      if (!user) {
        throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
      }

      const matches = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!matches) {
        throw new AppError(
          'Current password is incorrect',
          401,
          'INVALID_CREDENTIALS',
        );
      }

      if (newPassword.trim().toLowerCase() === user.email.trim().toLowerCase()) {
        throw new AppError('Validation failed', 422, 'VALIDATION_ERROR', [
          {
            location: 'body',
            field: 'newPassword',
            message: 'Password must not be the same as your email address',
          },
        ]);
      }

      user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
      user.tokenVersion += 1;
      await user.save();

      const token = signAccessToken(user);
      const noticeResult = await emailService.sendPasswordChangedNotice({ user });

      return {
        token,
        user: user.toSafeJSON(),
        emailSent: noticeResult.sent,
      };
    },

    async logoutAll({ userId }) {
      await User.findByIdAndUpdate(userId, { $inc: { tokenVersion: 1 } });
      return {
        message: 'All active sessions have been signed out.',
      };
    },
  };
}

const authService = createAuthService();

export default authService;
