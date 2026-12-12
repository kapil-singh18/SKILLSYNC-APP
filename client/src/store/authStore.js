import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  forgotPasswordApi,
  getMeApi,
  loginApi,
  logoutAllApi,
  registerApi,
  resendVerificationApi,
  resetPasswordApi,
  verifyEmailApi,
} from '../api/auth';
import { registerAuthTokenGetter } from '../api/http';

export const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      status: 'idle',

      register: async (payload) => {
        return registerApi(payload);
      },

      login: async (payload) => {
        set({ status: 'loading' });
        try {
          const data = await loginApi(payload);
          set({
            token: data.token,
            user: data.user,
            status: 'authenticated',
          });
          return data;
        } catch (err) {
          set({
            token: null,
            user: null,
            status: 'unauthenticated',
          });
          throw err;
        }
      },

      logout: () => {
        set({
          token: null,
          user: null,
          status: 'unauthenticated',
        });
      },

      logoutAll: async () => {
        try {
          await logoutAllApi();
        } finally {
          get().logout();
        }
      },

      fetchMe: async () => {
        const token = get().token;
        if (!token) {
          set({ user: null, status: 'unauthenticated' });
          return null;
        }

        set({ status: 'loading' });
        try {
          const data = await getMeApi();
          set({
            user: data.user,
            status: 'authenticated',
          });
          return data.user;
        } catch {
          set({
            token: null,
            user: null,
            status: 'unauthenticated',
          });
          return null;
        }
      },

      forgotPassword: async (payload) => {
        return forgotPasswordApi(payload);
      },

      resetPassword: async (payload) => {
        return resetPasswordApi(payload);
      },

      verifyEmail: async (payload) => {
        return verifyEmailApi(payload);
      },

      resendVerification: async (payload) => {
        return resendVerificationApi(payload);
      },
    }),
    {
      name: 'skillsync-auth',
      partialize: (state) => ({
        token: state.token,
      }),
    },
  ),
);

registerAuthTokenGetter(() => useAuthStore.getState().token);
