import { create } from 'zustand';
import {
  deleteRoadmapApi,
  generateRoadmapApi,
  getRoadmapApi,
  getRoadmapSuggestionsApi,
  listRoadmapsApi,
  toggleRoadmapStepApi,
  updateRoadmapStatusApi,
} from '../api/roadmaps';

function roundTenth(num) {
  return Math.round(num * 10) / 10;
}

function applyOptimisticStepToggle(roadmap, stepId, completed) {
  if (!roadmap) return null;
  const nowIso = new Date().toISOString();

  let totalSteps = 0;
  let completedSteps = 0;
  let totalHours = 0;
  let completedHours = 0;
  let nextStep = null;

  const nextPhases = (roadmap.phases || []).map((phase) => ({
    ...phase,
    steps: (phase.steps || []).map((step) => {
      const updated =
        step.id === stepId
          ? {
              ...step,
              completed,
              completedAt: completed ? nowIso : null,
            }
          : step;

      totalSteps += 1;
      totalHours = roundTenth(totalHours + updated.estimatedHours);
      if (updated.completed) {
        completedSteps += 1;
        completedHours = roundTenth(completedHours + updated.estimatedHours);
      } else if (!nextStep) {
        nextStep = {
          id: updated.id,
          title: updated.title,
          type: updated.type,
          estimatedHours: updated.estimatedHours,
          plannedWeek: updated.plannedWeek,
        };
      }

      return updated;
    }),
  }));

  const percent =
    totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;

  let nextStatus = roadmap.status;
  let nextCompletedAt = roadmap.completedAt;
  if (totalSteps > 0 && completedSteps === totalSteps) {
    nextStatus = 'completed';
    nextCompletedAt = nextCompletedAt || nowIso;
  } else if (roadmap.status === 'completed' && completedSteps < totalSteps) {
    nextStatus = 'active';
    nextCompletedAt = null;
  }

  return {
    ...roadmap,
    status: nextStatus,
    completedAt: nextCompletedAt,
    nextStep,
    progress: {
      completedSteps,
      totalSteps,
      totalHours,
      completedHours,
      percent,
    },
    phases: nextPhases,
  };
}

export const useRoadmapStore = create((set, get) => ({
  roadmaps: [],
  activeCount: 0,
  activeLimit: 5,
  pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
  listStatus: 'idle',
  listError: null,

  activeRoadmap: null,
  detailStatus: 'idle',
  detailError: null,

  generationStatus: 'idle', // 'idle' | 'generating' | 'succeeded' | 'error'
  generationError: null,

  suggestions: { learningGoals: [], unverifiedSkills: [] },
  suggestionsStatus: 'idle',

  continueLearning: null,
  continueStatus: 'idle',

  mutatingStatus: false,
  togglingStepIds: {},

  fetchList: async ({ status = 'active', page = 1 } = {}) => {
    set({ listStatus: 'loading', listError: null });
    try {
      const data = await listRoadmapsApi({ status, page, limit: 10 });
      set({
        roadmaps: data.roadmaps || [],
        activeCount: data.activeCount ?? 0,
        activeLimit: data.activeLimit ?? 5,
        pagination: data.pagination || {
          page,
          limit: 10,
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
        listError: err.message || 'Could not load your roadmaps.',
      });
      throw err;
    }
  },

  fetchContinueLearning: async () => {
    set({ continueStatus: 'loading' });
    try {
      const data = await listRoadmapsApi({ status: 'active', page: 1, limit: 1 });
      const latest =
        Array.isArray(data.roadmaps) && data.roadmaps.length > 0
          ? data.roadmaps[0]
          : null;
      set({
        continueLearning: latest,
        continueStatus: 'ready',
      });
      return latest;
    } catch {
      set({ continueStatus: 'error' });
      return null;
    }
  },

  fetchOne: async (roadmapId) => {
    set({ detailStatus: 'loading', detailError: null });
    try {
      const data = await getRoadmapApi(roadmapId);
      set({
        activeRoadmap: data.roadmap,
        detailStatus: 'ready',
        detailError: null,
      });
      return data.roadmap;
    } catch (err) {
      set({
        activeRoadmap: null,
        detailStatus: 'error',
        detailError: err.message || 'Could not load this roadmap.',
      });
      throw err;
    }
  },

  fetchSuggestions: async () => {
    set({ suggestionsStatus: 'loading' });
    try {
      const data = await getRoadmapSuggestionsApi();
      set({
        suggestions: {
          learningGoals: data.learningGoals || [],
          unverifiedSkills: data.unverifiedSkills || [],
        },
        suggestionsStatus: 'ready',
      });
      return data;
    } catch {
      set({ suggestionsStatus: 'error' });
      return { learningGoals: [], unverifiedSkills: [] };
    }
  },

  generate: async (payload) => {
    set({ generationStatus: 'generating', generationError: null });
    try {
      const data = await generateRoadmapApi(payload);
      set((state) => ({
        generationStatus: 'succeeded',
        generationError: null,
        activeRoadmap: data.roadmap,
        activeCount: state.activeCount + 1,
        continueLearning: data.roadmap,
      }));
      return data.roadmap;
    } catch (err) {
      set({
        generationStatus: 'error',
        generationError: {
          message: err.message || 'Could not generate your roadmap right now.',
          code: err.code || 'API_ERROR',
        },
      });
      throw err;
    }
  },

  resetGeneration: () => {
    set({ generationStatus: 'idle', generationError: null });
  },

  toggleStep: async (roadmapId, stepId, completed) => {
    const previousRoadmap = get().activeRoadmap;
    if (!previousRoadmap || previousRoadmap.id !== roadmapId) {
      const res = await toggleRoadmapStepApi(roadmapId, stepId, completed);
      return res;
    }

    const optimistic = applyOptimisticStepToggle(
      previousRoadmap,
      stepId,
      completed,
    );

    set((state) => ({
      activeRoadmap: optimistic,
      togglingStepIds: { ...state.togglingStepIds, [stepId]: true },
    }));

    try {
      const res = await toggleRoadmapStepApi(roadmapId, stepId, completed);
      set((state) => {
        const { [stepId]: _removed, ...restToggling } = state.togglingStepIds;
        const current = state.activeRoadmap;
        if (!current || current.id !== roadmapId) {
          return { togglingStepIds: restToggling };
        }

        const reconciledPhases = (current.phases || []).map((phase) => ({
          ...phase,
          steps: (phase.steps || []).map((step) =>
            step.id === stepId
              ? {
                  ...step,
                  completed: res.step.completed,
                  completedAt: res.step.completedAt,
                }
              : step,
          ),
        }));

        return {
          togglingStepIds: restToggling,
          activeRoadmap: {
            ...current,
            status: res.status,
            completedAt: res.completedAt,
            updatedAt: res.updatedAt,
            progress: res.progress,
            phases: reconciledPhases,
          },
        };
      });
      return res;
    } catch (err) {
      set((state) => {
        const { [stepId]: _removed, ...restToggling } = state.togglingStepIds;
        return {
          activeRoadmap: previousRoadmap,
          togglingStepIds: restToggling,
        };
      });
      throw err;
    }
  },

  archive: async (roadmapId) => {
    set({ mutatingStatus: 'archiving' });
    try {
      const res = await updateRoadmapStatusApi(roadmapId, 'archived');
      set((state) => ({
        activeRoadmap:
          state.activeRoadmap?.id === roadmapId
            ? res.roadmap
            : state.activeRoadmap,
        roadmaps: state.roadmaps.filter((r) => r.id !== roadmapId),
        activeCount: Math.max(0, state.activeCount - 1),
        continueLearning:
          state.continueLearning?.id === roadmapId ? null : state.continueLearning,
      }));
      return res.roadmap;
    } finally {
      set({ mutatingStatus: false });
    }
  },

  restore: async (roadmapId) => {
    set({ mutatingStatus: 'restoring' });
    try {
      const res = await updateRoadmapStatusApi(roadmapId, 'active');
      set((state) => ({
        activeRoadmap:
          state.activeRoadmap?.id === roadmapId
            ? res.roadmap
            : state.activeRoadmap,
        roadmaps: state.roadmaps.filter((r) => r.id !== roadmapId),
        activeCount:
          res.roadmap.status === 'active'
            ? state.activeCount + 1
            : state.activeCount,
      }));
      return res.roadmap;
    } finally {
      set({ mutatingStatus: false });
    }
  },

  remove: async (roadmapId) => {
    set({ mutatingStatus: 'deleting' });
    try {
      const wasActive =
        get().activeRoadmap?.id === roadmapId &&
        get().activeRoadmap?.status === 'active';
      const res = await deleteRoadmapApi(roadmapId);
      set((state) => ({
        activeRoadmap:
          state.activeRoadmap?.id === roadmapId ? null : state.activeRoadmap,
        roadmaps: state.roadmaps.filter((r) => r.id !== roadmapId),
        activeCount: wasActive
          ? Math.max(0, state.activeCount - 1)
          : state.activeCount,
        continueLearning:
          state.continueLearning?.id === roadmapId ? null : state.continueLearning,
      }));
      return res;
    } finally {
      set({ mutatingStatus: false });
    }
  },

  resetRoadmapState: () => {
    set({
      roadmaps: [],
      activeCount: 0,
      activeLimit: 5,
      pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
      listStatus: 'idle',
      listError: null,
      activeRoadmap: null,
      detailStatus: 'idle',
      detailError: null,
      generationStatus: 'idle',
      generationError: null,
      suggestions: { learningGoals: [], unverifiedSkills: [] },
      suggestionsStatus: 'idle',
      continueLearning: null,
      continueStatus: 'idle',
      mutatingStatus: false,
      togglingStepIds: {},
    });
  },
}));
