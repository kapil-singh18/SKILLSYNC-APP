import { createJobService } from '../services/jobService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export function createJobController(serviceOptions = {}) {
  const jobService = createJobService(serviceOptions);

  return {
    search: asyncHandler(async (req, res) => {
      const data = await jobService.searchJobs(req.user._id, req.query);
      return sendSuccess(res, data);
    }),

    suggested: asyncHandler(async (req, res) => {
      const data = await jobService.getSuggestedJobs(req.user._id, req.query);
      return sendSuccess(res, data);
    }),

    getDetail: asyncHandler(async (req, res) => {
      const data = await jobService.getJobDetail(req.user._id, req.params.id);
      return sendSuccess(res, data);
    }),

    explain: asyncHandler(async (req, res) => {
      const data = await jobService.explainJobFit(req.user._id, req.params.id);
      return sendSuccess(res, data);
    }),

    listSaved: asyncHandler(async (req, res) => {
      const data = await jobService.listSavedJobs(req.user._id, req.query);
      return sendSuccess(res, data);
    }),

    save: asyncHandler(async (req, res) => {
      const data = await jobService.saveJob(req.user._id, req.body.jobId);
      return sendSuccess(res, data, data.alreadySaved ? 200 : 201);
    }),

    unsave: asyncHandler(async (req, res) => {
      const data = await jobService.unsaveJob(req.user._id, req.params.savedId);
      return sendSuccess(res, data);
    }),

    getPreferences: asyncHandler(async (req, res) => {
      const data = await jobService.getPreferences(req.user._id);
      return sendSuccess(res, data);
    }),

    updatePreferences: asyncHandler(async (req, res) => {
      const data = await jobService.updatePreferences(req.user._id, req.body);
      return sendSuccess(res, data);
    }),
  };
}

export default createJobController();
