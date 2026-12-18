import { Router } from 'express';
import {
  SESSION_READ_RATE_LIMIT_MAX,
  SESSION_WRITE_RATE_LIMIT_MAX,
} from '../config/sessions.js';
import { createMentoringController } from '../controllers/mentoringController.js';
import { authorize, protect, requireVerified } from '../middleware/auth.js';
import {
  createSessionReadLimiter,
  createSessionWriteLimiter,
} from '../middleware/rateLimiter.js';
import validate from '../middleware/validate.js';
import {
  createExceptionSchema,
  exceptionIdParamsSchema,
  putAvailabilitySchema,
  updateMentorSettingsSchema,
} from '../validators/mentoringValidator.js';

export function createMentoringRoutes({
  sessionReadRateLimitMax = SESSION_READ_RATE_LIMIT_MAX,
  sessionWriteRateLimitMax = SESSION_WRITE_RATE_LIMIT_MAX,
} = {}) {
  const router = Router();
  const controller = createMentoringController();
  const readLimiter = createSessionReadLimiter(sessionReadRateLimitMax);
  const writeLimiter = createSessionWriteLimiter(sessionWriteRateLimitMax);

  router.use(protect, requireVerified, authorize('mentor'));

  router.get('/settings', readLimiter, controller.getSettings);
  router.put(
    '/settings',
    writeLimiter,
    validate(updateMentorSettingsSchema),
    controller.updateSettings,
  );

  router.get('/availability', readLimiter, controller.getAvailability);
  router.put(
    '/availability',
    writeLimiter,
    validate(putAvailabilitySchema),
    controller.replaceAvailability,
  );

  router.get('/availability/exceptions', readLimiter, controller.listExceptions);
  router.post(
    '/availability/exceptions',
    writeLimiter,
    validate(createExceptionSchema),
    controller.createException,
  );
  router.delete(
    '/availability/exceptions/:id',
    writeLimiter,
    validate(exceptionIdParamsSchema),
    controller.deleteException,
  );

  return router;
}

export default createMentoringRoutes;
