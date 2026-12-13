import { Router } from 'express';
import {
  CHAT_READ_RATE_LIMIT,
  ROOM_JOIN_BY_CODE_LIMIT_HOUR,
} from '../config/chat.js';
import {
  deleteRoom,
  deleteRoomMember,
  getBrowseRooms,
  getChatUnreadSummary,
  getConversations,
  getMyRooms,
  getPresence,
  getRoom,
  listDmMessages,
  listRoomMessages,
  openOrCreateConversation,
  patchRoom,
  postJoinPublicRoom,
  postJoinRoomByCode,
  postLeaveRoom,
  postMarkRead,
  postRegenerateCode,
  postRoom,
  postTransferOwnership,
  removeMessage,
} from '../controllers/chatController.js';
import { protect, requireVerified } from '../middleware/auth.js';
import {
  createChatReadLimiter,
  createCountPollLimiter,
  createRoomCodeJoinLimiter,
} from '../middleware/rateLimiter.js';
import validate from '../middleware/validate.js';
import {
  browseRoomsSchema,
  createRoomSchema,
  dmMessagesSchema,
  joinByCodeSchema,
  markReadRequestSchema,
  messageIdParamSchema,
  presenceQuerySchema,
  roomIdParamSchema,
  roomMemberParamsSchema,
  roomMessagesSchema,
  transferRoomSchema,
  updateRoomSchema,
  userIdParamSchema,
} from '../validators/chatValidator.js';

export function createChatRoutes({
  roomCodeJoinRateLimitMax = ROOM_JOIN_BY_CODE_LIMIT_HOUR,
  countPollRateLimitMax = 120,
} = {}) {
  const router = Router();
  const chatLimiter = createChatReadLimiter(CHAT_READ_RATE_LIMIT);
  const countPollLimiter = createCountPollLimiter(countPollRateLimitMax);
  const codeJoinLimiter = createRoomCodeJoinLimiter(roomCodeJoinRateLimitMax);

  router.use(protect, requireVerified);

  // Conversations & Direct Messages
  router.get('/conversations', chatLimiter, getConversations);
  router.post(
    '/conversations/:userId',
    chatLimiter,
    validate(userIdParamSchema),
    openOrCreateConversation,
  );
  router.get(
    '/conversations/:userId/messages',
    chatLimiter,
    validate(dmMessagesSchema),
    listDmMessages,
  );

  // Study Rooms (fixed routes before :id)
  router.get('/rooms/mine', chatLimiter, getMyRooms);
  router.get(
    '/rooms/browse',
    chatLimiter,
    validate(browseRoomsSchema),
    getBrowseRooms,
  );
  router.post(
    '/rooms/join-by-code',
    codeJoinLimiter,
    validate(joinByCodeSchema),
    postJoinRoomByCode,
  );
  router.post('/rooms', chatLimiter, validate(createRoomSchema), postRoom);

  router.get('/rooms/:id', chatLimiter, validate(roomIdParamSchema), getRoom);
  router.post(
    '/rooms/:id/join',
    chatLimiter,
    validate(roomIdParamSchema),
    postJoinPublicRoom,
  );
  router.post(
    '/rooms/:id/leave',
    chatLimiter,
    validate(roomIdParamSchema),
    postLeaveRoom,
  );
  router.post(
    '/rooms/:id/transfer',
    chatLimiter,
    validate(transferRoomSchema),
    postTransferOwnership,
  );
  router.patch('/rooms/:id', chatLimiter, validate(updateRoomSchema), patchRoom);
  router.post(
    '/rooms/:id/invite-code/regenerate',
    chatLimiter,
    validate(roomIdParamSchema),
    postRegenerateCode,
  );
  router.delete(
    '/rooms/:id/members/:userId',
    chatLimiter,
    validate(roomMemberParamsSchema),
    deleteRoomMember,
  );
  router.delete(
    '/rooms/:id',
    chatLimiter,
    validate(roomIdParamSchema),
    deleteRoom,
  );
  router.get(
    '/rooms/:id/messages',
    chatLimiter,
    validate(roomMessagesSchema),
    listRoomMessages,
  );

  // Messages, Read Pointers, Unread Summary & Presence
  router.delete(
    '/messages/:id',
    chatLimiter,
    validate(messageIdParamSchema),
    removeMessage,
  );
  router.post(
    '/read',
    chatLimiter,
    validate(markReadRequestSchema),
    postMarkRead,
  );
  router.get('/unread-summary', countPollLimiter, getChatUnreadSummary);
  router.get(
    '/presence',
    chatLimiter,
    validate(presenceQuerySchema),
    getPresence,
  );

  return router;
}

export default createChatRoutes;
