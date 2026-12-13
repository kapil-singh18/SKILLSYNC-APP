import { Router } from 'express';
import { createMatchingController } from '../controllers/matchingController.js';
import { protect, requireVerified } from '../middleware/auth.js';
import { createNetworkReadLimiter } from '../middleware/rateLimiter.js';
import validate from '../middleware/validate.js';
import {
  discoverMatchesSchema,
  targetUserParamsSchema,
} from '../validators/matchingValidator.js';

export function createMatchingRoutes({ geminiClient } = {}) {
  const router = Router();
  const controller = createMatchingController(geminiClient);
  const readLimiter = createNetworkReadLimiter(120);

  router.use(protect, requireVerified);

  router.get(
    '/discover',
    readLimiter,
    validate(discoverMatchesSchema),
    controller.discover,
  );
  router.post(
    '/:userId/dismiss',
    readLimiter,
    validate(targetUserParamsSchema),
    controller.dismiss,
  );
  router.delete('/dismissed', readLimiter, controller.resetDismissed);

  return router;
}

export default createMatchingRoutes;
