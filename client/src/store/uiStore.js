import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export function applyThemeToDom(theme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  root.classList.add(theme);
  root.style.colorScheme = theme;
}

export const useUiStore = create(
  persist(
    (set, get) => ({
      theme: 'dark',
      sidebarCollapsed: false,
      mobileSidebarOpen: false,
      openNavGroups: ['network', 'collaborate', 'learn', 'career'],
      tourOpen: false,
      gettingStartedOpen: false,

      setTheme: (theme) => {
        const next = theme === 'light' ? 'light' : 'dark';
        applyThemeToDom(next);
        set({ theme: next });
      },

      toggleTheme: () => {
        const next = get().theme === 'dark' ? 'light' : 'dark';
        applyThemeToDom(next);
        set({ theme: next });
      },

      setSidebarCollapsed: (collapsed) =>
        set({ sidebarCollapsed: Boolean(collapsed) }),

      toggleSidebarCollapsed: () =>
        set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

      setMobileSidebarOpen: (open) =>
        set({ mobileSidebarOpen: Boolean(open) }),

      setNavGroupOpen: (groupId, isOpen) =>
        set((state) => {
          const current = Array.isArray(state.openNavGroups)
            ? state.openNavGroups
            : [];
          const exists = current.includes(groupId);
          if (isOpen && !exists) {
            return { openNavGroups: [...current, groupId] };
          }
          if (!isOpen && exists) {
            return { openNavGroups: current.filter((id) => id !== groupId) };
          }
          return state;
        }),

      toggleNavGroup: (groupId) =>
        set((state) => {
          const current = Array.isArray(state.openNavGroups)
            ? state.openNavGroups
            : [];
          const next = current.includes(groupId)
            ? current.filter((id) => id !== groupId)
            : [...current, groupId];
          return { openNavGroups: next };
        }),

      setTourOpen: (open) => set({ tourOpen: Boolean(open) }),

      setGettingStartedOpen: (open) =>
        set({ gettingStartedOpen: Boolean(open) }),

      toggleGettingStartedOpen: () =>
        set((state) => ({ gettingStartedOpen: !state.gettingStartedOpen })),
    }),
    {
      name: 'skillsync-ui',
      partialize: (state) => ({
        theme: state.theme,
        sidebarCollapsed: state.sidebarCollapsed,
        openNavGroups: state.openNavGroups,
        gettingStartedOpen: state.gettingStartedOpen,
      }),
      onRehydrateStorage: () => (state) => {
        if (state?.theme) {
          applyThemeToDom(state.theme);
        }
      },
    },
  ),
);
