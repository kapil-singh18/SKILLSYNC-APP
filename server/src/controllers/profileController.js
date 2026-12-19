import defaultUploadService from '../services/uploadService.js';
import {
  getOwnProfile,
  removeAvatarForUser,
  setAvatarForUser,
  switchUserRole,
  updateOwnProfile,
  updateUserOnboarding,
} from '../services/profileService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export function createProfileController(uploadService = defaultUploadService) {
  return {
    getProfile: asyncHandler(async (req, res) => {
      const data = getOwnProfile(req.user);
      return sendSuccess(res, data);
    }),

    updateProfile: asyncHandler(async (req, res) => {
      const data = await updateOwnProfile(req.user, req.body);
      return sendSuccess(res, data);
    }),

    switchRole: asyncHandler(async (req, res) => {
      const data = await switchUserRole(req.user, req.body);
      return sendSuccess(res, data);
    }),

    updateOnboarding: asyncHandler(async (req, res) => {
      const data = await updateUserOnboarding(req.user, req.body);
      return sendSuccess(res, data);
    }),

    uploadAvatar: asyncHandler(async (req, res) => {
      const data = await setAvatarForUser(req.user, req.file.buffer, uploadService);
      return sendSuccess(res, data);
    }),

    deleteAvatar: asyncHandler(async (req, res) => {
      const data = await removeAvatarForUser(req.user, uploadService);
      return sendSuccess(res, data);
    }),
  };
}

export default createProfileController();
