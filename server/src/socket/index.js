import { Server } from 'socket.io';
import {
  SOCKET_MAX_CONNECTIONS_PER_USER,
  SOCKET_MAX_HTTP_BUFFER_SIZE,
  SOCKET_MSG_RATE_LIMIT_COUNT,
  SOCKET_MSG_RATE_LIMIT_MAX_VIOLATIONS,
  SOCKET_MSG_RATE_LIMIT_WINDOW_MS,
  SOCKET_PING_INTERVAL,
  SOCKET_PING_TIMEOUT,
  SOCKET_TOKEN_RECHECK_MS,
  SOCKET_TYPING_THROTTLE_MS,
  SOCKET_TYPING_TTL_MS,
} from '../config/chat.js';
import config from '../config/env.js';
import logger from '../config/logger.js';
import Project from '../models/Project.js';
import Room from '../models/Room.js';
import User from '../models/User.js';
import {
  assertCanAccessRoom,
  canMessageUser,
} from '../services/chat/access.js';
import {
  markAsRead,
  sendDirectMessage,
  sendRoomMessage,
} from '../services/chat/chatService.js';
import {
  clearRealtimeState,
  emitPresenceUpdate,
  emitToRoom,
  emitToUser,
  getOnlineUserCount,
  registerUserSocket,
  setSocketIoInstance,
  unregisterUserSocket,
} from '../services/chat/realtime.js';
import { assertProjectMember } from '../services/projects/helpers.js';
import { verifyAccessToken } from '../utils/tokens.js';
import {
  socketDmSendSchema,
  socketReadSchema,
  socketRoomChannelSchema,
  socketRoomSendSchema,
  socketTypingSchema,
} from '../validators/chatValidator.js';
import { socketProjectChannelSchema } from '../validators/projectValidator.js';

function safeAck(ack, payload) {
  if (typeof ack === 'function') {
    ack(payload);
  }
}

function sendErrorAck(ack, code, message) {
  safeAck(ack, {
    ok: false,
    error: { code, message },
  });
}

function formatZodSocketError(zodError) {
  const first = zodError?.issues?.[0];
  return first?.message || 'Invalid event payload.';
}

export function initSocketServer(
  httpServer,
  {
    tokenRecheckMs = SOCKET_TOKEN_RECHECK_MS,
    maxSocketsPerUser = SOCKET_MAX_CONNECTIONS_PER_USER,
    msgRateLimitCount = SOCKET_MSG_RATE_LIMIT_COUNT,
    msgRateLimitWindowMs = SOCKET_MSG_RATE_LIMIT_WINDOW_MS,
    msgRateLimitMaxViolations = SOCKET_MSG_RATE_LIMIT_MAX_VIOLATIONS,
    typingThrottleMs = SOCKET_TYPING_THROTTLE_MS,
    typingTtlMs = SOCKET_TYPING_TTL_MS,
  } = {},
) {
  const io = new Server(httpServer, {
    cors: {
      origin: config.CLIENT_URL,
      credentials: true,
    },
    pingInterval: SOCKET_PING_INTERVAL,
    pingTimeout: SOCKET_PING_TIMEOUT,
    maxHttpBufferSize: SOCKET_MAX_HTTP_BUFFER_SIZE,
  });

  setSocketIoInstance(io);

  // Per-user rate-limit buckets across all sockets (single-instance memory)
  const rateBuckets = new Map();
  // Active typing entries keyed by `${socket.id}:${scope}:${targetId}` -> { timeout, lastSentAt, scope, targetId, userId, userName }
  const typingEntries = new Map();

  function clearTypingEntry(key, emitStop = false) {
    const entry = typingEntries.get(key);
    if (!entry) return;
    clearTimeout(entry.timeout);
    typingEntries.delete(key);

    if (emitStop) {
      if (entry.scope === 'dm') {
        emitToUser(entry.targetId, 'typing', {
          scope: 'dm',
          targetId: entry.userId,
          userId: entry.userId,
          userName: entry.userName,
          isTyping: false,
        });
      } else {
        emitToRoom(entry.targetId, 'typing', {
          scope: 'room',
          targetId: entry.targetId,
          userId: entry.userId,
          userName: entry.userName,
          isTyping: false,
        });
      }
    }
  }

  function clearAllSocketTyping(socketId) {
    const prefix = `${socketId}:`;
    for (const key of Array.from(typingEntries.keys())) {
      if (key.startsWith(prefix)) {
        clearTypingEntry(key, true);
      }
    }
  }

  function consumeMessageQuota(userIdStr) {
    const now = Date.now();
    let bucket = rateBuckets.get(userIdStr);
    if (!bucket) {
      bucket = { timestamps: [], violations: 0 };
      rateBuckets.set(userIdStr, bucket);
    }

    bucket.timestamps = bucket.timestamps.filter(
      (ts) => now - ts < msgRateLimitWindowMs,
    );

    if (bucket.timestamps.length >= msgRateLimitCount) {
      bucket.violations += 1;
      return {
        allowed: false,
        shouldDisconnect: bucket.violations >= msgRateLimitMaxViolations,
      };
    }

    bucket.timestamps.push(now);
    return { allowed: true, shouldDisconnect: false };
  }

  async function ensureSessionValid(socket) {
    const now = Date.now();
    if (now - (socket.data.lastTokenCheckAt || 0) < tokenRecheckMs) {
      return { valid: true, user: socket.data.user };
    }

    const userId = socket.data.user?._id?.toString();
    if (!userId) {
      return { valid: false, code: 'UNAUTHORIZED', message: 'Authentication required.' };
    }

    const freshUser = await User.findById(userId);
    if (!freshUser) {
      return { valid: false, code: 'UNAUTHORIZED', message: 'Authentication required.' };
    }
    if (!freshUser.isActive) {
      return { valid: false, code: 'ACCOUNT_DISABLED', message: 'This account has been disabled.' };
    }
    if (!freshUser.emailVerified) {
      return { valid: false, code: 'EMAIL_NOT_VERIFIED', message: 'Email verification required.' };
    }
    if (freshUser.tokenVersion !== socket.data.tokenVersion) {
      return { valid: false, code: 'TOKEN_REVOKED', message: 'Your session has been revoked.' };
    }

    socket.data.user = freshUser;
    socket.data.lastTokenCheckAt = now;
    return { valid: true, user: freshUser };
  }

  // Socket handshake authentication (mirrors REST protect + requireVerified)
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token || typeof token !== 'string' || !token.trim()) {
        return next(new Error('UNAUTHORIZED: Authentication required.'));
      }

      let payload;
      try {
        payload = verifyAccessToken(token.trim());
      } catch (err) {
        if (err?.name === 'TokenExpiredError') {
          return next(new Error('TOKEN_EXPIRED: Your session has expired.'));
        }
        return next(new Error('INVALID_TOKEN: Invalid authentication token.'));
      }

      if (!payload?.sub || typeof payload.tv !== 'number') {
        return next(new Error('INVALID_TOKEN: Invalid authentication token.'));
      }

      const user = await User.findById(payload.sub);
      if (!user) {
        return next(new Error('UNAUTHORIZED: Authentication required.'));
      }
      if (!user.isActive) {
        return next(new Error('ACCOUNT_DISABLED: This account has been disabled.'));
      }
      if (!user.emailVerified) {
        return next(new Error('EMAIL_NOT_VERIFIED: Please verify your email first.'));
      }
      if (user.tokenVersion !== payload.tv) {
        return next(new Error('TOKEN_REVOKED: Your session has been revoked.'));
      }

      const userIdStr = user._id.toString();
      if (getOnlineUserCount(userIdStr) >= maxSocketsPerUser) {
        return next(
          new Error('TOO_MANY_CONNECTIONS: Maximum concurrent socket limit reached.'),
        );
      }

      socket.data.user = user;
      socket.data.tokenVersion = user.tokenVersion;
      socket.data.lastTokenCheckAt = Date.now();
      return next();
    } catch (err) {
      logger.error({ err }, 'Socket authentication error');
      return next(new Error('UNAUTHORIZED: Authentication failed.'));
    }
  });

  io.on('connection', async (socket) => {
    const user = socket.data.user;
    const userIdStr = user._id.toString();

    await socket.join(`user:${userIdStr}`);
    const { becameOnline } = registerUserSocket(userIdStr);
    if (becameOnline) {
      emitPresenceUpdate(userIdStr, true).catch(() => {});
    }

    socket.on('dm:send', async (rawPayload, ack) => {
      try {
        const session = await ensureSessionValid(socket);
        if (!session.valid) {
          sendErrorAck(ack, session.code, session.message);
          socket.disconnect(true);
          return;
        }

        const parsed = socketDmSendSchema.safeParse(rawPayload);
        if (!parsed.success) {
          sendErrorAck(ack, 'VALIDATION_ERROR', formatZodSocketError(parsed.error));
          return;
        }

        const quota = consumeMessageQuota(userIdStr);
        if (!quota.allowed) {
          sendErrorAck(
            ack,
            'rate_limited',
            'You are sending messages too quickly. Please slow down.',
          );
          if (quota.shouldDisconnect) {
            socket.disconnect(true);
          }
          return;
        }

        const { toUserId, text, clientId } = parsed.data;
        const result = await sendDirectMessage(session.user, {
          toUserId,
          text,
          clientId,
        });

        clearTypingEntry(`${socket.id}:dm:${toUserId}`, true);

        if (!result.duplicate) {
          const eventPayload = {
            conversationId: result.conversationId,
            message: result.message,
          };
          emitToUser(toUserId, 'dm:new', eventPayload);
          emitToUser(userIdStr, 'dm:new', eventPayload);
        }

        safeAck(ack, {
          ok: true,
          data: {
            conversationId: result.conversationId,
            message: result.message,
            duplicate: result.duplicate,
          },
        });
      } catch (err) {
        sendErrorAck(
          ack,
          err?.code || 'SEND_FAILED',
          err?.message || 'Unable to send message.',
        );
      }
    });

    socket.on('room:join', async (rawPayload, ack) => {
      try {
        const session = await ensureSessionValid(socket);
        if (!session.valid) {
          sendErrorAck(ack, session.code, session.message);
          socket.disconnect(true);
          return;
        }

        const parsed = socketRoomChannelSchema.safeParse(rawPayload);
        if (!parsed.success) {
          sendErrorAck(ack, 'VALIDATION_ERROR', formatZodSocketError(parsed.error));
          return;
        }

        const { roomId } = parsed.data;
        const room = await Room.findById(roomId).lean();
        assertCanAccessRoom(session.user, room);

        await socket.join(`room:${roomId}`);
        safeAck(ack, { ok: true, data: { roomId } });
      } catch (err) {
        sendErrorAck(
          ack,
          err?.code || 'ROOM_JOIN_FAILED',
          err?.message || 'Unable to join room channel.',
        );
      }
    });

    socket.on('room:leave', async (rawPayload, ack) => {
      try {
        const parsed = socketRoomChannelSchema.safeParse(rawPayload);
        if (!parsed.success) {
          sendErrorAck(ack, 'VALIDATION_ERROR', formatZodSocketError(parsed.error));
          return;
        }

        const { roomId } = parsed.data;
        clearTypingEntry(`${socket.id}:room:${roomId}`, true);
        await socket.leave(`room:${roomId}`);
        safeAck(ack, { ok: true, data: { roomId } });
      } catch (err) {
        sendErrorAck(
          ack,
          err?.code || 'ROOM_LEAVE_FAILED',
          err?.message || 'Unable to leave room channel.',
        );
      }
    });

    socket.on('project:join', async (rawPayload, ack) => {
      try {
        const session = await ensureSessionValid(socket);
        if (!session.valid) {
          sendErrorAck(ack, session.code, session.message);
          socket.disconnect(true);
          return;
        }

        const parsed = socketProjectChannelSchema.safeParse(rawPayload);
        if (!parsed.success) {
          sendErrorAck(ack, 'VALIDATION_ERROR', formatZodSocketError(parsed.error));
          return;
        }

        const { projectId } = parsed.data;
        const project = await Project.findById(projectId).select('members owner status').lean();
        assertProjectMember(project, session.user._id);

        await socket.join(`project:${projectId}`);
        safeAck(ack, { ok: true, data: { projectId } });
      } catch (err) {
        sendErrorAck(
          ack,
          err?.code || 'PROJECT_JOIN_FAILED',
          err?.message || 'Unable to join project channel.',
        );
      }
    });

    socket.on('project:leave', async (rawPayload, ack) => {
      try {
        const parsed = socketProjectChannelSchema.safeParse(rawPayload);
        if (!parsed.success) {
          sendErrorAck(ack, 'VALIDATION_ERROR', formatZodSocketError(parsed.error));
          return;
        }

        const { projectId } = parsed.data;
        await socket.leave(`project:${projectId}`);
        safeAck(ack, { ok: true, data: { projectId } });
      } catch (err) {
        sendErrorAck(
          ack,
          err?.code || 'PROJECT_LEAVE_FAILED',
          err?.message || 'Unable to leave project channel.',
        );
      }
    });

    socket.on('room:send', async (rawPayload, ack) => {
      try {
        const session = await ensureSessionValid(socket);
        if (!session.valid) {
          sendErrorAck(ack, session.code, session.message);
          socket.disconnect(true);
          return;
        }

        const parsed = socketRoomSendSchema.safeParse(rawPayload);
        if (!parsed.success) {
          sendErrorAck(ack, 'VALIDATION_ERROR', formatZodSocketError(parsed.error));
          return;
        }

        const quota = consumeMessageQuota(userIdStr);
        if (!quota.allowed) {
          sendErrorAck(
            ack,
            'rate_limited',
            'You are sending messages too quickly. Please slow down.',
          );
          if (quota.shouldDisconnect) {
            socket.disconnect(true);
          }
          return;
        }

        const { roomId, text, clientId } = parsed.data;
        const result = await sendRoomMessage(session.user, {
          roomId,
          text,
          clientId,
        });

        clearTypingEntry(`${socket.id}:room:${roomId}`, true);

        if (!result.duplicate) {
          emitToRoom(roomId, 'room:new', {
            roomId: result.roomId,
            message: result.message,
          });
          for (const memberId of result.memberIds || []) {
            emitToUser(memberId, 'room:updated', {
              roomId: result.roomId,
              lastMessageAt: result.lastMessageAt,
              senderId: userIdStr,
              hasNewMessage: true,
            });
          }
        }

        safeAck(ack, {
          ok: true,
          data: {
            roomId: result.roomId,
            message: result.message,
            duplicate: result.duplicate,
          },
        });
      } catch (err) {
        sendErrorAck(
          ack,
          err?.code || 'SEND_FAILED',
          err?.message || 'Unable to send room message.',
        );
      }
    });

    socket.on('typing', async (rawPayload, ack) => {
      try {
        const session = await ensureSessionValid(socket);
        if (!session.valid) {
          sendErrorAck(ack, session.code, session.message);
          socket.disconnect(true);
          return;
        }

        const parsed = socketTypingSchema.safeParse(rawPayload);
        if (!parsed.success) {
          sendErrorAck(ack, 'VALIDATION_ERROR', formatZodSocketError(parsed.error));
          return;
        }

        const { scope, targetId, isTyping } = parsed.data;
        const entryKey = `${socket.id}:${scope}:${targetId}`;

        if (!isTyping) {
          clearTypingEntry(entryKey, true);
          safeAck(ack, { ok: true, data: { isTyping: false } });
          return;
        }

        if (scope === 'dm') {
          const access = await canMessageUser(userIdStr, targetId);
          if (!access.allowed) {
            sendErrorAck(ack, access.code, access.message);
            return;
          }
        } else {
          const room = await Room.findById(targetId).lean();
          assertCanAccessRoom(session.user, room);
        }

        const now = Date.now();
        const existing = typingEntries.get(entryKey);
        if (existing) {
          clearTimeout(existing.timeout);
        }

        const timeout = setTimeout(() => {
          clearTypingEntry(entryKey, true);
        }, typingTtlMs);
        if (typeof timeout.unref === 'function') timeout.unref();

        const shouldBroadcast =
          !existing || now - existing.lastSentAt >= typingThrottleMs;

        typingEntries.set(entryKey, {
          timeout,
          lastSentAt: shouldBroadcast ? now : existing.lastSentAt,
          scope,
          targetId,
          userId: userIdStr,
          userName: session.user.name,
        });

        if (shouldBroadcast) {
          if (scope === 'dm') {
            emitToUser(targetId, 'typing', {
              scope: 'dm',
              targetId: userIdStr,
              userId: userIdStr,
              userName: session.user.name,
              isTyping: true,
            });
          } else {
            socket.to(`room:${targetId}`).emit('typing', {
              scope: 'room',
              targetId,
              userId: userIdStr,
              userName: session.user.name,
              isTyping: true,
            });
          }
        }

        safeAck(ack, { ok: true, data: { isTyping: true } });
      } catch (err) {
        sendErrorAck(
          ack,
          err?.code || 'TYPING_FAILED',
          err?.message || 'Unable to update typing status.',
        );
      }
    });

    socket.on('read', async (rawPayload, ack) => {
      try {
        const session = await ensureSessionValid(socket);
        if (!session.valid) {
          sendErrorAck(ack, session.code, session.message);
          socket.disconnect(true);
          return;
        }

        const parsed = socketReadSchema.safeParse(rawPayload);
        if (!parsed.success) {
          sendErrorAck(ack, 'VALIDATION_ERROR', formatZodSocketError(parsed.error));
          return;
        }

        const data = await markAsRead(userIdStr, parsed.data);
        safeAck(ack, { ok: true, data });
      } catch (err) {
        sendErrorAck(
          ack,
          err?.code || 'READ_FAILED',
          err?.message || 'Unable to mark messages as read.',
        );
      }
    });

    socket.on('disconnect', () => {
      clearAllSocketTyping(socket.id);
      const { becameOffline } = unregisterUserSocket(userIdStr);
      if (becameOffline) {
        rateBuckets.delete(userIdStr);
        emitPresenceUpdate(userIdStr, false).catch(() => {});
      }
    });
  });

  io._cleanupChatState = () => {
    for (const key of Array.from(typingEntries.keys())) {
      clearTypingEntry(key, false);
    }
    rateBuckets.clear();
    clearRealtimeState();
  };

  return io;
}

export async function closeSocketServer(io) {
  if (!io) return;
  io._cleanupChatState?.();
  await new Promise((resolve) => {
    io.close(() => resolve());
  });
}
