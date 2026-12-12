import { suggestSkills } from '../services/profileService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const getSkillSuggestions = asyncHandler(async (req, res) => {
  const skills = await suggestSkills(req.query.q);
  return sendSuccess(res, { skills });
});
