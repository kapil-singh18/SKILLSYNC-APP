import { create } from 'zustand';
import {
  createAvailabilityExceptionApi,
  deleteAvailabilityExceptionApi,
  getMentoringAvailabilityApi,
  replaceMentoringAvailabilityApi,
  updateMentoringSettingsApi,
} from '../api/mentoring';

export const useMentoringStore = create((set) => ({
  timezone: '',
  hasValidTimezone: false,
  settings: null,
  rules: [],
  exceptions: [],
  status: 'idle',
  error: null,
  savingSettings: false,
  savingRules: false,
  savingException: false,

  fetchAvailability: async () => {
    set({ status: 'loading', error: null });
    try {
      const data = await getMentoringAvailabilityApi();
      set({
        timezone: data.timezone || '',
        hasValidTimezone: Boolean(data.hasValidTimezone),
        settings: data.settings || null,
        rules: Array.isArray(data.rules) ? data.rules : [],
        exceptions: Array.isArray(data.exceptions) ? data.exceptions : [],
        status: 'ready',
        error: null,
      });
      return data;
    } catch (err) {
      set({
        status: 'error',
        error: err?.message || 'Unable to load mentoring availability.',
      });
      return null;
    }
  },

  saveSettings: async (payload) => {
    set({ savingSettings: true });
    try {
      const data = await updateMentoringSettingsApi(payload);
      set({
        settings: data.settings,
        timezone: data.timezone || '',
        hasValidTimezone: Boolean(data.hasValidTimezone),
        savingSettings: false,
      });
      return data;
    } catch (err) {
      set({ savingSettings: false });
      throw err;
    }
  },

  saveRules: async (rules) => {
    set({ savingRules: true });
    try {
      const data = await replaceMentoringAvailabilityApi(rules);
      set({
        rules: Array.isArray(data.rules) ? data.rules : [],
        timezone: data.timezone || '',
        hasValidTimezone: Boolean(data.hasValidTimezone),
        savingRules: false,
      });
      return data;
    } catch (err) {
      set({ savingRules: false });
      throw err;
    }
  },

  addException: async (payload) => {
    set({ savingException: true });
    try {
      const data = await createAvailabilityExceptionApi(payload);
      if (data.exception) {
        set((state) => ({
          exceptions: [...state.exceptions, data.exception].sort((a, b) =>
            a.date.localeCompare(b.date),
          ),
          savingException: false,
        }));
      } else {
        set({ savingException: false });
      }
      return data.exception;
    } catch (err) {
      set({ savingException: false });
      throw err;
    }
  },

  removeException: async (id) => {
    await deleteAvailabilityExceptionApi(id);
    set((state) => ({
      exceptions: state.exceptions.filter((ex) => ex.id !== id),
    }));
  },

  resetMentoringState: () => {
    set({
      timezone: '',
      hasValidTimezone: false,
      settings: null,
      rules: [],
      exceptions: [],
      status: 'idle',
      error: null,
      savingSettings: false,
      savingRules: false,
      savingException: false,
    });
  },
}));
