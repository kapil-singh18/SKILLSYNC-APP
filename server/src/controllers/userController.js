import { getPublicProfileById } from '../services/profileService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const getPublicProfile = asyncHandler(async (req, res) => {
  const user = await getPublicProfileById(req.params.id, req.user?._id);
  return sendSuccess(res, { user });
});
