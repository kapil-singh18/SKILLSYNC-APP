import { Router } from 'express';
import { createDashboardController } from '../controllers/dashboardController.js';
import { protect, requireVerified } from '../middleware/auth.js';
import { createDashboardSummaryLimiter } from '../middleware/rateLimiter.js';

export function createDashboardRoutes({
  dashboardRateLimitMax = 30,
  dashboardSectionTimeoutMs,
  dashboardSectionRunners,
} = {}) {
  const router = Router();
  const controller = createDashboardController({
    sectionTimeoutMs: dashboardSectionTimeoutMs,
    sectionRunners: dashboardSectionRunners,
  });
  const limiter = createDashboardSummaryLimiter(dashboardRateLimitMax);

  router.use(protect, requireVerified);

  router.get('/summary', limiter, controller.getSummary);

  return router;
}

export default createDashboardRoutes;
