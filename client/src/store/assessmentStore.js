import { create } from 'zustand';
import {
  getAssessmentSkillsApi,
  getAttemptApi,
  listAttemptsApi,
  reportQuestionApi,
  saveAnswersApi,
  startAssessmentApi,
  submitAttemptApi,
} from '../api/assessments';
import { useProfileStore } from './profileStore';

let autosaveTimer = null;

function clearAutosaveTimer() {
  if (autosaveTimer) {
    clearTimeout(autosaveTimer);
    autosaveTimer = null;
  }
}

function answersArrayToMap(answers = []) {
  const map = {};
  for (const item of answers) {
    if (
      typeof item?.questionIndex === 'number' &&
      typeof item?.selectedDisplayIndex === 'number'
    ) {
      map[item.questionIndex] = item.selectedDisplayIndex;
    }
  }
  return map;
}

function answersMapToArray(answersMap = {}) {
  return Object.entries(answersMap)
    .map(([questionIndex, selectedDisplayIndex]) => ({
      questionIndex: Number(questionIndex),
      selectedDisplayIndex: Number(selectedDisplayIndex),
    }))
    .filter(
      (item) =>
        Number.isInteger(item.questionIndex) &&
        Number.isInteger(item.selectedDisplayIndex),
    );
}

export const useAssessmentStore = create((set, get) => ({
  skills: [],
  activeAttemptSummary: null,
  dailyAttemptsUsed: 0,
  dailyLimit: 5,
  skillsStatus: 'idle',
  skillsError: null,

  starting: false,

  currentAttempt: null,
  clockOffsetMs: 0,
  answersMap: {},
  saveState: 'idle', // 'idle' | 'saving' | 'saved' | 'error'
  attemptStatus: 'idle', // 'idle' | 'loading' | 'ready' | 'error'
  attemptError: null,
  submitting: false,

  result: null,
  resultStatus: 'idle',
  resultError: null,

  history: [],
  historyPagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
  historyStatus: 'idle',
  historyError: null,

  fetchSkills: async () => {
    set({ skillsStatus: 'loading', skillsError: null });
    try {
      const data = await getAssessmentSkillsApi();
      set({
        skills: data.skills || [],
        activeAttemptSummary: data.activeAttempt || null,
        dailyAttemptsUsed: data.dailyAttemptsUsed ?? 0,
        dailyLimit: data.dailyLimit ?? 5,
        skillsStatus: 'ready',
        skillsError: null,
      });
      return data;
    } catch (err) {
      set({
        skillsStatus: 'error',
        skillsError: err.message || 'Could not load your assessment skills.',
      });
      throw err;
    }
  },

  start: async ({ skillKey, level }) => {
    set({ starting: true });
    try {
      const data = await startAssessmentApi({ skillKey, level });
      const serverOffset = data.serverNow
        ? new Date(data.serverNow).getTime() - Date.now()
        : 0;
      clearAutosaveTimer();
      set({
        currentAttempt: data,
        clockOffsetMs: serverOffset,
        answersMap: answersArrayToMap(data.answers),
        saveState: 'idle',
        attemptStatus: 'ready',
        attemptError: null,
        result: null,
        activeAttemptSummary: {
          attemptId: data.attemptId,
          skillKey: data.skillKey,
          skillName: data.skillName,
          level: data.level,
          expiresAt: data.expiresAt,
        },
      });
      return data;
    } finally {
      set({ starting: false });
    }
  },

  resume: async (attemptId) => {
    set({ attemptStatus: 'loading', attemptError: null });
    try {
      const data = await getAttemptApi(attemptId);
      if (data.status && data.status !== 'in_progress') {
        clearAutosaveTimer();
        set({
          currentAttempt: null,
          result: data,
          resultStatus: 'ready',
          resultError: null,
          attemptStatus: 'ready',
          attemptError: null,
          activeAttemptSummary: null,
        });
        return { finalized: true, data };
      }

      const serverOffset = data.serverNow
        ? new Date(data.serverNow).getTime() - Date.now()
        : 0;

      set({
        currentAttempt: data,
        clockOffsetMs: serverOffset,
        answersMap: answersArrayToMap(data.answers),
        saveState: 'idle',
        attemptStatus: 'ready',
        attemptError: null,
      });
      return { finalized: false, data };
    } catch (err) {
      set({
        attemptStatus: 'error',
        attemptError: err.message || 'Could not load this assessment attempt.',
      });
      throw err;
    }
  },

  setAnswer: (questionIndex, selectedDisplayIndex) => {
    const attempt = get().currentAttempt;
    if (!attempt || attempt.status !== 'in_progress') return;

    const nextAnswersMap = {
      ...get().answersMap,
      [questionIndex]: selectedDisplayIndex,
    };

    set({
      answersMap: nextAnswersMap,
      saveState: 'saving',
    });

    clearAutosaveTimer();
    const attemptId = attempt.attemptId;
    autosaveTimer = setTimeout(async () => {
      try {
        const current = get().currentAttempt;
        if (!current || current.attemptId !== attemptId || get().submitting) {
          return;
        }
        const payload = answersMapToArray(get().answersMap);
        const res = await saveAnswersApi(attemptId, payload);
        const serverOffset = res?.serverNow
          ? new Date(res.serverNow).getTime() - Date.now()
          : get().clockOffsetMs;
        if (get().currentAttempt?.attemptId === attemptId && !get().submitting) {
          set({ saveState: 'saved', clockOffsetMs: serverOffset });
        }
      } catch {
        if (get().currentAttempt?.attemptId === attemptId && !get().submitting) {
          set({ saveState: 'error' });
        }
      }
    }, 600);
  },

  flushPendingSave: () => {
    clearAutosaveTimer();
  },

  submit: async (attemptId) => {
    clearAutosaveTimer();
    set({ submitting: true });
    try {
      const payload = answersMapToArray(get().answersMap);
      const data = await submitAttemptApi(attemptId, payload);
      set({
        currentAttempt: null,
        result: data,
        resultStatus: 'ready',
        resultError: null,
        activeAttemptSummary: null,
        saveState: 'idle',
      });
      // Sync profile verification state & level upgrade silently
      useProfileStore.getState().fetchProfile().catch(() => {});
      return data;
    } finally {
      set({ submitting: false });
    }
  },

  fetchResult: async (attemptId) => {
    set({ resultStatus: 'loading', resultError: null });
    try {
      const data = await getAttemptApi(attemptId);
      if (data.status === 'in_progress') {
        set({
          currentAttempt: data,
          resultStatus: 'idle',
          resultError: null,
        });
        return { inProgress: true, data };
      }
      set({
        result: data,
        resultStatus: 'ready',
        resultError: null,
      });
      return { inProgress: false, data };
    } catch (err) {
      set({
        resultStatus: 'error',
        resultError: err.message || 'Could not load assessment results.',
      });
      throw err;
    }
  },

  fetchHistory: async (page = 1) => {
    set({ historyStatus: 'loading', historyError: null });
    try {
      const data = await listAttemptsApi({ page, limit: 10 });
      set({
        history: data.attempts || [],
        historyPagination: data.pagination || {
          page,
          limit: 10,
          total: 0,
          totalPages: 1,
        },
        historyStatus: 'ready',
        historyError: null,
      });
      return data;
    } catch (err) {
      set({
        historyStatus: 'error',
        historyError: err.message || 'Could not load assessment history.',
      });
      throw err;
    }
  },

  reportQuestion: async (questionId, reason) => {
    const res = await reportQuestionApi(questionId, reason);
    set((state) => {
      if (!state.result) return state;
      return {
        result: {
          ...state.result,
          review: (state.result.review || []).map((item) =>
            item.questionId === questionId ? { ...item, reported: true } : item,
          ),
        },
      };
    });
    return res;
  },

  resetAssessmentState: () => {
    clearAutosaveTimer();
    set({
      skills: [],
      activeAttemptSummary: null,
      dailyAttemptsUsed: 0,
      dailyLimit: 5,
      skillsStatus: 'idle',
      skillsError: null,
      starting: false,
      currentAttempt: null,
      clockOffsetMs: 0,
      answersMap: {},
      saveState: 'idle',
      attemptStatus: 'idle',
      attemptError: null,
      submitting: false,
      result: null,
      resultStatus: 'idle',
      resultError: null,
      history: [],
      historyPagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
      historyStatus: 'idle',
      historyError: null,
    });
  },
}));
