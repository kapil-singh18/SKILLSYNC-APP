import { Router } from 'express';
import { createApplicationController } from '../controllers/applicationController.js';
import { createOpportunityController } from '../controllers/opportunityController.js';
import { protect, requireVerified } from '../middleware/auth.js';
import {
  createApplicationWriteLimiter,
  createOpportunityReadLimiter,
  createOpportunityWriteLimiter,
} from '../middleware/rateLimiter.js';
import validate from '../middleware/validate.js';
import {
  applyToOpportunitySchema,
  listOpportunityApplicantsSchema,
} from '../validators/applicationValidator.js';
import {
  browseOpportunitiesSchema,
  createOpportunitySchema,
  opportunityIdParamsSchema,
  reportOpportunitySchema,
  updateOpportunitySchema,
  updateOpportunityStatusSchema,
} from '../validators/opportunityValidator.js';

export function createOpportunityRoutes({
  uploadService,
  opportunityReadRateLimitMax = 180,
  opportunityWriteRateLimitMax = 30,
  applicationWriteRateLimitMax = 60,
} = {}) {
  const router = Router();
  const oppController = createOpportunityController();
  const appController = createApplicationController({ uploadService });

  const readLimiter = createOpportunityReadLimiter(opportunityReadRateLimitMax);
  const writeLimiter = createOpportunityWriteLimiter(
    opportunityWriteRateLimitMax,
  );
  const appWriteLimiter = createApplicationWriteLimiter(
    applicationWriteRateLimitMax,
  );

  router.use(protect, requireVerified);

  router.get(
    '/',
    readLimiter,
    validate(browseOpportunitiesSchema),
    oppController.browse,
  );
  router.get('/mine', readLimiter, oppController.mine);
  router.post(
    '/',
    writeLimiter,
    validate(createOpportunitySchema),
    oppController.create,
  );

  router.get(
    '/:id/applicants',
    readLimiter,
    validate(listOpportunityApplicantsSchema),
    appController.listApplicants,
  );
  router.post(
    '/:id/apply',
    appWriteLimiter,
    validate(applyToOpportunitySchema),
    appController.apply,
  );

  router.get(
    '/:id',
    readLimiter,
    validate(opportunityIdParamsSchema),
    oppController.getDetail,
  );
  router.patch(
    '/:id',
    writeLimiter,
    validate(updateOpportunitySchema),
    oppController.update,
  );
  router.patch(
    '/:id/status',
    writeLimiter,
    validate(updateOpportunityStatusSchema),
    oppController.updateStatus,
  );
  router.post(
    '/:id/report',
    writeLimiter,
    validate(reportOpportunitySchema),
    oppController.report,
  );

  return router;
}

export default createOpportunityRoutes;
