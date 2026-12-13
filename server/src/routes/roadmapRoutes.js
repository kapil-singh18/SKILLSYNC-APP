import { Router } from 'express';
import {
  ROADMAP_GEN_RATE_LIMIT_DAY,
  ROADMAP_GEN_RATE_LIMIT_HOUR,
} from '../config/roadmaps.js';
import { createRoadmapController } from '../controllers/roadmapController.js';
import { protect, requireVerified } from '../middleware/auth.js';
import {
  createRoadmapDailyLimiter,
  createRoadmapHourlyLimiter,
  createRoadmapReadLimiter,
} from '../middleware/rateLimiter.js';
import validate from '../middleware/validate.js';
import {
  generateRoadmapSchema,
  listRoadmapsSchema,
  roadmapIdParamsSchema,
  toggleStepSchema,
  updateRoadmapStatusSchema,
} from '../validators/roadmapValidator.js';

export function createRoadmapRoutes({
  geminiClient,
  roadmapHourlyRateLimitMax = ROADMAP_GEN_RATE_LIMIT_HOUR,
  roadmapDailyRateLimitMax = ROADMAP_GEN_RATE_LIMIT_DAY,
} = {}) {
  const router = Router();
  const controller = createRoadmapController(geminiClient);
  const hourlyLimiter = createRoadmapHourlyLimiter(roadmapHourlyRateLimitMax);
  const dailyLimiter = createRoadmapDailyLimiter(roadmapDailyRateLimitMax);
  const readLimiter = createRoadmapReadLimiter(120);

  router.use(protect, requireVerified);

  router.get('/suggestions', readLimiter, controller.getSuggestions);
  router.get('/', readLimiter, validate(listRoadmapsSchema), controller.list);
  router.post(
    '/',
    hourlyLimiter,
    dailyLimiter,
    validate(generateRoadmapSchema),
    controller.generate,
  );
  router.get(
    '/:id',
    readLimiter,
    validate(roadmapIdParamsSchema),
    controller.getById,
  );
  router.patch(
    '/:id/steps/:stepId',
    readLimiter,
    validate(toggleStepSchema),
    controller.toggleStep,
  );
  router.patch(
    '/:id',
    readLimiter,
    validate(updateRoadmapStatusSchema),
    controller.updateStatus,
  );
  router.delete(
    '/:id',
    readLimiter,
    validate(roadmapIdParamsSchema),
    controller.remove,
  );

  return router;
}

export default createRoadmapRoutes;
