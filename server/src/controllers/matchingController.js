import defaultGeminiClient from '../services/ai/geminiClient.js';
import { createMatchingService } from '../services/matchingService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export function createMatchingController(geminiClient = defaultGeminiClient) {
  const service = createMatchingService(geminiClient);

  return {
    discover: asyncHandler(async (req, res) => {
      const { data, meta } = await service.discoverMatches(req.user, req.query);
      return sendSuccess(res, data, 200, meta);
    }),

    dismiss: asyncHandler(async (req, res) => {
      const data = await service.dismissCandidate(
        req.user._id,
        req.params.userId,
      );
      return sendSuccess(res, data);
    }),

    resetDismissed: asyncHandler(async (req, res) => {
      const data = await service.resetDismissed(req.user._id);
      return sendSuccess(res, data);
    }),
  };
}

export default createMatchingController();
