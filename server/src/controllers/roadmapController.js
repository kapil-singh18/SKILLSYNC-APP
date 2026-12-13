import defaultGeminiClient from '../services/ai/geminiClient.js';
import { createRoadmapService } from '../services/roadmapService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export function createRoadmapController(geminiClient = defaultGeminiClient) {
  const service = createRoadmapService(geminiClient);

  return {
    getSuggestions: asyncHandler(async (req, res) => {
      const data = service.getSuggestions(req.user);
      return sendSuccess(res, data);
    }),

    generate: asyncHandler(async (req, res) => {
      const roadmap = await service.generateRoadmap(req.user, req.body);
      return sendSuccess(res, { roadmap }, 201);
    }),

    list: asyncHandler(async (req, res) => {
      const data = await service.listRoadmaps(req.user._id, req.query);
      return sendSuccess(res, data);
    }),

    getById: asyncHandler(async (req, res) => {
      const roadmap = await service.getRoadmapById(req.user._id, req.params.id);
      return sendSuccess(res, { roadmap });
    }),

    toggleStep: asyncHandler(async (req, res) => {
      const data = await service.toggleStep(
        req.user._id,
        req.params.id,
        req.params.stepId,
        req.body.completed,
      );
      return sendSuccess(res, data);
    }),

    updateStatus: asyncHandler(async (req, res) => {
      const data = await service.updateRoadmapStatus(
        req.user._id,
        req.params.id,
        req.body.status,
      );
      return sendSuccess(res, data);
    }),

    remove: asyncHandler(async (req, res) => {
      const data = await service.deleteRoadmap(req.user._id, req.params.id);
      return sendSuccess(res, data);
    }),
  };
}

export default createRoadmapController();
