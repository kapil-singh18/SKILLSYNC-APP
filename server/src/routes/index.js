import { Router } from 'express';
import createAssessmentRoutes from './assessmentRoutes.js';
import createAuthRoutes from './authRoutes.js';
import createBlockRoutes from './blockRoutes.js';
import createChatRoutes from './chatRoutes.js';
import createConnectionRoutes from './connectionRoutes.js';
import healthRoutes from './healthRoutes.js';
import createMatchingRoutes from './matchingRoutes.js';
import createNotificationRoutes from './notificationRoutes.js';
import createProfileRoutes from './profileRoutes.js';
import createProjectRoutes from './projectRoutes.js';
import createResumeRoutes from './resumeRoutes.js';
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
  connectionCreateRateLimitMax,
  roomCodeJoinRateLimitMax,
  unsubscribeRateLimitMax,
  projectDailyRateLimitMax,
  countPollRateLimitMax,
  resumeUploadHourlyRateLimitMax,
  resumeUploadDailyRateLimitMax,
  resumeParseOptions,
  resumeAnalysisTimeoutMs,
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
  router.use('/matches', createMatchingRoutes({ geminiClient }));
  router.use(
    '/connections',
    createConnectionRoutes({
      connectionCreateRateLimitMax,
      countPollRateLimitMax,
    }),
  );
  router.use('/blocks', createBlockRoutes());
  router.use(
    '/chat',
    createChatRoutes({ roomCodeJoinRateLimitMax, countPollRateLimitMax }),
  );
  router.use(
    '/notifications',
    createNotificationRoutes({
      unsubscribeRateLimitMax,
      countPollRateLimitMax,
    }),
  );
  router.use(
    '/projects',
    createProjectRoutes({ projectDailyRateLimitMax }),
  );
  router.use(
    '/resumes',
    createResumeRoutes({
      uploadService,
      geminiClient,
      resumeUploadHourlyRateLimitMax,
      resumeUploadDailyRateLimitMax,
      resumeParseOptions,
      resumeAnalysisTimeoutMs,
    }),
  );

  return router;
}

const router = createApiRouter();

export default router;


