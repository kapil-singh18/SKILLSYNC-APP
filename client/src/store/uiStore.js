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

      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: Boolean(collapsed) }),

      toggleSidebarCollapsed: () =>
        set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

      setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: Boolean(open) }),
    }),
    {
      name: 'skillsync-ui',
      partialize: (state) => ({
        theme: state.theme,
        sidebarCollapsed: state.sidebarCollapsed,
      }),
      onRehydrateStorage: () => (state) => {
        if (state?.theme) {
          applyThemeToDom(state.theme);
        }
      },
    },
  ),
);
