import { create } from 'zustand';
import {
  bookSessionApi,
  cancelSessionApi,
  completeSessionApi,
  confirmSessionApi,
  declineSessionApi,
  getBookableMentorsApi,
  getSessionSummaryApi,
  listSessionsApi,
  markSessionNoShowApi,
} from '../api/sessions';

let summaryInFlight = null;
let bookableInFlight = null;

export const useSessionStore = create((set, get) => ({
  items: [],
  pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  listStatus: 'idle',
  listError: null,
  activeFilter: { when: 'upcoming', status: '' },

  summary: null,
  summaryStatus: 'idle',

  bookableMentorIds: [],
  bookableStatus: 'idle',

  actionLoadingId: null,

  fetchSummary: async ({ force = false } = {}) => {
    const state = get();
    if (!force && state.summaryStatus === 'ready' && state.summary) {
      return state.summary;
    }
    if (summaryInFlight) return summaryInFlight;

    set({ summaryStatus: 'loading' });
    const req = getSessionSummaryApi()
      .then((data) => {
        set({ summary: data, summaryStatus: 'ready' });
        return data;
      })
      .catch(() => {
        set({ summaryStatus: 'error' });
        return null;
      })
      .finally(() => {
        if (summaryInFlight === req) {
          summaryInFlight = null;
        }
      });

    summaryInFlight = req;
    return req;
  },

  fetchBookableMentors: async ({ force = false } = {}) => {
    const state = get();
    if (!force && state.bookableStatus === 'ready') {
      return state.bookableMentorIds;
    }
    if (bookableInFlight) return bookableInFlight;

    set({ bookableStatus: 'loading' });
    const req = getBookableMentorsApi()
      .then((data) => {
        const ids = Array.isArray(data?.mentorIds) ? data.mentorIds : [];
        set({ bookableMentorIds: ids, bookableStatus: 'ready' });
        return ids;
      })
      .catch(() => {
        set({ bookableStatus: 'error' });
        return [];
      })
      .finally(() => {
        if (bookableInFlight === req) {
          bookableInFlight = null;
        }
      });

    bookableInFlight = req;
    return req;
  },

  fetchSessions: async (params = {}) => {
    const nextFilter = {
      when: params.when ?? get().activeFilter.when ?? 'upcoming',
      status: params.status ?? '',
      role: params.role ?? '',
      page: params.page ?? 1,
    };

    const query = { page: nextFilter.page, limit: 20 };
    if (nextFilter.when) query.when = nextFilter.when;
    if (nextFilter.status) query.status = nextFilter.status;
    if (nextFilter.role) query.role = nextFilter.role;

    set({
      listStatus: 'loading',
      listError: null,
      activeFilter: { when: nextFilter.when, status: nextFilter.status },
    });

    try {
      const data = await listSessionsApi(query);
      set({
        items: Array.isArray(data.sessions) ? data.sessions : [],
        pagination: data.pagination || {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 1,
        },
        listStatus: 'ready',
        listError: null,
      });
      return data;
    } catch (err) {
      set({
        listStatus: 'error',
        listError: err?.message || 'Unable to load sessions.',
      });
      return null;
    }
  },

  bookSession: async (payload) => {
    const data = await bookSessionApi(payload);
    if (data.session) {
      set({ summary: null, summaryStatus: 'idle' });
    }
    return data.session;
  },

  runSessionAction: async (id, action, payload = {}) => {
    set({ actionLoadingId: id });
    try {
      let data;
      if (action === 'confirm') {
        data = await confirmSessionApi(id, payload);
      } else if (action === 'decline') {
        data = await declineSessionApi(id, payload);
      } else if (action === 'cancel') {
        data = await cancelSessionApi(id, payload);
      } else if (action === 'complete') {
        data = await completeSessionApi(id, payload);
      } else if (action === 'no-show') {
        data = await markSessionNoShowApi(id, payload);
      } else {
        throw new Error(`Unsupported session action: ${action}`);
      }

      if (data?.session) {
        set((state) => ({
          items: state.items.map((item) =>
            item.id === id ? data.session : item,
          ),
          summary: null,
          summaryStatus: 'idle',
          actionLoadingId: null,
        }));
      } else {
        set({ actionLoadingId: null });
      }
      return data?.session;
    } catch (err) {
      set({ actionLoadingId: null });
      throw err;
    }
  },

  resetSessionState: () => {
    summaryInFlight = null;
    bookableInFlight = null;
    set({
      items: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
      listStatus: 'idle',
      listError: null,
      activeFilter: { when: 'upcoming', status: '' },
      summary: null,
      summaryStatus: 'idle',
      bookableMentorIds: [],
      bookableStatus: 'idle',
      actionLoadingId: null,
    });
  },
}));
