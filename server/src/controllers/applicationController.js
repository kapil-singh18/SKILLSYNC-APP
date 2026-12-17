import { createApplicationService } from '../services/applicationService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export function createApplicationController(serviceOptions = {}) {
  const applicationService = createApplicationService(serviceOptions);

  return {
    summary: asyncHandler(async (req, res) => {
      const data = await applicationService.getApplicationSummary(req.user);
      return sendSuccess(res, data);
    }),

    list: asyncHandler(async (req, res) => {
      const data = await applicationService.listApplications(req.user, req.query);
      return sendSuccess(res, data);
    }),

    createTracked: asyncHandler(async (req, res) => {
      const data = await applicationService.createTrackedApplication(
        req.user,
        req.body,
      );
      return sendSuccess(res, data, 201);
    }),

    updateTracked: asyncHandler(async (req, res) => {
      const data = await applicationService.updateTrackedApplication(
        req.user,
        req.params.id,
        req.body,
      );
      return sendSuccess(res, data);
    }),

    removeTracked: asyncHandler(async (req, res) => {
      const data = await applicationService.deleteTrackedApplication(
        req.user,
        req.params.id,
      );
      return sendSuccess(res, data);
    }),

    apply: asyncHandler(async (req, res) => {
      const data = await applicationService.applyToOpportunity(
        req.user,
        req.params.id,
        req.body,
      );
      return sendSuccess(res, data, 201);
    }),

    withdraw: asyncHandler(async (req, res) => {
      const data = await applicationService.withdrawApplication(
        req.user,
        req.params.id,
      );
      return sendSuccess(res, data);
    }),

    listApplicants: asyncHandler(async (req, res) => {
      const data = await applicationService.listOpportunityApplicants(
        req.user,
        req.params.id,
        req.query,
      );
      return sendSuccess(res, data);
    }),

    updateStatus: asyncHandler(async (req, res) => {
      const data = await applicationService.updateOpportunityApplicationStatus(
        req.user,
        req.params.id,
        req.body,
      );
      return sendSuccess(res, data);
    }),

    updatePosterNotes: asyncHandler(async (req, res) => {
      const data = await applicationService.updatePosterNotes(
        req.user,
        req.params.id,
        req.body,
      );
      return sendSuccess(res, data);
    }),

    getResumeSignedUrl: asyncHandler(async (req, res) => {
      const data = await applicationService.getApplicationResumeSignedUrl(
        req.user,
        req.params.id,
      );
      return sendSuccess(res, data);
    }),
  };
}

export default createApplicationController();
