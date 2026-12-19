import { Router } from 'express';
import { createSearchController } from '../controllers/searchController.js';
import { protect, requireVerified } from '../middleware/auth.js';
import { createSearchLimiter } from '../middleware/rateLimiter.js';
import validate from '../middleware/validate.js';
import { globalSearchSchema } from '../validators/searchValidator.js';

export default function createSearchRoutes({
  searchRateLimitMax,
  searchTypeTimeoutMs,
  searchTypeRunners,
} = {}) {
  const router = Router();
  const controller = createSearchController({
    searchTypeTimeoutMs,
    searchTypeRunners,
  });
  const searchLimiter = createSearchLimiter(searchRateLimitMax);

  router.use(protect, requireVerified);

  router.get(
    '/',
    searchLimiter,
    validate(globalSearchSchema),
    controller.search,
  );

  return router;
}
