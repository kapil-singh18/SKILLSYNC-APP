import axios from 'axios';
import { create } from 'zustand';
import {
  explainJobFitApi,
  getJobDetailApi,
  getJobPreferencesApi,
  getSuggestedJobsApi,
  listSavedJobsApi,
  saveJobApi,
  searchJobsApi,
  unsaveJobApi,
  updateJobPreferencesApi,
} from '../api/jobs';

let searchAbortController = null;
let searchRequestSeq = 0;
let suggestedAbortController = null;
let suggestedRequestSeq = 0;
let dashboardFetchInFlight = null;

function isCanceledError(err) {
  return (
    err?.name === 'AbortError' ||
    err?.name === 'CanceledError' ||
    axios.isCancel?.(err) ||
    err?.code === 'ERR_CANCELED'
  );
}

function makeJobIdentityKey(job) {
  if (!job) return '';
  if (job.source && job.country && job.externalId) {
    return `${job.source}:${job.country}:${job.externalId}`;
  }
  return String(job.id || job.jobId || '');
}

function updateSavedFlags(list, targetKey, saved, savedId) {
  return list.map((item) =>
    makeJobIdentityKey(item) === targetKey
      ? { ...item, saved, savedId: saved ? savedId : null }
      : item,
  );
}

export const useJobStore = create((set, get) => ({
  // Search state
  searchResults: [],
  searchTotal: 0,
  searchPage: 1,
  searchHasMore: false,
  searchStatus: 'idle',
  searchLoadingMore: false,
  searchError: null,
  searchAttribution: { label: 'Jobs by Adzuna', url: 'https://www.adzuna.com' },
  hasSearched: false,

  // Suggested ("For you") state
  suggestedResults: [],
  suggestedStatus: 'idle',
  suggestedError: null,
  suggestedNeedsProfile: false,
  suggestedQueries: [],

  // Dashboard cache-only state (fetches at most once per session)
  dashboardSuggested: [],
  dashboardSuggestedFetched: false,

  // Saved jobs state
  savedJobs: [],
  savedPagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  savedStatus: 'idle',
  savedError: null,
  maxSaved: 100,

  // Preferences state
  preferences: { country: 'in', location: '', roles: [] },
  preferencesLoaded: false,

  // Active drawer / detail & AI fit explanations
  activeJob: null,
  detailStatus: 'idle',
  detailError: null,
  explanationsByJobKey: {},
  explainingJobId: null,
  explainError: null,
  savingIds: {},

  loadPreferences: async () => {
    const state = get();
    if (state.preferencesLoaded) return state.preferences;
    try {
      const prefs = await getJobPreferencesApi();
      set({
        preferences: {
          country: prefs.country || 'in',
          location: prefs.location || '',
          roles: Array.isArray(prefs.roles) ? prefs.roles : [],
        },
        preferencesLoaded: true,
      });
      return prefs;
    } catch {
      set({ preferencesLoaded: true });
      return state.preferences;
    }
  },

  savePreferences: async (payload) => {
    try {
      const updated = await updateJobPreferencesApi(payload);
      set({
        preferences: {
          country: updated.country || 'in',
          location: updated.location || '',
          roles: Array.isArray(updated.roles) ? updated.roles : [],
        },
        preferencesLoaded: true,
      });
      return updated;
    } catch {
      return null;
    }
  },

  searchJobs: async (params = {}, { append = false } = {}) => {
    if (searchAbortController) {
      searchAbortController.abort();
    }
    searchAbortController = new AbortController();
    const seq = ++searchRequestSeq;

    set({
      ...(append
        ? { searchLoadingMore: true }
        : { searchStatus: 'loading', hasSearched: true }),
      searchError: null,
    });

    try {
      const data = await searchJobsApi(params, searchAbortController.signal);
      if (seq !== searchRequestSeq) return null;

      set((state) => {
        const incoming = Array.isArray(data.items) ? data.items : [];
        let nextResults = incoming;
        if (append) {
          const existingKeys = new Set(state.searchResults.map(makeJobIdentityKey));
          const fresh = incoming.filter(
            (item) => !existingKeys.has(makeJobIdentityKey(item)),
          );
          nextResults = [...state.searchResults, ...fresh];
        }
        return {
          searchResults: nextResults,
          searchTotal: data.total ?? nextResults.length,
          searchPage: data.page ?? params.page ?? 1,
          searchHasMore: Boolean(data.hasMore),
          searchStatus: 'ready',
          searchLoadingMore: false,
          searchError: null,
          searchAttribution: data.attribution || state.searchAttribution,
        };
      });
      return data;
    } catch (err) {
      if (seq !== searchRequestSeq || isCanceledError(err)) {
        return null;
      }
      set({
        searchStatus: append ? 'ready' : 'error',
        searchLoadingMore: false,
        searchError: {
          code: err.code || 'API_ERROR',
          message: err.message || 'Could not search jobs right now.',
        },
      });
      return null;
    }
  },

  fetchSuggested: async (params = {}, { force = false } = {}) => {
    const state = get();
    if (!force && state.suggestedStatus === 'ready' && state.suggestedResults.length > 0) {
      return state.suggestedResults;
    }

    if (suggestedAbortController) {
      suggestedAbortController.abort();
    }
    suggestedAbortController = new AbortController();
    const seq = ++suggestedRequestSeq;

    set({ suggestedStatus: 'loading', suggestedError: null });

    try {
      const data = await getSuggestedJobsApi(
        params,
        suggestedAbortController.signal,
      );
      if (seq !== suggestedRequestSeq) return null;

      set({
        suggestedResults: Array.isArray(data.items) ? data.items : [],
        suggestedStatus: 'ready',
        suggestedError: null,
        suggestedNeedsProfile: Boolean(data.needsProfile),
        suggestedQueries: Array.isArray(data.queries) ? data.queries : [],
      });
      return data;
    } catch (err) {
      if (seq !== suggestedRequestSeq || isCanceledError(err)) {
        return null;
      }
      set({
        suggestedStatus: 'error',
        suggestedError: {
          code: err.code || 'API_ERROR',
          message: err.message || 'Could not load job recommendations.',
        },
      });
      return null;
    }
  },

  fetchDashboardSuggested: async () => {
    const state = get();
    if (state.dashboardSuggestedFetched) {
      return state.dashboardSuggested;
    }
    if (dashboardFetchInFlight) {
      return dashboardFetchInFlight;
    }

    const req = getSuggestedJobsApi({ cacheOnly: true })
      .then((data) => {
        const items = Array.isArray(data?.items) ? data.items.slice(0, 3) : [];
        set({
          dashboardSuggested: items,
          dashboardSuggestedFetched: true,
        });
        return items;
      })
      .catch(() => {
        set({ dashboardSuggestedFetched: true });
        return [];
      })
      .finally(() => {
        if (dashboardFetchInFlight === req) {
          dashboardFetchInFlight = null;
        }
      });

    dashboardFetchInFlight = req;
    return req;
  },

  fetchSaved: async ({ page = 1 } = {}) => {
    set({ savedStatus: 'loading', savedError: null });
    try {
      const data = await listSavedJobsApi({ page, limit: 20 });
      set({
        savedJobs: Array.isArray(data.items) ? data.items : [],
        savedPagination: data.pagination || {
          page,
          limit: 20,
          total: 0,
          totalPages: 1,
        },
        maxSaved: data.maxSaved || 100,
        savedStatus: 'ready',
        savedError: null,
      });
      return data;
    } catch (err) {
      set({
        savedStatus: 'error',
        savedError: {
          code: err.code || 'API_ERROR',
          message: err.message || 'Could not load saved jobs.',
        },
      });
      return null;
    }
  },

  openJobDetail: async (job) => {
    if (!job) return;
    const identityKey = makeJobIdentityKey(job);
    const liveListingId = job.jobId !== undefined ? job.jobId : job.id;

    set({
      activeJob: job,
      detailStatus: liveListingId ? 'loading' : 'ready',
      detailError: null,
      explainError: null,
    });

    if (!liveListingId) return;

    try {
      const data = await getJobDetailApi(liveListingId);
      set((state) => {
        if (makeJobIdentityKey(state.activeJob) !== identityKey) {
          return state;
        }
        const nextExplanations = { ...state.explanationsByJobKey };
        if (data.explanation) {
          nextExplanations[identityKey] = {
            ...data.explanation,
            insightSource: data.insightSource || 'ai',
          };
        }
        return {
          activeJob: data.job ? { ...job, ...data.job } : state.activeJob,
          detailStatus: 'ready',
          detailError: null,
          explanationsByJobKey: nextExplanations,
        };
      });
    } catch (err) {
      set((state) => {
        if (makeJobIdentityKey(state.activeJob) !== identityKey) {
          return state;
        }
        // If this was a saved job whose 3-day live listing expired, keep displaying its durable snapshot.
        if (err.code === 'JOB_EXPIRED' && job.saved) {
          return {
            activeJob: { ...state.activeJob, liveExpired: true },
            detailStatus: 'ready',
            detailError: null,
          };
        }
        return {
          detailStatus: 'error',
          detailError: {
            code: err.code || 'API_ERROR',
            message: err.message || 'Could not load job details.',
          },
        };
      });
    }
  },

  closeJobDetail: () => {
    set({
      activeJob: null,
      detailStatus: 'idle',
      detailError: null,
      explainError: null,
    });
  },

  explainFit: async (job) => {
    if (!job) return null;
    const identityKey = makeJobIdentityKey(job);
    const liveListingId = job.jobId !== undefined ? job.jobId : job.id;
    if (!liveListingId) return null;

    set({ explainingJobId: liveListingId, explainError: null });
    try {
      const data = await explainJobFitApi(liveListingId);
      set((state) => ({
        explainingJobId: null,
        explainError: null,
        explanationsByJobKey: {
          ...state.explanationsByJobKey,
          [identityKey]: {
            ...data.explanation,
            insightSource: data.insightSource || 'template',
            cached: Boolean(data.cached),
          },
        },
      }));
      return data;
    } catch (err) {
      set({
        explainingJobId: null,
        explainError: {
          code: err.code || 'API_ERROR',
          message: err.message || 'Could not generate fit explanation.',
        },
      });
      throw err;
    }
  },

  toggleSaveJob: async (job) => {
    if (!job) return null;
    const targetKey = makeJobIdentityKey(job);
    if (get().savingIds[targetKey]) return null;

    const wasSaved = Boolean(job.saved);
    const prevSavedId = job.savedId || null;
    const liveListingId = job.jobId !== undefined ? job.jobId : job.id;

    // Optimistic update
    set((state) => ({
      savingIds: { ...state.savingIds, [targetKey]: true },
      searchResults: updateSavedFlags(
        state.searchResults,
        targetKey,
        !wasSaved,
        prevSavedId,
      ),
      suggestedResults: updateSavedFlags(
        state.suggestedResults,
        targetKey,
        !wasSaved,
        prevSavedId,
      ),
      dashboardSuggested: updateSavedFlags(
        state.dashboardSuggested,
        targetKey,
        !wasSaved,
        prevSavedId,
      ),
      activeJob:
        makeJobIdentityKey(state.activeJob) === targetKey
          ? { ...state.activeJob, saved: !wasSaved }
          : state.activeJob,
    }));

    try {
      if (wasSaved && prevSavedId) {
        await unsaveJobApi(prevSavedId);
        set((state) => {
          const nextSaving = { ...state.savingIds };
          delete nextSaving[targetKey];
          return {
            savingIds: nextSaving,
            savedJobs: state.savedJobs.filter(
              (item) =>
                item.savedId !== prevSavedId &&
                makeJobIdentityKey(item) !== targetKey,
            ),
            savedPagination: {
              ...state.savedPagination,
              total: Math.max(0, (state.savedPagination.total || 0) - 1),
            },
            activeJob:
              makeJobIdentityKey(state.activeJob) === targetKey
                ? { ...state.activeJob, saved: false, savedId: null }
                : state.activeJob,
          };
        });
        return { saved: false };
      }

      if (!liveListingId) {
        throw new Error('Cannot save job without an active listing ID.');
      }

      const res = await saveJobApi(liveListingId);
      const savedId = res.savedJob?.id || null;
      set((state) => {
        const nextSaving = { ...state.savingIds };
        delete nextSaving[targetKey];
        return {
          savingIds: nextSaving,
          searchResults: updateSavedFlags(
            state.searchResults,
            targetKey,
            true,
            savedId,
          ),
          suggestedResults: updateSavedFlags(
            state.suggestedResults,
            targetKey,
            true,
            savedId,
          ),
          dashboardSuggested: updateSavedFlags(
            state.dashboardSuggested,
            targetKey,
            true,
            savedId,
          ),
          activeJob:
            makeJobIdentityKey(state.activeJob) === targetKey
              ? { ...state.activeJob, saved: true, savedId }
              : state.activeJob,
        };
      });
      return { saved: true, savedId };
    } catch (err) {
      // Rollback optimistic change
      set((state) => {
        const nextSaving = { ...state.savingIds };
        delete nextSaving[targetKey];
        return {
          savingIds: nextSaving,
          searchResults: updateSavedFlags(
            state.searchResults,
            targetKey,
            wasSaved,
            prevSavedId,
          ),
          suggestedResults: updateSavedFlags(
            state.suggestedResults,
            targetKey,
            wasSaved,
            prevSavedId,
          ),
          dashboardSuggested: updateSavedFlags(
            state.dashboardSuggested,
            targetKey,
            wasSaved,
            prevSavedId,
          ),
          activeJob:
            makeJobIdentityKey(state.activeJob) === targetKey
              ? { ...state.activeJob, saved: wasSaved, savedId: prevSavedId }
              : state.activeJob,
        };
      });
      throw err;
    }
  },

  resetJobState: () => {
    if (searchAbortController) {
      searchAbortController.abort();
      searchAbortController = null;
    }
    if (suggestedAbortController) {
      suggestedAbortController.abort();
      suggestedAbortController = null;
    }
    searchRequestSeq += 1;
    suggestedRequestSeq += 1;
    dashboardFetchInFlight = null;

    set({
      searchResults: [],
      searchTotal: 0,
      searchPage: 1,
      searchHasMore: false,
      searchStatus: 'idle',
      searchLoadingMore: false,
      searchError: null,
      hasSearched: false,
      suggestedResults: [],
      suggestedStatus: 'idle',
      suggestedError: null,
      suggestedNeedsProfile: false,
      suggestedQueries: [],
      dashboardSuggested: [],
      dashboardSuggestedFetched: false,
      savedJobs: [],
      savedPagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
      savedStatus: 'idle',
      savedError: null,
      preferences: { country: 'in', location: '', roles: [] },
      preferencesLoaded: false,
      activeJob: null,
      detailStatus: 'idle',
      detailError: null,
      explanationsByJobKey: {},
      explainingJobId: null,
      explainError: null,
      savingIds: {},
    });
  },
}));
