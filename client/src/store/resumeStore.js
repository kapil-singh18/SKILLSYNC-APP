import { create } from 'zustand';
import {
  analyzeResumeApi,
  deleteResumeApi,
  getPrimaryResumeSummaryApi,
  getResumeApi,
  getResumeDownloadUrlApi,
  importResumeSkillsApi,
  listResumesApi,
  updateResumeApi,
  uploadResumeApi,
} from '../api/resumes';
import { useProfileStore } from './profileStore';

let inFlightSummaryPromise = null;

export const useResumeStore = create((set, get) => ({
  resumes: [],
  activeResume: null,
  activeAnalysis: null,
  primarySummary: null,
  primarySummaryStatus: 'idle',

  listStatus: 'idle',
  listError: null,

  detailStatus: 'idle',
  detailError: null,

  uploading: false,
  uploadProgress: 0,
  uploadError: null,

  analyzingIds: {},
  analyzeError: null,

  mutatingId: null,
  importingSkills: false,

  fetchAll: async () => {
    set({ listStatus: 'loading', listError: null });
    try {
      const data = await listResumesApi();
      set({
        resumes: Array.isArray(data.resumes) ? data.resumes : [],
        listStatus: 'ready',
        listError: null,
      });
      return data.resumes || [];
    } catch (err) {
      set({
        listStatus: 'error',
        listError: err.message || 'Could not load your resumes.',
      });
      throw err;
    }
  },

  fetchOne: async (id) => {
    set({ detailStatus: 'loading', detailError: null, analyzeError: null });
    try {
      const data = await getResumeApi(id);
      set({
        activeResume: data.resume || null,
        activeAnalysis: data.analysis || null,
        detailStatus: 'ready',
        detailError: null,
      });
      return data;
    } catch (err) {
      set({
        activeResume: null,
        activeAnalysis: null,
        detailStatus: 'error',
        detailError: err,
      });
      throw err;
    }
  },

  fetchPrimarySummary: async ({ force = false } = {}) => {
    const state = get();
    if (!force && state.primarySummaryStatus === 'ready' && state.primarySummary) {
      return state.primarySummary;
    }
    if (!force && inFlightSummaryPromise) {
      return inFlightSummaryPromise;
    }

    set({ primarySummaryStatus: 'loading' });
    const req = getPrimaryResumeSummaryApi()
      .then((summary) => {
        set({
          primarySummary: summary,
          primarySummaryStatus: 'ready',
        });
        return summary;
      })
      .catch(() => {
        set({ primarySummaryStatus: 'error' });
        return null;
      })
      .finally(() => {
        if (inFlightSummaryPromise === req) {
          inFlightSummaryPromise = null;
        }
      });

    inFlightSummaryPromise = req;
    return req;
  },

  upload: async (file, label) => {
    set({ uploading: true, uploadProgress: 0, uploadError: null });
    try {
      const data = await uploadResumeApi(file, {
        label,
        onUploadProgress: (evt) => {
          if (evt.total && evt.total > 0) {
            const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
            set({ uploadProgress: pct });
          }
        },
      });
      const created = data.resume;
      set((state) => ({
        uploading: false,
        uploadProgress: 100,
        uploadError: null,
        resumes: [
          { ...created, latestAnalysis: null },
          ...state.resumes.map((r) =>
            created.isPrimary ? { ...r, isPrimary: false } : r,
          ),
        ],
        primarySummary: created.isPrimary
          ? {
              hasResume: true,
              resumeId: created.id,
              label: created.label,
              status: created.status,
              analyzedAt: null,
              experienceLevel: null,
              topSkills: [],
              suggestedRoles: [],
            }
          : state.primarySummary,
      }));
      return created;
    } catch (err) {
      set({
        uploading: false,
        uploadProgress: 0,
        uploadError: {
          code: err.code || 'API_ERROR',
          message: err.message || 'Could not upload resume.',
        },
      });
      throw err;
    }
  },

  clearUploadError: () => {
    set({ uploadError: null });
  },

  analyze: async (id) => {
    set((state) => ({
      analyzingIds: { ...state.analyzingIds, [id]: true },
      analyzeError: null,
      resumes: state.resumes.map((r) =>
        r.id === id ? { ...r, status: 'analyzing', failureCode: null } : r,
      ),
      activeResume:
        state.activeResume?.id === id
          ? { ...state.activeResume, status: 'analyzing', failureCode: null }
          : state.activeResume,
    }));

    try {
      const data = await analyzeResumeApi(id);
      const updatedResume = data.resume;
      const analysis = data.analysis;

      set((state) => {
        const nextAnalyzing = { ...state.analyzingIds };
        delete nextAnalyzing[id];

        const latestSummary = analysis
          ? {
              summary: analysis.summary,
              experienceLevel: analysis.experienceLevel,
              yearsOfExperience: analysis.yearsOfExperience,
              detectedSkillsCount: analysis.detectedSkills?.length ?? 0,
              analyzedAt: analysis.createdAt,
            }
          : null;

        return {
          analyzingIds: nextAnalyzing,
          analyzeError: null,
          resumes: state.resumes.map((r) =>
            r.id === id
              ? { ...updatedResume, latestAnalysis: latestSummary }
              : r,
          ),
          activeResume:
            state.activeResume?.id === id ? updatedResume : state.activeResume,
          activeAnalysis:
            state.activeResume?.id === id ? analysis : state.activeAnalysis,
          primarySummaryStatus: updatedResume?.isPrimary
            ? 'idle'
            : state.primarySummaryStatus,
        };
      });

      if (updatedResume?.isPrimary) {
        get().fetchPrimarySummary({ force: true }).catch(() => {});
      }

      return data;
    } catch (err) {
      set((state) => {
        const nextAnalyzing = { ...state.analyzingIds };
        delete nextAnalyzing[id];
        const nextStatus =
          err.code === 'ANALYSIS_IN_PROGRESS' ? 'analyzing' : 'failed';
        const nextFailureCode =
          err.code === 'ANALYSIS_IN_PROGRESS' ? null : err.code || 'ANALYSIS_FAILED';

        return {
          analyzingIds: nextAnalyzing,
          analyzeError: {
            code: err.code || 'AI_UNAVAILABLE',
            message: err.message || 'Resume analysis failed. Please try again.',
          },
          resumes: state.resumes.map((r) =>
            r.id === id
              ? { ...r, status: nextStatus, failureCode: nextFailureCode }
              : r,
          ),
          activeResume:
            state.activeResume?.id === id
              ? {
                  ...state.activeResume,
                  status: nextStatus,
                  failureCode: nextFailureCode,
                }
              : state.activeResume,
        };
      });
      throw err;
    }
  },

  setPrimary: async (id) => {
    set({ mutatingId: id });
    try {
      const data = await updateResumeApi(id, { isPrimary: true });
      const updated = data.resume;
      set((state) => ({
        mutatingId: null,
        resumes: state.resumes.map((r) =>
          r.id === id
            ? { ...r, ...updated, isPrimary: true }
            : { ...r, isPrimary: false },
        ),
        activeResume:
          state.activeResume?.id === id
            ? { ...state.activeResume, ...updated, isPrimary: true }
            : state.activeResume
              ? { ...state.activeResume, isPrimary: false }
              : null,
      }));
      get().fetchPrimarySummary({ force: true }).catch(() => {});
      return updated;
    } catch (err) {
      set({ mutatingId: null });
      throw err;
    }
  },

  rename: async (id, label) => {
    set({ mutatingId: id });
    try {
      const data = await updateResumeApi(id, { label });
      const updated = data.resume;
      set((state) => ({
        mutatingId: null,
        resumes: state.resumes.map((r) =>
          r.id === id ? { ...r, label: updated.label } : r,
        ),
        activeResume:
          state.activeResume?.id === id
            ? { ...state.activeResume, label: updated.label }
            : state.activeResume,
      }));
      return updated;
    } catch (err) {
      set({ mutatingId: null });
      throw err;
    }
  },

  remove: async (id) => {
    set({ mutatingId: id });
    try {
      const data = await deleteResumeApi(id);
      set((state) => {
        const remaining = state.resumes
          .filter((r) => r.id !== id)
          .map((r) =>
            data.promotedPrimaryId && r.id === data.promotedPrimaryId
              ? { ...r, isPrimary: true }
              : r,
          );
        return {
          mutatingId: null,
          resumes: remaining,
          activeResume:
            state.activeResume?.id === id ? null : state.activeResume,
          activeAnalysis:
            state.activeResume?.id === id ? null : state.activeAnalysis,
          primarySummaryStatus: 'idle',
        };
      });
      get().fetchPrimarySummary({ force: true }).catch(() => {});
      return data;
    } catch (err) {
      set({ mutatingId: null });
      throw err;
    }
  },

  getDownloadUrl: async (id) => {
    return getResumeDownloadUrlApi(id);
  },

  importSkills: async (id, payload) => {
    set({ importingSkills: true });
    try {
      const data = await importResumeSkillsApi(id, payload);
      if (data.profile || data.completeness) {
        useProfileStore.getState().syncProfileData({
          profile: data.profile,
          completeness: data.completeness,
        });
      }
      set((state) => ({
        importingSkills: false,
        activeAnalysis:
          state.activeAnalysis && state.activeAnalysis.resumeId === id
            ? {
                ...state.activeAnalysis,
                importedSkillKeys: data.importedSkillKeys || [],
              }
            : state.activeAnalysis,
      }));
      return data;
    } catch (err) {
      set({ importingSkills: false });
      throw err;
    }
  },

  resetResumeState: () => {
    inFlightSummaryPromise = null;
    set({
      resumes: [],
      activeResume: null,
      activeAnalysis: null,
      primarySummary: null,
      primarySummaryStatus: 'idle',
      listStatus: 'idle',
      listError: null,
      detailStatus: 'idle',
      detailError: null,
      uploading: false,
      uploadProgress: 0,
      uploadError: null,
      analyzingIds: {},
      analyzeError: null,
      mutatingId: null,
      importingSkills: false,
    });
  },
}));
