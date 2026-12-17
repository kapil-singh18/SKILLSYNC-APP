import opportunityService from '../services/opportunityService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export function createOpportunityController(service = opportunityService) {
  return {
    browse: asyncHandler(async (req, res) => {
      const data = await service.browseOpportunities(req.user, req.query);
      return sendSuccess(res, data);
    }),

    mine: asyncHandler(async (req, res) => {
      const data = await service.getMyOpportunities(req.user);
      return sendSuccess(res, data);
    }),

    getDetail: asyncHandler(async (req, res) => {
      const data = await service.getOpportunityDetail(req.user, req.params.id);
      return sendSuccess(res, data);
    }),

    create: asyncHandler(async (req, res) => {
      const data = await service.createOpportunity(req.user, req.body);
      return sendSuccess(res, data, 201);
    }),

    update: asyncHandler(async (req, res) => {
      const data = await service.updateOpportunity(
        req.user,
        req.params.id,
        req.body,
      );
      return sendSuccess(res, data);
    }),

    updateStatus: asyncHandler(async (req, res) => {
      const data = await service.updateOpportunityStatus(
        req.user,
        req.params.id,
        req.body.status,
      );
      return sendSuccess(res, data);
    }),

    report: asyncHandler(async (req, res) => {
      const data = await service.reportOpportunity(
        req.user,
        req.params.id,
        req.body,
      );
      return sendSuccess(res, data, 201);
    }),
  };
}

export default createOpportunityController();
