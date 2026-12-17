import { Router } from 'express';
import { createApplicationController } from '../controllers/applicationController.js';
import { protect, requireVerified } from '../middleware/auth.js';
import {
  createApplicationWriteLimiter,
  createOpportunityReadLimiter,
} from '../middleware/rateLimiter.js';
import validate from '../middleware/validate.js';
import {
  applicationIdParamsSchema,
  createTrackedApplicationSchema,
  listApplicationsSchema,
  updateApplicationStatusSchema,
  updatePosterNotesSchema,
  updateTrackedApplicationSchema,
} from '../validators/applicationValidator.js';

export function createApplicationRoutes({
  uploadService,
  opportunityReadRateLimitMax = 180,
  applicationWriteRateLimitMax = 60,
} = {}) {
  const router = Router();
  const controller = createApplicationController({ uploadService });

  const readLimiter = createOpportunityReadLimiter(opportunityReadRateLimitMax);
  const writeLimiter = createApplicationWriteLimiter(
    applicationWriteRateLimitMax,
  );

  router.use(protect, requireVerified);

  router.get('/summary', readLimiter, controller.summary);
  router.get(
    '/',
    readLimiter,
    validate(listApplicationsSchema),
    controller.list,
  );
  router.post(
    '/',
    writeLimiter,
    validate(createTrackedApplicationSchema),
    controller.createTracked,
  );

  router.patch(
    '/:id',
    writeLimiter,
    validate(updateTrackedApplicationSchema),
    controller.updateTracked,
  );
  router.delete(
    '/:id',
    writeLimiter,
    validate(applicationIdParamsSchema),
    controller.removeTracked,
  );
  router.post(
    '/:id/withdraw',
    writeLimiter,
    validate(applicationIdParamsSchema),
    controller.withdraw,
  );
  router.patch(
    '/:id/status',
    writeLimiter,
    validate(updateApplicationStatusSchema),
    controller.updateStatus,
  );
  router.patch(
    '/:id/notes',
    writeLimiter,
    validate(updatePosterNotesSchema),
    controller.updatePosterNotes,
  );
  router.get(
    '/:id/resume-url',
    readLimiter,
    validate(applicationIdParamsSchema),
    controller.getResumeSignedUrl,
  );

  return router;
}

export default createApplicationRoutes;
