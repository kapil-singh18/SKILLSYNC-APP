import { Router } from 'express';
import createAssessmentRoutes from './assessmentRoutes.js';
import createAuthRoutes from './authRoutes.js';
import createBlockRoutes from './blockRoutes.js';
import createChatRoutes from './chatRoutes.js';
import createConnectionRoutes from './connectionRoutes.js';
import createDashboardRoutes from './dashboardRoutes.js';
import createHealthRoutes from './healthRoutes.js';
import createJobRoutes from './jobRoutes.js';
import createMatchingRoutes from './matchingRoutes.js';
import createMentoringRoutes from './mentoringRoutes.js';
import createNotificationRoutes from './notificationRoutes.js';
import createOpportunityRoutes from './opportunityRoutes.js';
import createApplicationRoutes from './applicationRoutes.js';
import createProfileRoutes from './profileRoutes.js';
import createProjectRoutes from './projectRoutes.js';
import createResumeRoutes from './resumeRoutes.js';
import createRoadmapRoutes from './roadmapRoutes.js';
import createSearchRoutes from './searchRoutes.js';
import createSessionRoutes from './sessionRoutes.js';
import createSkillRoutes from './skillRoutes.js';
import createUserRoutes from './userRoutes.js';
import createAdminRoutes from './adminRoutes.js';

export function createApiRouter({
  emailService,
  uploadService,
  geminiClient,
  adzunaClient,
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
  jobSearchRateLimitMax,
  jobDailyQuotaLimit,
  opportunityReadRateLimitMax,
  opportunityWriteRateLimitMax,
  applicationWriteRateLimitMax,
  sessionReadRateLimitMax,
  sessionWriteRateLimitMax,
  searchRateLimitMax,
  searchTypeTimeoutMs,
  searchTypeRunners,
  adminRateLimitMax,
  auditWriter,
  dashboardRateLimitMax,
  dashboardSectionTimeoutMs,
  dashboardSectionRunners,
} = {}) {
  const router = Router();

  router.use('/health', createHealthRoutes);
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
  router.use(
    '/jobs',
    createJobRoutes({
      adzunaClient,
      geminiClient,
      jobSearchRateLimitMax,
      jobDailyQuotaLimit,
    }),
  );
  router.use(
    '/opportunities',
    createOpportunityRoutes({
      uploadService,
      opportunityReadRateLimitMax,
      opportunityWriteRateLimitMax,
      applicationWriteRateLimitMax,
    }),
  );
  router.use(
    '/applications',
    createApplicationRoutes({
      uploadService,
      opportunityReadRateLimitMax,
      applicationWriteRateLimitMax,
    }),
  );
  router.use(
    '/mentoring',
    createMentoringRoutes({
      sessionReadRateLimitMax,
      sessionWriteRateLimitMax,
    }),
  );
  router.use(
    '/sessions',
    createSessionRoutes({
      sessionReadRateLimitMax,
      sessionWriteRateLimitMax,
    }),
  );
  router.use(
    '/search',
    createSearchRoutes({
      searchRateLimitMax,
      searchTypeTimeoutMs,
      searchTypeRunners,
    }),
  );
  router.use(
    '/admin',
    createAdminRoutes({
      emailService,
      adminRateLimitMax,
      auditWriter,
    }),
  );
  router.use(
    '/dashboard',
    createDashboardRoutes({
      dashboardRateLimitMax,
      dashboardSectionTimeoutMs,
      dashboardSectionRunners,
    }),
  );

  return router;
}

const router = createApiRouter();

export default router;


