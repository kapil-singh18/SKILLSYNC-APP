import { Router } from 'express';
import {
  JOB_DAILY_QUOTA_CEILING,
  JOB_SEARCH_HOURLY_LIMIT,
} from '../config/jobs.js';
import { createJobController } from '../controllers/jobController.js';
import { protect, requireVerified } from '../middleware/auth.js';
import {
  createJobReadLimiter,
  createJobSearchLimiter,
} from '../middleware/rateLimiter.js';
import validate from '../middleware/validate.js';
import {
  jobIdParamsSchema,
  listSavedJobsSchema,
  savedIdParamsSchema,
  saveJobSchema,
  searchJobsSchema,
  suggestedJobsSchema,
  updateJobPreferencesSchema,
} from '../validators/jobValidator.js';

export function createJobRoutes({
  adzunaClient,
  geminiClient,
  jobSearchRateLimitMax = JOB_SEARCH_HOURLY_LIMIT,
  jobDailyQuotaLimit = JOB_DAILY_QUOTA_CEILING,
} = {}) {
  const router = Router();
  const controller = createJobController({
    adzunaClient,
    geminiClient,
    dailyQuotaCeiling: jobDailyQuotaLimit,
  });

  const searchLimiter = createJobSearchLimiter(jobSearchRateLimitMax);
  const readLimiter = createJobReadLimiter(120);

  router.use(protect, requireVerified);

  router.get(
    '/search',
    searchLimiter,
    validate(searchJobsSchema),
    controller.search,
  );
  router.get(
    '/suggested',
    readLimiter,
    validate(suggestedJobsSchema),
    controller.suggested,
  );
  router.get(
    '/saved',
    readLimiter,
    validate(listSavedJobsSchema),
    controller.listSaved,
  );
  router.post(
    '/saved',
    readLimiter,
    validate(saveJobSchema),
    controller.save,
  );
  router.delete(
    '/saved/:savedId',
    readLimiter,
    validate(savedIdParamsSchema),
    controller.unsave,
  );
  router.get('/preferences', readLimiter, controller.getPreferences);
  router.put(
    '/preferences',
    readLimiter,
    validate(updateJobPreferencesSchema),
    controller.updatePreferences,
  );
  router.get(
    '/:id',
    readLimiter,
    validate(jobIdParamsSchema),
    controller.getDetail,
  );
  router.post(
    '/:id/explain',
    readLimiter,
    validate(jobIdParamsSchema),
    controller.explain,
  );

  return router;
}

export default createJobRoutes;
