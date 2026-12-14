import { Router } from 'express';
import {
  RESUME_UPLOAD_RATE_LIMIT_DAY,
  RESUME_UPLOAD_RATE_LIMIT_HOUR,
} from '../config/resumes.js';
import { createResumeController } from '../controllers/resumeController.js';
import { protect, requireVerified } from '../middleware/auth.js';
import {
  createResumeReadLimiter,
  createResumeUploadDailyLimiter,
  createResumeUploadHourlyLimiter,
} from '../middleware/rateLimiter.js';
import { uploadResumeMiddleware } from '../middleware/upload.js';
import validate from '../middleware/validate.js';
import {
  importResumeSkillsSchema,
  resumeIdParamsSchema,
  updateResumeSchema,
  uploadResumeSchema,
} from '../validators/resumeValidator.js';

export function createResumeRoutes({
  uploadService,
  geminiClient,
  resumeUploadHourlyRateLimitMax = RESUME_UPLOAD_RATE_LIMIT_HOUR,
  resumeUploadDailyRateLimitMax = RESUME_UPLOAD_RATE_LIMIT_DAY,
  resumeParseOptions,
  resumeAnalysisTimeoutMs,
} = {}) {
  const router = Router();
  const controller = createResumeController({
    uploadService,
    geminiClient,
    parseOptions: resumeParseOptions,
    analysisTimeoutMs: resumeAnalysisTimeoutMs,
  });

  const hourlyUploadLimiter = createResumeUploadHourlyLimiter(
    resumeUploadHourlyRateLimitMax,
  );
  const dailyUploadLimiter = createResumeUploadDailyLimiter(
    resumeUploadDailyRateLimitMax,
  );
  const readLimiter = createResumeReadLimiter(120);

  router.use(protect, requireVerified);

  router.get('/primary-summary', readLimiter, controller.getPrimarySummary);
  router.get('/', readLimiter, controller.list);
  router.post(
    '/',
    hourlyUploadLimiter,
    dailyUploadLimiter,
    uploadResumeMiddleware,
    validate(uploadResumeSchema),
    controller.upload,
  );
  router.get(
    '/:id',
    readLimiter,
    validate(resumeIdParamsSchema),
    controller.getById,
  );
  router.patch(
    '/:id',
    readLimiter,
    validate(updateResumeSchema),
    controller.update,
  );
  router.delete(
    '/:id',
    readLimiter,
    validate(resumeIdParamsSchema),
    controller.remove,
  );
  router.post(
    '/:id/analyze',
    readLimiter,
    validate(resumeIdParamsSchema),
    controller.analyze,
  );
  router.get(
    '/:id/download-url',
    readLimiter,
    validate(resumeIdParamsSchema),
    controller.getDownloadUrl,
  );
  router.post(
    '/:id/import-skills',
    readLimiter,
    validate(importResumeSkillsSchema),
    controller.importSkills,
  );

  return router;
}

export default createResumeRoutes;
