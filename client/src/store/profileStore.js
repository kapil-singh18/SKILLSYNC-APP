import { create } from 'zustand';
import {
  deleteAvatarApi,
  getProfileApi,
  getPublicProfileApi,
  switchRoleApi,
  updateOnboardingApi,
  updateProfileApi,
  uploadAvatarApi,
} from '../api/profile';
import { useAuthStore } from './authStore';

export const useProfileStore = create((set) => ({
  profile: null,
  completeness: null,
  status: 'idle',
  error: null,
  saving: false,
  switchingRole: false,
  uploadingAvatar: false,
  publicProfile: null,
  publicStatus: 'idle',
  publicError: null,

  fetchProfile: async () => {
    set({ status: 'loading', error: null });
    try {
      const data = await getProfileApi();
      if (data.user) {
        useAuthStore.getState().syncUserSummary(data.user);
      }
      set({
        profile: data.profile,
        completeness: data.completeness,
        status: 'ready',
        error: null,
      });
      return data;
    } catch (err) {
      set({
        status: 'error',
        error: err.message || 'Could not load your profile.',
      });
      throw err;
    }
  },

  saveProfile: async (payload) => {
    set({ saving: true });
    try {
      const data = await updateProfileApi(payload);
      if (data.user) {
        useAuthStore.getState().syncUserSummary(data.user);
      }
      set({
        profile: data.profile,
        completeness: data.completeness,
        status: 'ready',
      });
      return data;
    } finally {
      set({ saving: false });
    }
  },

  switchRole: async (payload) => {
    set({ switchingRole: true });
    try {
      const data = await switchRoleApi(payload);
      if (data.user) {
        useAuthStore.getState().syncUserSummary(data.user);
      }
      set({
        profile: data.profile,
        completeness: data.completeness,
        status: 'ready',
      });
      return data;
    } finally {
      set({ switchingRole: false });
    }
  },

  updateOnboarding: async (payload) => {
    const data = await updateOnboardingApi(payload);
    if (data.user) {
      useAuthStore.getState().syncUserSummary(data.user);
    }
    return data;
  },

  uploadAvatar: async (file) => {
    set({ uploadingAvatar: true });
    try {
      const data = await uploadAvatarApi(file);
      if (data.user) {
        useAuthStore.getState().syncUserSummary(data.user);
      }
      set({
        profile: data.profile,
        completeness: data.completeness,
        status: 'ready',
      });
      return data;
    } finally {
      set({ uploadingAvatar: false });
    }
  },

  removeAvatar: async () => {
    set({ uploadingAvatar: true });
    try {
      const data = await deleteAvatarApi();
      if (data.user) {
        useAuthStore.getState().syncUserSummary(data.user);
      }
      set({
        profile: data.profile,
        completeness: data.completeness,
        status: 'ready',
      });
      return data;
    } finally {
      set({ uploadingAvatar: false });
    }
  },

  fetchPublicProfile: async (userId) => {
    set({ publicStatus: 'loading', publicError: null, publicProfile: null });
    try {
      const data = await getPublicProfileApi(userId);
      set({
        publicProfile: data.user,
        publicStatus: 'ready',
        publicError: null,
      });
      return data.user;
    } catch (err) {
      set({
        publicProfile: null,
        publicStatus: 'error',
        publicError: err,
      });
      throw err;
    }
  },

  syncProfileData: ({ profile, completeness }) => {
    set((state) => ({
      profile: profile ?? state.profile,
      completeness: completeness ?? state.completeness,
      status: profile ? 'ready' : state.status,
    }));
  },

  resetProfileState: () => {
    set({
      profile: null,
      completeness: null,
      status: 'idle',
      error: null,
      publicProfile: null,
      publicStatus: 'idle',
      publicError: null,
    });
  },
}));
