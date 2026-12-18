import { Router } from 'express';
import {
  SESSION_READ_RATE_LIMIT_MAX,
  SESSION_WRITE_RATE_LIMIT_MAX,
} from '../config/sessions.js';
import { createSessionController } from '../controllers/sessionController.js';
import { protect, requireVerified } from '../middleware/auth.js';
import {
  createSessionReadLimiter,
  createSessionWriteLimiter,
} from '../middleware/rateLimiter.js';
import validate from '../middleware/validate.js';
import {
  cancelSessionSchema,
  completeSessionSchema,
  confirmSessionSchema,
  createSessionSchema,
  declineSessionSchema,
  listSessionsQuerySchema,
  sessionIdParamsSchema,
  slotsQuerySchema,
} from '../validators/sessionValidator.js';

export function createSessionRoutes({
  sessionReadRateLimitMax = SESSION_READ_RATE_LIMIT_MAX,
  sessionWriteRateLimitMax = SESSION_WRITE_RATE_LIMIT_MAX,
} = {}) {
  const router = Router();
  const controller = createSessionController();
  const readLimiter = createSessionReadLimiter(sessionReadRateLimitMax);
  const writeLimiter = createSessionWriteLimiter(sessionWriteRateLimitMax);

  router.use(protect, requireVerified);

  router.get('/summary', readLimiter, controller.getSummary);
  router.get('/mentors/bookable', readLimiter, controller.getBookableMentors);
  router.get(
    '/mentors/:mentorId/slots',
    readLimiter,
    validate(slotsQuerySchema),
    controller.getMentorSlots,
  );

  router.post(
    '/',
    writeLimiter,
    validate(createSessionSchema),
    controller.book,
  );
  router.get(
    '/',
    readLimiter,
    validate(listSessionsQuerySchema),
    controller.list,
  );

  router.get(
    '/:id',
    readLimiter,
    validate(sessionIdParamsSchema),
    controller.getById,
  );
  router.get(
    '/:id/ics',
    readLimiter,
    validate(sessionIdParamsSchema),
    controller.getIcs,
  );

  router.post(
    '/:id/confirm',
    writeLimiter,
    validate(confirmSessionSchema),
    controller.confirm,
  );
  router.post(
    '/:id/decline',
    writeLimiter,
    validate(declineSessionSchema),
    controller.decline,
  );
  router.post(
    '/:id/cancel',
    writeLimiter,
    validate(cancelSessionSchema),
    controller.cancel,
  );
  router.post(
    '/:id/complete',
    writeLimiter,
    validate(completeSessionSchema),
    controller.complete,
  );
  router.post(
    '/:id/no-show',
    writeLimiter,
    validate(completeSessionSchema),
    controller.markNoShow,
  );

  return router;
}

export default createSessionRoutes;
