import { createDashboardService } from '../services/dashboardService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export function createDashboardController({
  sectionTimeoutMs,
  sectionRunners,
} = {}) {
  const service = createDashboardService({ sectionTimeoutMs, sectionRunners });

  return {
    getSummary: asyncHandler(async (req, res) => {
      const data = await service.getSummary(req.user);
      return sendSuccess(res, data);
    }),
  };
}

export default createDashboardController();
