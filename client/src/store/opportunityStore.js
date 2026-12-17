import axios from 'axios';
import { create } from 'zustand';
import {
  applyToOpportunityApi,
  browseOpportunitiesApi,
  createOpportunityApi,
  getMyOpportunitiesApi,
  getOpportunityDetailApi,
  listOpportunityApplicantsApi,
  reportOpportunityApi,
  updateOpportunityApi,
  updateOpportunityStatusApi,
} from '../api/opportunities';
import {
  getApplicationResumeUrlApi,
  updateApplicationStatusApi,
  updatePosterNotesApi,
} from '../api/applications';

let browseAbortController = null;
let browseRequestSeq = 0;

function isCanceledError(err) {
  return (
    err?.name === 'AbortError' ||
    err?.name === 'CanceledError' ||
    axios.isCancel?.(err) ||
    err?.code === 'ERR_CANCELED'
  );
}

export const useOpportunityStore = create((set, get) => ({
  // Browse feed
  items: [],
  pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  browseStatus: 'idle',
  browseError: null,

  // Mentor's posted opportunities
  myPosts: [],
  quota: null,
  mineStatus: 'idle',
  mineError: null,

  // Active opportunity detail
  detail: null,
  detailStatus: 'idle',
  detailError: null,

  // Manage opportunity applicants (poster only)
  applicants: [],
  applicantsPagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  applicantsStatus: 'idle',
  applicantsError: null,

  browseOpportunities: async (params = {}) => {
    if (browseAbortController) {
      browseAbortController.abort();
    }
    browseAbortController = new AbortController();
    const seq = ++browseRequestSeq;

    set({ browseStatus: 'loading', browseError: null });
    try {
      const data = await browseOpportunitiesApi(
        params,
        browseAbortController.signal,
      );
      if (seq !== browseRequestSeq) return null;
      set({
        items: Array.isArray(data.items) ? data.items : [],
        pagination: data.pagination || {
          page: params.page || 1,
          limit: 20,
          total: 0,
          totalPages: 1,
        },
        browseStatus: 'ready',
        browseError: null,
      });
      return data;
    } catch (err) {
      if (seq !== browseRequestSeq || isCanceledError(err)) {
        return null;
      }
      set({
        browseStatus: 'error',
        browseError: err?.message || 'Could not load opportunities.',
      });
      return null;
    }
  },

  fetchMyOpportunities: async () => {
    set({ mineStatus: 'loading', mineError: null });
    try {
      const data = await getMyOpportunitiesApi();
      set({
        myPosts: Array.isArray(data.items) ? data.items : [],
        quota: data.quota || null,
        mineStatus: 'ready',
        mineError: null,
      });
      return data;
    } catch (err) {
      set({
        mineStatus: 'error',
        mineError: err?.message || 'Could not load your posted opportunities.',
      });
      return null;
    }
  },

  fetchOpportunityDetail: async (id) => {
    set({ detailStatus: 'loading', detailError: null });
    try {
      const data = await getOpportunityDetailApi(id);
      set({
        detail: data.opportunity || null,
        detailStatus: 'ready',
        detailError: null,
      });
      return data.opportunity;
    } catch (err) {
      set({
        detail: null,
        detailStatus: 'error',
        detailError: err?.message || 'Could not load opportunity details.',
      });
      return null;
    }
  },

  createOpportunity: async (payload) => {
    const data = await createOpportunityApi(payload);
    if (data.opportunity) {
      set((state) => ({
        myPosts: [data.opportunity, ...state.myPosts],
        quota: data.quota || state.quota,
      }));
    }
    return data;
  },

  updateOpportunity: async (id, payload) => {
    const data = await updateOpportunityApi(id, payload);
    if (data.opportunity) {
      set((state) => ({
        detail:
          state.detail?.id === id ? { ...state.detail, ...data.opportunity } : state.detail,
        myPosts: state.myPosts.map((p) =>
          p.id === id ? { ...p, ...data.opportunity } : p,
        ),
      }));
    }
    return data;
  },

  updateOpportunityStatus: async (id, status) => {
    const data = await updateOpportunityStatusApi(id, status);
    if (data.opportunity) {
      set((state) => ({
        detail:
          state.detail?.id === id ? { ...state.detail, ...data.opportunity } : state.detail,
        myPosts:
          status === 'removed'
            ? state.myPosts.filter((p) => p.id !== id)
            : state.myPosts.map((p) =>
                p.id === id ? { ...p, ...data.opportunity } : p,
              ),
      }));
    }
    return data;
  },

  reportOpportunity: async (id, payload) => {
    const data = await reportOpportunityApi(id, payload);
    set((state) => ({
      detail:
        state.detail?.id === id ? { ...state.detail, hasReported: true } : state.detail,
    }));
    return data;
  },

  applyToOpportunity: async (id, payload) => {
    const data = await applyToOpportunityApi(id, payload);
    set((state) => ({
      detail:
        state.detail?.id === id
          ? {
              ...state.detail,
              hasApplied: true,
              myApplicationId: data.application?.id || null,
              myApplicationStatus: data.application?.status || 'submitted',
            }
          : state.detail,
      items: state.items.map((item) =>
        item.id === id
          ? {
              ...item,
              hasApplied: true,
              myApplicationId: data.application?.id || null,
              myApplicationStatus: data.application?.status || 'submitted',
            }
          : item,
      ),
    }));
    return data;
  },

  fetchApplicants: async (opportunityId, params = {}) => {
    set({ applicantsStatus: 'loading', applicantsError: null });
    try {
      const data = await listOpportunityApplicantsApi(opportunityId, params);
      set({
        applicants: Array.isArray(data.items) ? data.items : [],
        applicantsPagination: data.pagination || {
          page: params.page || 1,
          limit: 20,
          total: 0,
          totalPages: 1,
        },
        applicantsStatus: 'ready',
        applicantsError: null,
      });
      return data;
    } catch (err) {
      set({
        applicantsStatus: 'error',
        applicantsError: err?.message || 'Could not load applicants.',
      });
      return null;
    }
  },

  updateApplicantStatus: async (applicationId, payload) => {
    const data = await updateApplicationStatusApi(applicationId, payload);
    if (data.application) {
      set((state) => ({
        applicants: state.applicants.map((a) =>
          a.id === applicationId ? data.application : a,
        ),
      }));
      // Refresh opportunity detail so statusCounts strip stays accurate
      const currentDetailId = get().detail?.id;
      if (currentDetailId) {
        get().fetchOpportunityDetail(currentDetailId).catch(() => {});
      }
    }
    return data;
  },

  savePosterNotes: async (applicationId, posterNotes) => {
    const data = await updatePosterNotesApi(applicationId, posterNotes);
    if (data.application) {
      set((state) => ({
        applicants: state.applicants.map((a) =>
          a.id === applicationId ? data.application : a,
        ),
      }));
    }
    return data;
  },

  fetchApplicantResumeUrl: async (applicationId) => {
    return getApplicationResumeUrlApi(applicationId);
  },

  resetOpportunityState: () => {
    if (browseAbortController) {
      browseAbortController.abort();
      browseAbortController = null;
    }
    browseRequestSeq += 1;
    set({
      items: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
      browseStatus: 'idle',
      browseError: null,
      myPosts: [],
      quota: null,
      mineStatus: 'idle',
      mineError: null,
      detail: null,
      detailStatus: 'idle',
      detailError: null,
      applicants: [],
      applicantsPagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
      applicantsStatus: 'idle',
      applicantsError: null,
    });
  },
}));
