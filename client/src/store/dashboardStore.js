import { create } from 'zustand';
import { getDashboardSummaryApi } from '../api/dashboard';

const FOCUS_THROTTLE_MS = 60 * 1000;

export const useDashboardStore = create((set, get) => ({
  summary: null,
  status: 'idle',
  error: null,
  lastFetchedAt: 0,

  fetchSummary: async ({ force = false, fromFocus = false } = {}) => {
    const now = Date.now();
    const { status, lastFetchedAt } = get();
    if (status === 'loading') return null;
    if (fromFocus && !force && lastFetchedAt > 0 && now - lastFetchedAt < FOCUS_THROTTLE_MS) {
      return get().summary;
    }

    set({ status: get().summary ? 'refreshing' : 'loading', error: null });
    try {
      const data = await getDashboardSummaryApi();
      set({
        summary: data,
        status: 'ready',
        error: null,
        lastFetchedAt: Date.now(),
      });
      return data;
    } catch (err) {
      set({
        status: get().summary ? 'ready' : 'error',
        error: err?.message || 'Could not load dashboard summary.',
      });
      return null;
    }
  },

  resetDashboardState: () => {
    set({
      summary: null,
      status: 'idle',
      error: null,
      lastFetchedAt: 0,
    });
  },
}));
