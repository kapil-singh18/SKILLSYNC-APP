import defaultGeminiClient from '../services/ai/geminiClient.js';
import { createAssessmentService } from '../services/assessmentService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export function createAssessmentController(geminiClient = defaultGeminiClient) {
  const service = createAssessmentService(geminiClient);

  return {
    getSkills: asyncHandler(async (req, res) => {
      const data = await service.getUserAssessmentSkills(req.user);
      return sendSuccess(res, data);
    }),

    start: asyncHandler(async (req, res) => {
      const data = await service.startAssessment(req.user, req.body);
      return sendSuccess(res, data, 201);
    }),

    getAttempt: asyncHandler(async (req, res) => {
      const data = await service.getAttemptForUser(req.user._id, req.params.id);
      return sendSuccess(res, data);
    }),

    saveAnswers: asyncHandler(async (req, res) => {
      const data = await service.saveAttemptAnswers(
        req.user._id,
        req.params.id,
        req.body.answers,
      );
      return sendSuccess(res, data);
    }),

    submitAttempt: asyncHandler(async (req, res) => {
      const data = await service.submitAttempt(
        req.user._id,
        req.params.id,
        req.body?.answers,
      );
      return sendSuccess(res, data);
    }),

    listAttempts: asyncHandler(async (req, res) => {
      const data = await service.listAttemptHistory(req.user._id, req.query);
      return sendSuccess(res, data);
    }),

    reportQuestion: asyncHandler(async (req, res) => {
      const data = await service.reportQuestion(
        req.user._id,
        req.params.id,
        req.body.reason,
      );
      return sendSuccess(res, data, 201);
    }),
  };
}

export default createAssessmentController();
