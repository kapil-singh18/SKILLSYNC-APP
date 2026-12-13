import { create } from 'zustand';
import {
  archiveRoomApi,
  browseRoomsApi,
  createRoomApi,
  deleteMessageApi,
  getDmMessagesApi,
  getPresenceApi,
  getRoomDetailApi,
  getRoomMessagesApi,
  getUnreadSummaryApi,
  joinPublicRoomApi,
  joinRoomByCodeApi,
  leaveRoomApi,
  listConversationsApi,
  listMyRoomsApi,
  markReadApi,
  openConversationApi,
  regenerateRoomCodeApi,
  removeRoomMemberApi,
  transferRoomOwnershipApi,
  updateRoomApi,
} from '../api/chat';
import {
  disconnectSocket,
  emitWithAck,
  getSocket,
  isSocketAuthErrorMessage,
} from '../lib/socket';
import { useAuthStore } from './authStore';
import { useConnectionStore } from './connectionStore';
import { useToastStore } from './toastStore';

export function makeChatKey(type, id) {
  return `${type}:${id}`;
}

function generateClientId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeTextPreview(text = '') {
  return String(text || '').replace(/\s+/g, ' ').trim().slice(0, 120);
}

/**
 * Merges incoming messages (oldest-first or newest-first, caller passes chronological)
 * into existing chronological array without duplicates, keeping pending/failed optimistic entries.
 */
function mergeChronologicalMessages(existing = [], incomingChronological = []) {
  const byId = new Map();
  const byClientId = new Map();
  const pendingLocal = [];

  for (const m of existing) {
    if (m.status === 'sending' || m.status === 'failed') {
      pendingLocal.push(m);
    } else if (m.id) {
      byId.set(m.id, m);
      if (m.clientId) byClientId.set(m.clientId, m);
    }
  }

  for (const m of incomingChronological) {
    const serverMsg = { ...m, status: 'sent' };
    byId.set(serverMsg.id, serverMsg);
    if (serverMsg.clientId) {
      byClientId.set(serverMsg.clientId, serverMsg);
    }
  }

  const combined = Array.from(byId.values());
  for (const local of pendingLocal) {
    if (!local.clientId || !byClientId.has(local.clientId)) {
      combined.push(local);
    }
  }

  combined.sort((a, b) => {
    const tA = new Date(a.createdAt || 0).getTime();
    const tB = new Date(b.createdAt || 0).getTime();
    if (tA !== tB) return tA - tB;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });

  return combined;
}

function computeUnreadTotals(conversations, rooms) {
  const dm = (conversations || []).reduce(
    (sum, c) => sum + (c.unreadCount || 0),
    0,
  );
  const roomsTotal = (rooms || []).reduce(
    (sum, r) => sum + (r.unreadCount || 0),
    0,
  );
  return { dm, rooms: roomsTotal, total: dm + roomsTotal };
}

let listenersAttached = false;
let hasConnectedOnce = false;
let typingPruneTimer = null;
let inFlightUnreadSummaryPromise = null;

const INITIAL_STATE = {
  conversations: [],
  conversationsStatus: 'idle',
  rooms: [],
  roomsStatus: 'idle',
  roomDetailsById: {},
  activeChat: null,
  messagesByChat: {},
  hasMoreByChat: {},
  nextCursorByChat: {},
  loadingMessagesByChat: {},
  loadingOlderByChat: {},
  endedByDmUser: {},
  unreadSummary: { dm: 0, rooms: 0, total: 0 },
  unreadSummaryLoaded: false,
  presenceByUser: {},
  typingByChat: {},
  connectionState: 'offline',
};

export const useChatStore = create((set, get) => ({
  ...INITIAL_STATE,

  setConnectionState: (connectionState) => set({ connectionState }),

  loadUnreadSummary: async ({ force = false } = {}) => {
    if (!force && get().unreadSummaryLoaded) {
      return get().unreadSummary;
    }
    if (inFlightUnreadSummaryPromise) {
      return inFlightUnreadSummaryPromise;
    }

    inFlightUnreadSummaryPromise = getUnreadSummaryApi()
      .then((data) => {
        set({ unreadSummary: data, unreadSummaryLoaded: true });
        return data;
      })
      .catch(() => get().unreadSummary)
      .finally(() => {
        inFlightUnreadSummaryPromise = null;
      });

    return inFlightUnreadSummaryPromise;
  },

  loadConversations: async () => {
    set((s) => ({
      conversationsStatus:
        s.conversationsStatus === 'idle' ? 'loading' : s.conversationsStatus,
    }));
    try {
      const data = await listConversationsApi();
      const conversations = data.conversations || [];
      set((state) => {
        const nextPresence = { ...state.presenceByUser };
        for (const conv of conversations) {
          if (conv.otherUser?.id !== undefined) {
            nextPresence[conv.otherUser.id] = Boolean(conv.otherUser.online);
          }
        }
        return {
          conversations,
          conversationsStatus: 'success',
          presenceByUser: nextPresence,
          unreadSummary: computeUnreadTotals(conversations, state.rooms),
        };
      });
      return conversations;
    } catch (err) {
      set({ conversationsStatus: 'error' });
      throw err;
    }
  },

  loadRooms: async () => {
    set((s) => ({
      roomsStatus: s.roomsStatus === 'idle' ? 'loading' : s.roomsStatus,
    }));
    try {
      const data = await listMyRoomsApi();
      const rooms = data.rooms || [];
      set((state) => ({
        rooms,
        roomsStatus: 'success',
        unreadSummary: computeUnreadTotals(state.conversations, rooms),
      }));
      return rooms;
    } catch (err) {
      set({ roomsStatus: 'error' });
      throw err;
    }
  },

  refreshPresence: async (ids) => {
    if (!Array.isArray(ids) || ids.length === 0) return;
    try {
      const data = await getPresenceApi(ids);
      set((state) => ({
        presenceByUser: {
          ...state.presenceByUser,
          ...(data.presence || {}),
        },
      }));
    } catch {
      // ignore non-fatal presence failure
    }
  },

  closeActiveChat: async () => {
    const prev = get().activeChat;
    if (prev?.type === 'room') {
      emitWithAck('room:leave', { roomId: prev.id }).catch(() => {});
    }
    set({ activeChat: null });
  },

  openDm: async (userId) => {
    if (!userId) return;
    const prev = get().activeChat;
    if (prev?.type === 'room') {
      emitWithAck('room:leave', { roomId: prev.id }).catch(() => {});
    }

    const chatKey = makeChatKey('dm', userId);
    set((state) => ({
      activeChat: { type: 'dm', id: userId },
      loadingMessagesByChat: {
        ...state.loadingMessagesByChat,
        [chatKey]: true,
      },
      endedByDmUser: (() => {
        const copy = { ...state.endedByDmUser };
        delete copy[userId];
        return copy;
      })(),
    }));

    try {
      const [convData, msgData, presData] = await Promise.all([
        openConversationApi(userId),
        getDmMessagesApi(userId, { limit: 30 }),
        getPresenceApi([userId]).catch(() => ({ presence: {} })),
      ]);

      const conv = convData.conversation;
      const chronological = [...(msgData.messages || [])].reverse();

      set((state) => {
        const existsIdx = state.conversations.findIndex(
          (c) => c.otherUser?.id === userId,
        );
        const nextConversations = [...state.conversations];
        if (existsIdx >= 0) {
          nextConversations[existsIdx] = conv;
        } else {
          nextConversations.unshift(conv);
        }

        return {
          conversations: nextConversations,
          messagesByChat: {
            ...state.messagesByChat,
            [chatKey]: mergeChronologicalMessages(
              state.messagesByChat[chatKey],
              chronological,
            ),
          },
          hasMoreByChat: {
            ...state.hasMoreByChat,
            [chatKey]: Boolean(msgData.hasMore),
          },
          nextCursorByChat: {
            ...state.nextCursorByChat,
            [chatKey]: msgData.nextCursor || null,
          },
          loadingMessagesByChat: {
            ...state.loadingMessagesByChat,
            [chatKey]: false,
          },
          presenceByUser: {
            ...state.presenceByUser,
            ...(presData.presence || {}),
          },
          unreadSummary: computeUnreadTotals(nextConversations, state.rooms),
        };
      });

      const latest = chronological[chronological.length - 1];
      if (latest?.id && (conv?.unreadCount || 0) > 0) {
        get().markRead('dm', userId, latest.id).catch(() => {});
      }
    } catch (err) {
      set((state) => ({
        loadingMessagesByChat: {
          ...state.loadingMessagesByChat,
          [chatKey]: false,
        },
        ...(err?.code === 'NOT_CONNECTED' ||
        err?.code === 'USER_BLOCKED' ||
        err?.code === 'USER_UNAVAILABLE'
          ? {
              endedByDmUser: {
                ...state.endedByDmUser,
                [userId]: err.message || 'This conversation has ended.',
              },
            }
          : {}),
      }));
      throw err;
    }
  },

  openRoom: async (roomId) => {
    if (!roomId) return;
    const prev = get().activeChat;
    if (prev?.type === 'room' && prev.id !== roomId) {
      emitWithAck('room:leave', { roomId: prev.id }).catch(() => {});
    }

    const chatKey = makeChatKey('room', roomId);
    set((state) => ({
      activeChat: { type: 'room', id: roomId },
      loadingMessagesByChat: {
        ...state.loadingMessagesByChat,
        [chatKey]: true,
      },
    }));

    try {
      const [detailData, msgData] = await Promise.all([
        getRoomDetailApi(roomId),
        getRoomMessagesApi(roomId, { limit: 30 }),
      ]);

      emitWithAck('room:join', { roomId }).catch(() => {});

      const roomDetail = detailData.room;
      const chronological = [...(msgData.messages || [])].reverse();

      set((state) => {
        const nextPresence = { ...state.presenceByUser };
        for (const m of roomDetail.members || []) {
          if (m.user?.id) {
            nextPresence[m.user.id] = Boolean(m.user.online);
          }
        }
        return {
          roomDetailsById: {
            ...state.roomDetailsById,
            [roomId]: roomDetail,
          },
          messagesByChat: {
            ...state.messagesByChat,
            [chatKey]: mergeChronologicalMessages(
              state.messagesByChat[chatKey],
              chronological,
            ),
          },
          hasMoreByChat: {
            ...state.hasMoreByChat,
            [chatKey]: Boolean(msgData.hasMore),
          },
          nextCursorByChat: {
            ...state.nextCursorByChat,
            [chatKey]: msgData.nextCursor || null,
          },
          loadingMessagesByChat: {
            ...state.loadingMessagesByChat,
            [chatKey]: false,
          },
          presenceByUser: nextPresence,
        };
      });

      const latest = chronological[chronological.length - 1];
      const roomSummary = get().rooms.find((r) => r.id === roomId);
      if (latest?.id && (roomSummary?.unreadCount || 0) > 0) {
        get().markRead('room', roomId, latest.id).catch(() => {});
      }
    } catch (err) {
      set((state) => ({
        loadingMessagesByChat: {
          ...state.loadingMessagesByChat,
          [chatKey]: false,
        },
      }));
      throw err;
    }
  },

  refreshRoomDetail: async (roomId) => {
    if (!roomId) return null;
    try {
      const data = await getRoomDetailApi(roomId);
      set((state) => {
        const nextPresence = { ...state.presenceByUser };
        for (const m of data.room?.members || []) {
          if (m.user?.id) nextPresence[m.user.id] = Boolean(m.user.online);
        }
        return {
          roomDetailsById: {
            ...state.roomDetailsById,
            [roomId]: data.room,
          },
          presenceByUser: nextPresence,
        };
      });
      return data.room;
    } catch {
      return null;
    }
  },

  loadOlder: async (type, id) => {
    const chatKey = makeChatKey(type, id);
    const cursor = get().nextCursorByChat[chatKey];
    const hasMore = get().hasMoreByChat[chatKey];
    const loading = get().loadingOlderByChat[chatKey];

    if (!hasMore || !cursor || loading) return false;

    set((state) => ({
      loadingOlderByChat: { ...state.loadingOlderByChat, [chatKey]: true },
    }));

    try {
      const data =
        type === 'dm'
          ? await getDmMessagesApi(id, { before: cursor, limit: 30 })
          : await getRoomMessagesApi(id, { before: cursor, limit: 30 });

      const chronological = [...(data.messages || [])].reverse();
      set((state) => ({
        messagesByChat: {
          ...state.messagesByChat,
          [chatKey]: mergeChronologicalMessages(
            state.messagesByChat[chatKey],
            chronological,
          ),
        },
        hasMoreByChat: {
          ...state.hasMoreByChat,
          [chatKey]: Boolean(data.hasMore),
        },
        nextCursorByChat: {
          ...state.nextCursorByChat,
          [chatKey]: data.nextCursor || null,
        },
        loadingOlderByChat: {
          ...state.loadingOlderByChat,
          [chatKey]: false,
        },
      }));
      return true;
    } catch {
      set((state) => ({
        loadingOlderByChat: { ...state.loadingOlderByChat, [chatKey]: false },
      }));
      return false;
    }
  },

  sendMessage: async ({ scope, targetId, text }) => {
    const authUser = useAuthStore.getState().user;
    if (!authUser) return null;

    const clientId = generateClientId();
    const chatKey = makeChatKey(scope, targetId);
    const optimistic = {
      id: clientId,
      clientId,
      conversationId: scope === 'dm' ? targetId : null,
      roomId: scope === 'room' ? targetId : null,
      sender: {
        id: authUser.id,
        name: authUser.name,
        role: authUser.role,
        avatar: { url: authUser.avatarUrl || '' },
      },
      text,
      deleted: false,
      status: 'sending',
      createdAt: new Date().toISOString(),
    };

    set((state) => ({
      messagesByChat: {
        ...state.messagesByChat,
        [chatKey]: [...(state.messagesByChat[chatKey] || []), optimistic],
      },
    }));

    try {
      const ackData =
        scope === 'dm'
          ? await emitWithAck('dm:send', {
              toUserId: targetId,
              text,
              clientId,
            })
          : await emitWithAck('room:send', {
              roomId: targetId,
              text,
              clientId,
            });

      const serverMessage = { ...ackData.message, status: 'sent' };
      set((state) => {
        const list = state.messagesByChat[chatKey] || [];
        const filtered = list.filter(
          (m) => m.clientId !== clientId && m.id !== serverMessage.id,
        );
        const merged = mergeChronologicalMessages(filtered, [serverMessage]);
        return {
          messagesByChat: {
            ...state.messagesByChat,
            [chatKey]: merged,
          },
        };
      });
      return serverMessage;
    } catch (err) {
      set((state) => {
        const list = state.messagesByChat[chatKey] || [];
        const nextList = list.map((m) =>
          m.clientId === clientId
            ? {
                ...m,
                status: 'failed',
                errorMessage: err?.message || 'Failed to send.',
              }
            : m,
        );
        return {
          messagesByChat: {
            ...state.messagesByChat,
            [chatKey]: nextList,
          },
          ...(scope === 'dm' &&
          (err?.code === 'NOT_CONNECTED' ||
            err?.code === 'USER_BLOCKED' ||
            err?.code === 'USER_UNAVAILABLE')
            ? {
                endedByDmUser: {
                  ...state.endedByDmUser,
                  [targetId]: err.message || 'This conversation has ended.',
                },
              }
            : {}),
        };
      });
      return null;
    }
  },

  retryMessage: async (scope, targetId, clientId) => {
    const chatKey = makeChatKey(scope, targetId);
    const list = get().messagesByChat[chatKey] || [];
    const targetMsg = list.find((m) => m.clientId === clientId);
    if (!targetMsg) return null;

    set((state) => ({
      messagesByChat: {
        ...state.messagesByChat,
        [chatKey]: (state.messagesByChat[chatKey] || []).map((m) =>
          m.clientId === clientId
            ? { ...m, status: 'sending', errorMessage: undefined }
            : m,
        ),
      },
    }));

    try {
      const ackData =
        scope === 'dm'
          ? await emitWithAck('dm:send', {
              toUserId: targetId,
              text: targetMsg.text,
              clientId,
            })
          : await emitWithAck('room:send', {
              roomId: targetId,
              text: targetMsg.text,
              clientId,
            });

      const serverMessage = { ...ackData.message, status: 'sent' };
      set((state) => {
        const current = state.messagesByChat[chatKey] || [];
        const filtered = current.filter(
          (m) => m.clientId !== clientId && m.id !== serverMessage.id,
        );
        return {
          messagesByChat: {
            ...state.messagesByChat,
            [chatKey]: mergeChronologicalMessages(filtered, [serverMessage]),
          },
        };
      });
      return serverMessage;
    } catch (err) {
      set((state) => ({
        messagesByChat: {
          ...state.messagesByChat,
          [chatKey]: (state.messagesByChat[chatKey] || []).map((m) =>
            m.clientId === clientId
              ? {
                  ...m,
                  status: 'failed',
                  errorMessage: err?.message || 'Failed to send.',
                }
              : m,
          ),
        },
      }));
      return null;
    }
  },

  deleteMessage: async (messageId) => {
    const data = await deleteMessageApi(messageId);
    set((state) => {
      const nextByChat = {};
      for (const [key, list] of Object.entries(state.messagesByChat)) {
        nextByChat[key] = list.map((m) =>
          m.id === messageId
            ? { ...m, deleted: true, text: '', deletedAt: data.deletedAt }
            : m,
        );
      }
      return { messagesByChat: nextByChat };
    });
    return data;
  },

  markRead: async (scope, targetId, lastMessageId) => {
    set((state) => {
      const nextConversations =
        scope === 'dm'
          ? state.conversations.map((c) =>
              c.otherUser?.id === targetId ? { ...c, unreadCount: 0 } : c,
            )
          : state.conversations;
      const nextRooms =
        scope === 'room'
          ? state.rooms.map((r) =>
              r.id === targetId ? { ...r, unreadCount: 0 } : r,
            )
          : state.rooms;

      return {
        conversations: nextConversations,
        rooms: nextRooms,
        unreadSummary: computeUnreadTotals(nextConversations, nextRooms),
      };
    });

    const payload = { scope, targetId };
    if (lastMessageId) payload.lastMessageId = lastMessageId;

    try {
      const socket = getSocket();
      if (socket?.connected) {
        return await emitWithAck('read', payload);
      }
      return await markReadApi(payload);
    } catch {
      return markReadApi(payload).catch(() => null);
    }
  },

  sendTyping: (scope, targetId, isTyping) => {
    const socket = getSocket();
    if (!socket?.connected || !targetId) return;
    socket.emit('typing', { scope, targetId, isTyping });
  },

  // Room CRUD & membership actions
  browseRooms: async (params) => {
    return browseRoomsApi(params);
  },

  createRoom: async (payload) => {
    const data = await createRoomApi(payload);
    await get().loadRooms();
    return data.room;
  },

  joinPublicRoom: async (roomId) => {
    const data = await joinPublicRoomApi(roomId);
    await get().loadRooms();
    return data.room;
  },

  joinRoomByCode: async (code) => {
    const data = await joinRoomByCodeApi(code);
    await get().loadRooms();
    return data.room;
  },

  leaveRoom: async (roomId) => {
    await leaveRoomApi(roomId);
    emitWithAck('room:leave', { roomId }).catch(() => {});
    set((state) => {
      const nextRooms = state.rooms.filter((r) => r.id !== roomId);
      const nextActive =
        state.activeChat?.type === 'room' && state.activeChat.id === roomId
          ? null
          : state.activeChat;
      return {
        rooms: nextRooms,
        activeChat: nextActive,
        unreadSummary: computeUnreadTotals(state.conversations, nextRooms),
      };
    });
  },

  updateRoom: async (roomId, payload) => {
    const data = await updateRoomApi(roomId, payload);
    set((state) => ({
      roomDetailsById: {
        ...state.roomDetailsById,
        [roomId]: data.room,
      },
      rooms: state.rooms.map((r) =>
        r.id === roomId ? { ...r, ...data.room } : r,
      ),
    }));
    return data.room;
  },

  regenerateRoomCode: async (roomId) => {
    const data = await regenerateRoomCodeApi(roomId);
    set((state) => {
      const existing = state.roomDetailsById[roomId];
      if (!existing) return {};
      return {
        roomDetailsById: {
          ...state.roomDetailsById,
          [roomId]: { ...existing, inviteCode: data.inviteCode },
        },
      };
    });
    return data.inviteCode;
  },

  removeRoomMember: async (roomId, userId) => {
    await removeRoomMemberApi(roomId, userId);
    await get().refreshRoomDetail(roomId);
  },

  transferRoomOwnership: async (roomId, userId) => {
    const data = await transferRoomOwnershipApi(roomId, userId);
    set((state) => ({
      roomDetailsById: {
        ...state.roomDetailsById,
        [roomId]: data.room,
      },
      rooms: state.rooms.map((r) =>
        r.id === roomId
          ? {
              ...r,
              owner: data.room.owner,
              myRole: data.room.myRole,
            }
          : r,
      ),
    }));
    return data.room;
  },

  archiveRoom: async (roomId) => {
    await archiveRoomApi(roomId);
    set((state) => {
      const nextRooms = state.rooms.filter((r) => r.id !== roomId);
      return {
        rooms: nextRooms,
        activeChat:
          state.activeChat?.type === 'room' && state.activeChat.id === roomId
            ? null
            : state.activeChat,
        unreadSummary: computeUnreadTotals(state.conversations, nextRooms),
      };
    });
  },

  initRealtime: ({ onAuthError } = {}) => {
    const socket = getSocket();
    if (!socket) return;

    if (!typingPruneTimer) {
      typingPruneTimer = setInterval(() => {
        const now = Date.now();
        const current = get().typingByChat;
        let changed = false;
        const next = {};
        for (const [chatKey, users] of Object.entries(current)) {
          const kept = {};
          for (const [uid, info] of Object.entries(users || {})) {
            if (info.expiresAt > now) {
              kept[uid] = info;
            } else {
              changed = true;
            }
          }
          if (Object.keys(kept).length > 0) {
            next[chatKey] = kept;
          }
        }
        if (changed) {
          set({ typingByChat: next });
        }
      }, 2000);
    }

    if (listenersAttached) return;
    listenersAttached = true;

    socket.on('connect', async () => {
      const isReconnect = hasConnectedOnce;
      hasConnectedOnce = true;
      set({ connectionState: 'connected' });

      if (isReconnect) {
        const active = get().activeChat;
        if (active?.type === 'room') {
          emitWithAck('room:join', { roomId: active.id }).catch(() => {});
        }
        if (active) {
          try {
            const msgData =
              active.type === 'dm'
                ? await getDmMessagesApi(active.id, { limit: 50 })
                : await getRoomMessagesApi(active.id, { limit: 50 });
            const chronological = [...(msgData.messages || [])].reverse();
            const chatKey = makeChatKey(active.type, active.id);
            set((state) => ({
              messagesByChat: {
                ...state.messagesByChat,
                [chatKey]: mergeChronologicalMessages(
                  state.messagesByChat[chatKey],
                  chronological,
                ),
              },
            }));
          } catch {
            // active thread may have ended while disconnected
          }
        }
        if (get().conversationsStatus === 'success') {
          get().loadConversations().catch(() => {});
        }
        if (get().roomsStatus === 'success') {
          get().loadRooms().catch(() => {});
        }
        if (
          get().conversationsStatus !== 'success' ||
          get().roomsStatus !== 'success'
        ) {
          get().loadUnreadSummary({ force: true }).catch(() => {});
        }
      }
    });

    socket.on('disconnect', (reason) => {
      if (reason === 'io client disconnect') {
        set({ connectionState: 'offline' });
      } else {
        set({ connectionState: 'reconnecting' });
      }
    });

    socket.io.on('reconnect_attempt', () => {
      set({ connectionState: 'reconnecting' });
    });

    socket.io.on('reconnect_failed', () => {
      set({ connectionState: 'offline' });
    });

    socket.on('connect_error', (err) => {
      const msg = err?.message || '';
      if (isSocketAuthErrorMessage(msg)) {
        get().teardownRealtime();
        onAuthError?.(msg);
        return;
      }
      set({
        connectionState: socket.active ? 'reconnecting' : 'offline',
      });
    });

    socket.on('dm:new', ({ message }) => {
      if (!message) return;
      const myId = useAuthStore.getState().user?.id;
      const senderId = message.sender?.id;
      const isOwn = senderId === myId;
      const otherId = isOwn
        ? get().conversations.find((c) => c.id === message.conversationId)
            ?.otherUser?.id ||
          (get().activeChat?.type === 'dm' ? get().activeChat.id : null)
        : senderId;

      if (!otherId) {
        if (get().conversationsStatus === 'success') {
          get().loadConversations().catch(() => {});
        } else if (!isOwn) {
          get().loadUnreadSummary({ force: true }).catch(() => {});
        }
        return;
      }

      const chatKey = makeChatKey('dm', otherId);
      const isActive =
        get().activeChat?.type === 'dm' && get().activeChat.id === otherId;
      let missingConv = false;

      set((state) => {
        const merged = mergeChronologicalMessages(state.messagesByChat[chatKey], [
          { ...message, status: 'sent' },
        ]);

        const convExists = state.conversations.some(
          (c) => c.otherUser?.id === otherId,
        );
        missingConv = !convExists;
        const nextConversations = state.conversations.map((c) => {
          if (c.otherUser?.id !== otherId) return c;
          return {
            ...c,
            lastMessage: {
              text: normalizeTextPreview(message.text),
              senderId,
              createdAt: message.createdAt,
            },
            lastMessageAt: message.createdAt,
            unreadCount:
              isOwn || isActive ? 0 : (c.unreadCount || 0) + 1,
          };
        });

        nextConversations.sort(
          (a, b) =>
            new Date(b.lastMessageAt || 0).getTime() -
            new Date(a.lastMessageAt || 0).getTime(),
        );

        const nextTyping = { ...state.typingByChat };
        if (nextTyping[chatKey]?.[senderId]) {
          const copy = { ...nextTyping[chatKey] };
          delete copy[senderId];
          nextTyping[chatKey] = copy;
        }

        return {
          messagesByChat: {
            ...state.messagesByChat,
            [chatKey]: merged,
          },
          conversations: nextConversations,
          typingByChat: nextTyping,
          unreadSummary: computeUnreadTotals(nextConversations, state.rooms),
        };
      });

      if (missingConv) {
        if (get().conversationsStatus === 'success') {
          get().loadConversations().catch(() => {});
        } else if (!isOwn) {
          get().loadUnreadSummary({ force: true }).catch(() => {});
        }
      }

      if (!isOwn && isActive && message.id) {
        get().markRead('dm', otherId, message.id).catch(() => {});
      }
    });

    socket.on('room:new', ({ roomId, message }) => {
      if (!roomId || !message) return;
      const myId = useAuthStore.getState().user?.id;
      const chatKey = makeChatKey('room', roomId);
      const isActive =
        get().activeChat?.type === 'room' && get().activeChat.id === roomId;
      const isOwn = message.sender?.id === myId;

      set((state) => {
        const merged = mergeChronologicalMessages(state.messagesByChat[chatKey], [
          { ...message, status: 'sent' },
        ]);
        const nextTyping = { ...state.typingByChat };
        if (nextTyping[chatKey]?.[message.sender?.id]) {
          const copy = { ...nextTyping[chatKey] };
          delete copy[message.sender.id];
          nextTyping[chatKey] = copy;
        }
        return {
          messagesByChat: {
            ...state.messagesByChat,
            [chatKey]: merged,
          },
          typingByChat: nextTyping,
        };
      });

      if (!isOwn && isActive && message.id) {
        get().markRead('room', roomId, message.id).catch(() => {});
      }
    });

    socket.on('room:updated', (payload) => {
      if (!payload?.roomId) return;
      const myId = useAuthStore.getState().user?.id;
      const isActive =
        get().activeChat?.type === 'room' &&
        get().activeChat.id === payload.roomId;

      set((state) => {
        const nextRooms = state.rooms.map((r) => {
          if (r.id !== payload.roomId) return r;
          const incUnread =
            payload.hasNewMessage &&
            payload.senderId !== myId &&
            !isActive;
          return {
            ...r,
            ...(payload.name !== undefined ? { name: payload.name } : {}),
            ...(payload.topic !== undefined ? { topic: payload.topic } : {}),
            ...(payload.tags !== undefined ? { tags: payload.tags } : {}),
            ...(payload.visibility !== undefined
              ? { visibility: payload.visibility }
              : {}),
            ...(payload.owner !== undefined ? { owner: payload.owner } : {}),
            ...(payload.memberCount !== undefined
              ? { memberCount: payload.memberCount }
              : {}),
            ...(payload.maxMembers !== undefined
              ? { maxMembers: payload.maxMembers }
              : {}),
            ...(payload.lastMessageAt !== undefined
              ? { lastMessageAt: payload.lastMessageAt }
              : {}),
            ...(incUnread ? { unreadCount: (r.unreadCount || 0) + 1 } : {}),
          };
        });

        nextRooms.sort(
          (a, b) =>
            new Date(b.lastMessageAt || 0).getTime() -
            new Date(a.lastMessageAt || 0).getTime(),
        );

        return {
          rooms: nextRooms,
          unreadSummary: computeUnreadTotals(state.conversations, nextRooms),
        };
      });

      if (
        payload.hasNewMessage &&
        payload.senderId !== myId &&
        !isActive &&
        !get().rooms.some((r) => r.id === payload.roomId)
      ) {
        get().loadUnreadSummary({ force: true }).catch(() => {});
      }

      if (isActive && !payload.hasNewMessage) {
        get().refreshRoomDetail(payload.roomId).catch(() => {});
      }
    });

    socket.on('room:removed', ({ roomId, reason }) => {
      if (!roomId) return;
      const wasActive =
        get().activeChat?.type === 'room' && get().activeChat.id === roomId;
      const roomName =
        get().rooms.find((r) => r.id === roomId)?.name || 'Study room';
      const hadRoomInState = get().rooms.some((r) => r.id === roomId);

      set((state) => {
        const nextRooms = state.rooms.filter((r) => r.id !== roomId);
        const nextDetails = { ...state.roomDetailsById };
        delete nextDetails[roomId];
        return {
          rooms: nextRooms,
          roomDetailsById: nextDetails,
          activeChat: wasActive ? null : state.activeChat,
          unreadSummary: computeUnreadTotals(state.conversations, nextRooms),
        };
      });

      if (!hadRoomInState && get().roomsStatus !== 'success') {
        get().loadUnreadSummary({ force: true }).catch(() => {});
      }

      if (reason === 'archived') {
        useToastStore.getState().addToast({
          variant: 'info',
          title: `${roomName} was archived`,
          description: 'The room owner archived this study room.',
        });
      } else if (reason === 'removed' || reason === 'blocked') {
        useToastStore.getState().addToast({
          variant: 'warning',
          title: `Removed from ${roomName}`,
          description: 'You no longer have access to this study room.',
        });
      }
    });

    socket.on('message:deleted', ({ messageId, deletedAt }) => {
      if (!messageId) return;
      set((state) => {
        const nextByChat = {};
        for (const [key, list] of Object.entries(state.messagesByChat)) {
          nextByChat[key] = list.map((m) =>
            m.id === messageId
              ? { ...m, deleted: true, text: '', deletedAt }
              : m,
          );
        }
        return { messagesByChat: nextByChat };
      });
    });

    socket.on('typing', ({ scope, targetId, userId, userName, isTyping }) => {
      const myId = useAuthStore.getState().user?.id;
      if (!scope || !targetId || !userId || userId === myId) return;
      const chatKey = makeChatKey(scope, targetId);

      set((state) => {
        const currentChatTyping = { ...(state.typingByChat[chatKey] || {}) };
        if (isTyping) {
          currentChatTyping[userId] = {
            userId,
            userName: userName || 'Someone',
            expiresAt: Date.now() + 7000,
          };
        } else {
          delete currentChatTyping[userId];
        }
        return {
          typingByChat: {
            ...state.typingByChat,
            [chatKey]: currentChatTyping,
          },
        };
      });
    });

    socket.on('read:update', (payload) => {
      if (!payload) return;
      const myId = useAuthStore.getState().user?.id;

      if (payload.userId === myId) {
        set((state) => {
          const nextConversations =
            payload.scope === 'dm'
              ? state.conversations.map((c) =>
                  c.id === payload.conversationId ||
                  c.otherUser?.id === payload.otherUserId
                    ? { ...c, unreadCount: 0 }
                    : c,
                )
              : state.conversations;
          const nextRooms =
            payload.scope === 'room'
              ? state.rooms.map((r) =>
                  r.id === payload.roomId ? { ...r, unreadCount: 0 } : r,
                )
              : state.rooms;
          return {
            conversations: nextConversations,
            rooms: nextRooms,
            unreadSummary: computeUnreadTotals(nextConversations, nextRooms),
          };
        });
        if (
          (payload.scope === 'dm' && get().conversationsStatus !== 'success') ||
          (payload.scope === 'room' && get().roomsStatus !== 'success')
        ) {
          get().loadUnreadSummary({ force: true }).catch(() => {});
        }
        return;
      }

      if (payload.scope === 'dm') {
        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.id === payload.conversationId ||
            c.otherUser?.id === payload.userId
              ? {
                  ...c,
                  otherRead: {
                    lastReadAt: payload.lastReadAt,
                    lastReadMessageId: payload.lastReadMessageId,
                  },
                }
              : c,
          ),
        }));
      }
    });

    socket.on('presence:update', ({ userId, online }) => {
      if (!userId) return;
      set((state) => {
        const nextDetails = {};
        for (const [rid, detail] of Object.entries(state.roomDetailsById)) {
          nextDetails[rid] = {
            ...detail,
            members: (detail.members || []).map((m) =>
              m.user?.id === userId
                ? { ...m, user: { ...m.user, online: Boolean(online) } }
                : m,
            ),
          };
        }
        return {
          presenceByUser: {
            ...state.presenceByUser,
            [userId]: Boolean(online),
          },
          conversations: state.conversations.map((c) =>
            c.otherUser?.id === userId
              ? { ...c, otherUser: { ...c.otherUser, online: Boolean(online) } }
              : c,
          ),
          roomDetailsById: nextDetails,
        };
      });
    });

    socket.on('connection:ended', ({ userId, reason }) => {
      if (!userId) return;
      const reasonText =
        reason === 'blocked'
          ? 'This conversation is unavailable because a block is in place.'
          : 'Your connection with this user ended. Reconnect to continue messaging.';

      set((state) => {
        const nextConversations = state.conversations.filter(
          (c) => c.otherUser?.id !== userId,
        );
        return {
          conversations: nextConversations,
          endedByDmUser: {
            ...state.endedByDmUser,
            [userId]: reasonText,
          },
          unreadSummary: computeUnreadTotals(nextConversations, state.rooms),
        };
      });
      useConnectionStore.getState().fetchCounts({ force: true }).catch(() => {});
    });
  },

  teardownRealtime: () => {
    listenersAttached = false;
    hasConnectedOnce = false;
    if (typingPruneTimer) {
      clearInterval(typingPruneTimer);
      typingPruneTimer = null;
    }
    disconnectSocket();
  },

  resetChatState: () => {
    get().teardownRealtime();
    inFlightUnreadSummaryPromise = null;
    set({ ...INITIAL_STATE });
  },
}));
