import { Router } from 'express';
import { createProfileController } from '../controllers/profileController.js';
import { protect, requireVerified } from '../middleware/auth.js';
import { createAvatarUploadLimiter } from '../middleware/rateLimiter.js';
import { uploadAvatarMiddleware } from '../middleware/upload.js';
import validate from '../middleware/validate.js';
import {
  switchRoleSchema,
  updateOnboardingSchema,
  updateProfileSchema,
} from '../validators/profileValidator.js';

export function createProfileRoutes({
  uploadService,
  avatarRateLimitMax = 10,
} = {}) {
  const router = Router();
  const controller = createProfileController(uploadService);
  const avatarLimiter = createAvatarUploadLimiter(avatarRateLimitMax);

  router.use(protect, requireVerified);

  router.get('/', controller.getProfile);
  router.put('/', validate(updateProfileSchema), controller.updateProfile);
  router.put('/role', validate(switchRoleSchema), controller.switchRole);
  router.patch(
    '/onboarding',
    validate(updateOnboardingSchema),
    controller.updateOnboarding,
  );
  router.post(
    '/avatar',
    avatarLimiter,
    uploadAvatarMiddleware,
    controller.uploadAvatar,
  );
  router.delete('/avatar', controller.deleteAvatar);

  return router;
}

export default createProfileRoutes;
