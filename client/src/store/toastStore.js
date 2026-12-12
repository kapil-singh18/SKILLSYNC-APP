import { create } from 'zustand';

let nextToastId = 1;

export const useToastStore = create((set, get) => ({
  toasts: [],

  addToast: ({ title, description, variant = 'info', duration = 4500 }) => {
    const id = `toast-${nextToastId++}`;
    set((state) => ({
      toasts: [...state.toasts, { id, title, description, variant }],
    }));

    if (duration > 0) {
      setTimeout(() => {
        get().dismissToast(id);
      }, duration);
    }

    return id;
  },

  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((item) => item.id !== id),
    })),

  clearToasts: () => set({ toasts: [] }),
}));
