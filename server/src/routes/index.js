import { Router } from 'express';
import createAssessmentRoutes from './assessmentRoutes.js';
import createAuthRoutes from './authRoutes.js';
import healthRoutes from './healthRoutes.js';
import createProfileRoutes from './profileRoutes.js';
import createRoadmapRoutes from './roadmapRoutes.js';
import createSkillRoutes from './skillRoutes.js';
import createUserRoutes from './userRoutes.js';

export function createApiRouter({
  emailService,
  uploadService,
  geminiClient,
  authRateLimitMax,
  avatarRateLimitMax,
  assessmentStartRateLimitMax,
  roadmapHourlyRateLimitMax,
  roadmapDailyRateLimitMax,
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
  router.use(
    '/assessments',
    createAssessmentRoutes({ geminiClient, assessmentStartRateLimitMax }),
  );
  router.use(
    '/roadmaps',
    createRoadmapRoutes({
      geminiClient,
      roadmapHourlyRateLimitMax,
      roadmapDailyRateLimitMax,
    }),
  );

  return router;
}

const router = createApiRouter();

export default router;


