import { Router } from 'express';
import createAuthRoutes from './authRoutes.js';
import healthRoutes from './healthRoutes.js';
import createProfileRoutes from './profileRoutes.js';
import createSkillRoutes from './skillRoutes.js';
import createUserRoutes from './userRoutes.js';

export function createApiRouter({
  emailService,
  uploadService,
  authRateLimitMax,
  avatarRateLimitMax,
} = {}) {
  const router = Router();

  router.use('/health', healthRoutes);
  router.use('/auth', createAuthRoutes({ emailService, authRateLimitMax }));
  router.use(
    '/profile',
    createProfileRoutes({ uploadService, avatarRateLimitMax }),
  );
  router.use('/skills', createSkillRoutes());
  router.use('/users', createUserRoutes());

  return router;
}

const router = createApiRouter();

export default router;

