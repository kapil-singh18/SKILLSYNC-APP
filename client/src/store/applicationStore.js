import { create } from 'zustand';
import {
  createTrackedApplicationApi,
  deleteTrackedApplicationApi,
  getApplicationSummaryApi,
  listApplicationsApi,
  updateTrackedApplicationApi,
  withdrawApplicationApi,
} from '../api/applications';

let summaryInFlight = null;

export const useApplicationStore = create((set, get) => ({
  // Tracked applications (external & manual)
  trackedItems: [],
  trackedPagination: { page: 1, limit: 50, total: 0, totalPages: 1 },
  trackedStatus: 'idle',
  trackedError: null,

  // Opportunity applications (learner submissions)
  opportunityApps: [],
  opportunityPagination: { page: 1, limit: 50, total: 0, totalPages: 1 },
  opportunityStatus: 'idle',
  opportunityError: null,

  // Dashboard summary
  summary: null,
  summaryStatus: 'idle',

  fetchSummary: async ({ force = false } = {}) => {
    const state = get();
    if (!force && state.summaryStatus === 'ready' && state.summary) {
      return state.summary;
    }
    if (summaryInFlight) return summaryInFlight;

    set({ summaryStatus: 'loading' });
    const req = getApplicationSummaryApi()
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

  fetchTracked: async (params = {}) => {
    set({ trackedStatus: 'loading', trackedError: null });
    try {
      const data = await listApplicationsApi({
        kind: 'tracked',
        page: params.page || 1,
        ...(params.status ? { status: params.status } : {}),
      });
      set({
        trackedItems: Array.isArray(data.items) ? data.items : [],
        trackedPagination: data.pagination || {
          page: params.page || 1,
          limit: 50,
          total: 0,
          totalPages: 1,
        },
        trackedStatus: 'ready',
        trackedError: null,
      });
      return data;
    } catch (err) {
      set({
        trackedStatus: 'error',
        trackedError: err?.message || 'Could not load tracked applications.',
      });
      return null;
    }
  },

  fetchOpportunityApps: async (params = {}) => {
    set({ opportunityStatus: 'loading', opportunityError: null });
    try {
      const data = await listApplicationsApi({
        kind: 'opportunity',
        page: params.page || 1,
        ...(params.status ? { status: params.status } : {}),
      });
      set({
        opportunityApps: Array.isArray(data.items) ? data.items : [],
        opportunityPagination: data.pagination || {
          page: params.page || 1,
          limit: 50,
          total: 0,
          totalPages: 1,
        },
        opportunityStatus: 'ready',
        opportunityError: null,
      });
      return data;
    } catch (err) {
      set({
        opportunityStatus: 'error',
        opportunityError: err?.message || 'Could not load your applications.',
      });
      return null;
    }
  },

  createTracked: async (payload) => {
    const data = await createTrackedApplicationApi(payload);
    if (data.application) {
      set((state) => ({
        trackedItems: [data.application, ...state.trackedItems],
        summary: null,
        summaryStatus: 'idle',
      }));
    }
    return data.application;
  },

  // Optimistic update with automatic rollback on server error
  updateTracked: async (id, payload) => {
    const prevItems = get().trackedItems;
    const prevTarget = prevItems.find((item) => item.id === id);
    if (!prevTarget) {
      const data = await updateTrackedApplicationApi(id, payload);
      return data.application;
    }

    const optimisticPatch = { ...prevTarget };
    if (payload.status !== undefined) {
      optimisticPatch.status = payload.status;
      if (payload.status === 'applied' && !optimisticPatch.appliedAt) {
        optimisticPatch.appliedAt = new Date().toISOString();
      }
    }
    if (payload.notes !== undefined) {
      optimisticPatch.notes = payload.notes;
    }
    if (payload.nextActionAt !== undefined) {
      optimisticPatch.nextActionAt = payload.nextActionAt;
    }

    set((state) => ({
      trackedItems: state.trackedItems.map((item) =>
        item.id === id ? optimisticPatch : item,
      ),
    }));

    try {
      const data = await updateTrackedApplicationApi(id, payload);
      if (data.application) {
        set((state) => ({
          trackedItems: state.trackedItems.map((item) =>
            item.id === id ? data.application : item,
          ),
          summary: null,
          summaryStatus: 'idle',
        }));
      }
      return data.application;
    } catch (err) {
      set({ trackedItems: prevItems });
      throw err;
    }
  },

  deleteTracked: async (id) => {
    const prevItems = get().trackedItems;
    set((state) => ({
      trackedItems: state.trackedItems.filter((item) => item.id !== id),
    }));
    try {
      const data = await deleteTrackedApplicationApi(id);
      set({ summary: null, summaryStatus: 'idle' });
      return data;
    } catch (err) {
      set({ trackedItems: prevItems });
      throw err;
    }
  },

  withdrawOpportunityApp: async (id) => {
    const data = await withdrawApplicationApi(id);
    if (data.application) {
      set((state) => ({
        opportunityApps: state.opportunityApps.map((item) =>
          item.id === id ? data.application : item,
        ),
        summary: null,
        summaryStatus: 'idle',
      }));
    }
    return data.application;
  },

  resetApplicationState: () => {
    summaryInFlight = null;
    set({
      trackedItems: [],
      trackedPagination: { page: 1, limit: 50, total: 0, totalPages: 1 },
      trackedStatus: 'idle',
      trackedError: null,
      opportunityApps: [],
      opportunityPagination: { page: 1, limit: 50, total: 0, totalPages: 1 },
      opportunityStatus: 'idle',
      opportunityError: null,
      summary: null,
      summaryStatus: 'idle',
    });
  },
}));
