import {
  blockUser,
  listBlockedUsers,
  unblockUser,
} from '../services/blockService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const createBlock = asyncHandler(async (req, res) => {
  const data = await blockUser(req.user._id, req.params.userId);
  return sendSuccess(res, data, 201);
});

export const removeBlock = asyncHandler(async (req, res) => {
  const data = await unblockUser(req.user._id, req.params.userId);
  return sendSuccess(res, data);
});

export const listBlocks = asyncHandler(async (req, res) => {
  const data = await listBlockedUsers(req.user._id);
  return sendSuccess(res, data);
});
