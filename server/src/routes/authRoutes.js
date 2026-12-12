import { Router } from 'express';
import createAuthController from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';
import { createAuthLimiter } from '../middleware/rateLimiter.js';
import validate from '../middleware/validate.js';
import { createAuthService } from '../services/authService.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '../validators/authValidator.js';

export function createAuthRoutes({ emailService, authRateLimitMax = 10 } = {}) {
  const router = Router();
  const authService = createAuthService({ emailService });
  const authController = createAuthController(authService);

  const registerLimiter = createAuthLimiter(authRateLimitMax);
  const loginLimiter = createAuthLimiter(authRateLimitMax);
  const forgotPasswordLimiter = createAuthLimiter(authRateLimitMax);
  const resendLimiter = createAuthLimiter(authRateLimitMax);
  const resetPasswordLimiter = createAuthLimiter(authRateLimitMax);

  router.post(
    '/register',
    registerLimiter,
    validate(registerSchema),
    authController.register,
  );
  router.post(
    '/verify-email',
    validate(verifyEmailSchema),
    authController.verifyEmail,
  );
  router.post(
    '/resend-verification',
    resendLimiter,
    validate(resendVerificationSchema),
    authController.resendVerification,
  );
  router.post('/login', loginLimiter, validate(loginSchema), authController.login);
  router.post(
    '/forgot-password',
    forgotPasswordLimiter,
    validate(forgotPasswordSchema),
    authController.forgotPassword,
  );
  router.post(
    '/reset-password',
    resetPasswordLimiter,
    validate(resetPasswordSchema),
    authController.resetPassword,
  );

  router.post(
    '/change-password',
    protect,
    validate(changePasswordSchema),
    authController.changePassword,
  );
  router.post('/logout-all', protect, authController.logoutAll);
  router.get('/me', protect, authController.getMe);

  return router;
}

export default createAuthRoutes;
