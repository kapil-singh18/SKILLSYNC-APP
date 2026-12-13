import {
  deleteMessage,
  getDmMessages,
  getOrCreateConversation,
  getPresenceForUser,
  getRoomMessages,
  getUnreadSummary,
  listConversations,
  markAsRead,
} from '../services/chat/chatService.js';
import {
  archiveRoom,
  browsePublicRooms,
  createRoom,
  getRoomDetail,
  joinPublicRoom,
  joinRoomByCode,
  leaveRoom,
  listMyRooms,
  regenerateRoomInviteCode,
  removeRoomMember,
  transferRoomOwnership,
  updateRoom,
} from '../services/chat/roomService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const getConversations = asyncHandler(async (req, res) => {
  const data = await listConversations(req.user._id);
  return sendSuccess(res, data);
});

export const openOrCreateConversation = asyncHandler(async (req, res) => {
  const data = await getOrCreateConversation(req.user._id, req.params.userId);
  return sendSuccess(res, data);
});

export const listDmMessages = asyncHandler(async (req, res) => {
  const data = await getDmMessages(req.user._id, req.params.userId, req.query);
  return sendSuccess(res, data);
});

export const getMyRooms = asyncHandler(async (req, res) => {
  const data = await listMyRooms(req.user._id);
  return sendSuccess(res, data);
});

export const getBrowseRooms = asyncHandler(async (req, res) => {
  const data = await browsePublicRooms(req.user._id, req.query);
  return sendSuccess(res, data);
});

export const postRoom = asyncHandler(async (req, res) => {
  const data = await createRoom(req.user, req.body);
  return sendSuccess(res, data, 201);
});

export const getRoom = asyncHandler(async (req, res) => {
  const data = await getRoomDetail(req.user, req.params.id);
  return sendSuccess(res, data);
});

export const postJoinPublicRoom = asyncHandler(async (req, res) => {
  const data = await joinPublicRoom(req.user, req.params.id);
  return sendSuccess(res, data);
});

export const postJoinRoomByCode = asyncHandler(async (req, res) => {
  const data = await joinRoomByCode(req.user, req.body.code);
  return sendSuccess(res, data);
});

export const postLeaveRoom = asyncHandler(async (req, res) => {
  const data = await leaveRoom(req.user, req.params.id);
  return sendSuccess(res, data);
});

export const postTransferOwnership = asyncHandler(async (req, res) => {
  const data = await transferRoomOwnership(
    req.user,
    req.params.id,
    req.body.userId,
  );
  return sendSuccess(res, data);
});

export const patchRoom = asyncHandler(async (req, res) => {
  const data = await updateRoom(req.user, req.params.id, req.body);
  return sendSuccess(res, data);
});

export const postRegenerateCode = asyncHandler(async (req, res) => {
  const data = await regenerateRoomInviteCode(req.user, req.params.id);
  return sendSuccess(res, data);
});

export const deleteRoomMember = asyncHandler(async (req, res) => {
  const data = await removeRoomMember(
    req.user,
    req.params.id,
    req.params.userId,
  );
  return sendSuccess(res, data);
});

export const deleteRoom = asyncHandler(async (req, res) => {
  const data = await archiveRoom(req.user, req.params.id);
  return sendSuccess(res, data);
});

export const listRoomMessages = asyncHandler(async (req, res) => {
  const data = await getRoomMessages(req.user, req.params.id, req.query);
  return sendSuccess(res, data);
});

export const removeMessage = asyncHandler(async (req, res) => {
  const data = await deleteMessage(req.user, req.params.id);
  return sendSuccess(res, data);
});

export const postMarkRead = asyncHandler(async (req, res) => {
  const data = await markAsRead(req.user._id, req.body);
  return sendSuccess(res, data);
});

export const getChatUnreadSummary = asyncHandler(async (req, res) => {
  const data = await getUnreadSummary(req.user._id);
  return sendSuccess(res, data);
});

export const getPresence = asyncHandler(async (req, res) => {
  const data = await getPresenceForUser(req.user._id, req.query.ids);
  return sendSuccess(res, data);
});
