import { create } from 'zustand';
import {
  clearReadNotificationsApi,
  deleteNotificationApi,
  getNotificationPreferencesApi,
  getUnreadCountApi,
  listNotificationsApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  updateNotificationPreferencesApi,
} from '../api/notifications';
import { getSocket } from '../lib/socket';
import { useConnectionStore } from './connectionStore';

function syncDocumentTitle(unreadCount) {
  if (typeof document === 'undefined') return;
  const count = Number(unreadCount) || 0;
  document.title = count > 0 ? `(${count}) SkillSync` : 'SkillSync';
}

function upsertNotificationList(list = [], incoming, maxLen = null) {
  if (!incoming?.id) return list;
  const filtered = list.filter((item) => item.id !== incoming.id);
  const next = [incoming, ...filtered];
  next.sort((a, b) => {
    const tA = new Date(a.createdAt || 0).getTime();
    const tB = new Date(b.createdAt || 0).getTime();
    if (tB !== tA) return tB - tA;
    return String(b.id || '').localeCompare(String(a.id || ''));
  });
  return maxLen ? next.slice(0, maxLen) : next;
}

function mergeUniqueById(existing = [], incoming = []) {
  const seen = new Set(existing.map((i) => i.id));
  const merged = [...existing];
  for (const item of incoming) {
    if (item?.id && !seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

let boundSocket = null;
let socketHandlers = null;
let inFlightUnreadCountPromise = null;
let hasConnectedOnce = false;

const INITIAL_STATE = {
  items: [],
  recentItems: [],
  recentStatus: 'idle', // idle | loading | ready | error
  listStatus: 'idle', // idle | loading | ready | error
  loadingMore: false,
  filterUnread: false,
  nextCursor: null,
  hasMore: false,
  unreadCount: 0,
  unreadCountLoaded: false,
  error: null,
  preferences: null,
  prefsStatus: 'idle', // idle | loading | ready | error
  savingPrefs: false,
  prefsError: null,
};

export const useNotificationStore = create((set, get) => ({
  ...INITIAL_STATE,

  fetchUnreadCount: async ({ force = false } = {}) => {
    if (!force && get().unreadCountLoaded) {
      return get().unreadCount;
    }
    if (inFlightUnreadCountPromise) {
      return inFlightUnreadCountPromise;
    }

    inFlightUnreadCountPromise = getUnreadCountApi()
      .then((unreadCount) => {
        set({ unreadCount, unreadCountLoaded: true });
        syncDocumentTitle(unreadCount);
        return unreadCount;
      })
      .catch(() => get().unreadCount)
      .finally(() => {
        inFlightUnreadCountPromise = null;
      });

    return inFlightUnreadCountPromise;
  },

  fetchRecentNotifications: async () => {
    set((state) => ({
      recentStatus: state.recentStatus === 'idle' ? 'loading' : state.recentStatus,
    }));
    try {
      const data = await listNotificationsApi({ limit: 10 });
      set({
        recentItems: data.items,
        recentStatus: 'ready',
        unreadCount: data.unreadCount,
      });
      syncDocumentTitle(data.unreadCount);
      return data.items;
    } catch {
      set({ recentStatus: 'error' });
      return [];
    }
  },

  fetchNotifications: async ({ unread = get().filterUnread } = {}) => {
    set({
      filterUnread: Boolean(unread),
      listStatus: 'loading',
      error: null,
    });
    try {
      const data = await listNotificationsApi({
        limit: 20,
        unread: Boolean(unread),
      });
      set({
        items: data.items,
        nextCursor: data.nextCursor,
        hasMore: data.hasMore,
        unreadCount: data.unreadCount,
        listStatus: 'ready',
        error: null,
      });
      syncDocumentTitle(data.unreadCount);
      return data;
    } catch (err) {
      set({
        listStatus: 'error',
        error: err?.message || 'Unable to load notifications.',
      });
      throw err;
    }
  },

  loadMoreNotifications: async () => {
    const { hasMore, loadingMore, nextCursor, filterUnread } = get();
    if (!hasMore || loadingMore || !nextCursor) return null;

    set({ loadingMore: true });
    try {
      const data = await listNotificationsApi({
        cursor: nextCursor,
        limit: 20,
        unread: filterUnread,
      });
      set((state) => ({
        items: mergeUniqueById(state.items, data.items),
        nextCursor: data.nextCursor,
        hasMore: data.hasMore,
        unreadCount: data.unreadCount,
        loadingMore: false,
      }));
      syncDocumentTitle(data.unreadCount);
      return data;
    } catch (err) {
      set({ loadingMore: false });
      throw err;
    }
  },

  markRead: async (id) => {
    if (!id) return null;
    const nowIso = new Date().toISOString();
    const res = await markNotificationReadApi(id);
    const updatedNotif = res?.notification;
    const nextUnread =
      typeof res?.unreadCount === 'number' ? res.unreadCount : get().unreadCount;

    set((state) => {
      const applyUpdate = (item) => {
        if (item.id !== id) return item;
        return updatedNotif || { ...item, readAt: item.readAt || nowIso };
      };
      const nextItems = state.filterUnread
        ? state.items.filter((i) => i.id !== id)
        : state.items.map(applyUpdate);

      return {
        items: nextItems,
        recentItems: state.recentItems.map(applyUpdate),
        unreadCount: nextUnread,
      };
    });

    syncDocumentTitle(nextUnread);
    return res;
  },

  markAllRead: async () => {
    const nowIso = new Date().toISOString();
    const res = await markAllNotificationsReadApi();
    const nextUnread =
      typeof res?.unreadCount === 'number' ? res.unreadCount : 0;

    set((state) => ({
      items: state.filterUnread
        ? []
        : state.items.map((i) => ({ ...i, readAt: i.readAt || nowIso })),
      recentItems: state.recentItems.map((i) => ({
        ...i,
        readAt: i.readAt || nowIso,
      })),
      unreadCount: nextUnread,
    }));

    syncDocumentTitle(nextUnread);
    return res;
  },

  deleteOne: async (id) => {
    if (!id) return null;
    const res = await deleteNotificationApi(id);
    const nextUnread =
      typeof res?.unreadCount === 'number' ? res.unreadCount : get().unreadCount;

    set((state) => ({
      items: state.items.filter((i) => i.id !== id),
      recentItems: state.recentItems.filter((i) => i.id !== id),
      unreadCount: nextUnread,
    }));

    syncDocumentTitle(nextUnread);
    return res;
  },

  clearRead: async () => {
    const res = await clearReadNotificationsApi();
    const nextUnread =
      typeof res?.unreadCount === 'number' ? res.unreadCount : get().unreadCount;

    set((state) => ({
      items: state.items.filter((i) => !i.readAt),
      recentItems: state.recentItems.filter((i) => !i.readAt),
      unreadCount: nextUnread,
    }));

    syncDocumentTitle(nextUnread);
    return res;
  },

  fetchPreferences: async () => {
    set({ prefsStatus: 'loading', prefsError: null });
    try {
      const preferences = await getNotificationPreferencesApi();
      set({ preferences, prefsStatus: 'ready', prefsError: null });
      return preferences;
    } catch (err) {
      set({
        prefsStatus: 'error',
        prefsError: err?.message || 'Unable to load notification settings.',
      });
      throw err;
    }
  },

  savePreferences: async (payload) => {
    set({ savingPrefs: true, prefsError: null });
    try {
      const preferences = await updateNotificationPreferencesApi(payload);
      set({ preferences, prefsStatus: 'ready', savingPrefs: false, prefsError: null });
      return preferences;
    } catch (err) {
      set({
        savingPrefs: false,
        prefsError: err?.message || 'Unable to save notification settings.',
      });
      throw err;
    }
  },

  initRealtime: () => {
    const socket = getSocket();
    if (!socket) return;

    if (boundSocket === socket && socketHandlers) {
      return;
    }

    if (boundSocket && socketHandlers) {
      boundSocket.off('notification:new', socketHandlers.onNew);
      boundSocket.off('notification:count', socketHandlers.onCount);
      boundSocket.off('connect', socketHandlers.onConnect);
    }

    const onNew = (notification) => {
      if (!notification?.id) return;
      set((state) => ({
        recentItems: upsertNotificationList(state.recentItems, notification, 10),
        items:
          state.listStatus === 'ready'
            ? upsertNotificationList(state.items, notification)
            : state.items,
      }));
      if (
        notification.type === 'connection_request' ||
        notification.type === 'connection_accepted'
      ) {
        useConnectionStore.getState().fetchCounts({ force: true }).catch(() => {});
      }
    };

    const onCount = ({ unread } = {}) => {
      if (typeof unread !== 'number') return;
      set({ unreadCount: unread, unreadCountLoaded: true });
      syncDocumentTitle(unread);
    };

    const onConnect = () => {
      const isReconnect = hasConnectedOnce;
      hasConnectedOnce = true;
      if (!isReconnect) return;
      get().fetchUnreadCount({ force: true }).catch(() => {});
      if (get().recentStatus === 'ready') {
        get().fetchRecentNotifications().catch(() => {});
      }
    };

    socket.on('notification:new', onNew);
    socket.on('notification:count', onCount);
    socket.on('connect', onConnect);

    boundSocket = socket;
    socketHandlers = { onNew, onCount, onConnect };
  },

  teardownRealtime: () => {
    if (boundSocket && socketHandlers) {
      boundSocket.off('notification:new', socketHandlers.onNew);
      boundSocket.off('notification:count', socketHandlers.onCount);
      boundSocket.off('connect', socketHandlers.onConnect);
    }
    boundSocket = null;
    socketHandlers = null;
    hasConnectedOnce = false;
  },

  resetNotificationState: () => {
    get().teardownRealtime();
    inFlightUnreadCountPromise = null;
    set({ ...INITIAL_STATE });
    syncDocumentTitle(0);
  },
}));
