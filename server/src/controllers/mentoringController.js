import * as mentoringService from '../services/mentoringService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export function createMentoringController(service = mentoringService) {
  return {
    getSettings: asyncHandler(async (req, res) => {
      const data = await service.getSettings(req.user);
      return sendSuccess(res, data);
    }),

    updateSettings: asyncHandler(async (req, res) => {
      const data = await service.updateSettings(req.user, req.body);
      return sendSuccess(res, data);
    }),

    getAvailability: asyncHandler(async (req, res) => {
      const data = await service.getAvailability(req.user);
      return sendSuccess(res, data);
    }),

    replaceAvailability: asyncHandler(async (req, res) => {
      const data = await service.replaceAvailability(req.user, req.body);
      return sendSuccess(res, data);
    }),

    listExceptions: asyncHandler(async (req, res) => {
      const data = await service.listExceptions(req.user);
      return sendSuccess(res, data);
    }),

    createException: asyncHandler(async (req, res) => {
      const data = await service.createException(req.user, req.body);
      return sendSuccess(res, data, 201);
    }),

    deleteException: asyncHandler(async (req, res) => {
      const data = await service.deleteException(req.user, req.params.id);
      return sendSuccess(res, data);
    }),
  };
}

export default createMentoringController();
