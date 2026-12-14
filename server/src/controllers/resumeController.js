import { createResumeService } from '../services/resumeService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export function createResumeController(serviceOptions = {}) {
  const resumeService = createResumeService(serviceOptions);

  return {
    upload: asyncHandler(async (req, res) => {
      const data = await resumeService.uploadResume(
        req.user,
        req.resumeFile,
        req.body?.label,
      );
      return sendSuccess(res, data, 201);
    }),

    list: asyncHandler(async (req, res) => {
      const data = await resumeService.listResumes(req.user._id);
      return sendSuccess(res, data);
    }),

    getPrimarySummary: asyncHandler(async (req, res) => {
      const data = await resumeService.getPrimarySummary(req.user._id);
      return sendSuccess(res, data);
    }),

    getById: asyncHandler(async (req, res) => {
      const data = await resumeService.getResumeById(req.user._id, req.params.id);
      return sendSuccess(res, data);
    }),

    update: asyncHandler(async (req, res) => {
      const data = await resumeService.updateResume(
        req.user._id,
        req.params.id,
        req.body,
      );
      return sendSuccess(res, data);
    }),

    remove: asyncHandler(async (req, res) => {
      const data = await resumeService.deleteResume(req.user._id, req.params.id);
      return sendSuccess(res, data);
    }),

    analyze: asyncHandler(async (req, res) => {
      const data = await resumeService.analyzeResume(req.user._id, req.params.id);
      return sendSuccess(res, data);
    }),

    getDownloadUrl: asyncHandler(async (req, res) => {
      const data = await resumeService.getDownloadUrl(
        req.user._id,
        req.params.id,
      );
      return sendSuccess(res, data);
    }),

    importSkills: asyncHandler(async (req, res) => {
      const data = await resumeService.importSkillsToProfile(
        req.user,
        req.params.id,
        req.body,
      );
      return sendSuccess(res, data);
    }),
  };
}

export default createResumeController();
