import { Router } from 'express';
import createAuthRoutes from './authRoutes.js';
import healthRoutes from './healthRoutes.js';

export function createApiRouter({ emailService, authRateLimitMax } = {}) {
  const router = Router();

  router.use('/health', healthRoutes);
  router.use('/auth', createAuthRoutes({ emailService, authRateLimitMax }));

  return router;
}

const router = createApiRouter();

export default router;
