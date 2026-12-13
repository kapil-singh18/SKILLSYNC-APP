import { create } from 'zustand';
import {
  discoverMatchesApi,
  dismissMatchApi,
  resetDismissedMatchesApi,
} from '../api/matches';
import { useToastStore } from './toastStore';

function createEmptyBucket() {
  return {
    items: [],
    page: 1,
    total: 0,
    totalPages: 1,
    needsProfile: false,
    hiddenFromMatching: false,
    skill: '',
    status: 'idle',
    loadingMore: false,
    error: null,
  };
}

const initialState = {
  peer: createEmptyBucket(),
  mentor: createEmptyBucket(),
};

export const useMatchStore = create((set, get) => ({
  ...initialState,

  fetchDiscover: async ({
    type = 'peer',
    skill = '',
    page = 1,
    limit = 12,
    insights = true,
  } = {}) => {
    set((state) => ({
      [type]: {
        ...state[type],
        skill,
        status: 'loading',
        error: null,
      },
    }));

    try {
      const data = await discoverMatchesApi({
        type,
        skill,
        page,
        limit,
        insights,
      });

      set((state) => ({
        [type]: {
          ...state[type],
          items: data.items || [],
          page: data.pagination?.page || 1,
          total: data.pagination?.total || 0,
          totalPages: data.pagination?.totalPages || 1,
          needsProfile: Boolean(data.needsProfile),
          hiddenFromMatching: Boolean(data.hiddenFromMatching),
          skill,
          status: 'succeeded',
          loadingMore: false,
          error: null,
        },
      }));
      return data;
    } catch (err) {
      set((state) => ({
        [type]: {
          ...state[type],
          status: 'error',
          loadingMore: false,
          error: err.message || 'Could not load matches.',
        },
      }));
      throw err;
    }
  },

  loadMore: async (type = 'peer') => {
    const bucket = get()[type];
    if (!bucket || bucket.loadingMore || bucket.page >= bucket.totalPages) {
      return null;
    }

    const nextPage = bucket.page + 1;
    set((state) => ({
      [type]: {
        ...state[type],
        loadingMore: true,
      },
    }));

    try {
      const data = await discoverMatchesApi({
        type,
        skill: bucket.skill,
        page: nextPage,
        limit: 12,
        insights: true,
      });

      set((state) => {
        const existingIds = new Set(state[type].items.map((item) => item.id));
        const appended = (data.items || []).filter(
          (item) => !existingIds.has(item.id),
        );
        return {
          [type]: {
            ...state[type],
            items: [...state[type].items, ...appended],
            page: data.pagination?.page || nextPage,
            total: data.pagination?.total ?? state[type].total,
            totalPages: data.pagination?.totalPages ?? state[type].totalPages,
            hiddenFromMatching: Boolean(data.hiddenFromMatching),
            loadingMore: false,
          },
        };
      });
      return data;
    } catch (err) {
      set((state) => ({
        [type]: {
          ...state[type],
          loadingMore: false,
        },
      }));
      useToastStore.getState().addToast({
        variant: 'error',
        title: 'Could not load more matches',
        description: err.message || 'Please try again.',
      });
      return null;
    }
  },

  dismiss: async (userId, _type = 'peer') => {
    const prevPeer = get().peer;
    const prevMentor = get().mentor;

    set((state) => ({
      peer: {
        ...state.peer,
        items: state.peer.items.filter((item) => item.id !== userId),
        total: Math.max(
          0,
          state.peer.items.some((i) => i.id === userId)
            ? state.peer.total - 1
            : state.peer.total,
        ),
      },
      mentor: {
        ...state.mentor,
        items: state.mentor.items.filter((item) => item.id !== userId),
        total: Math.max(
          0,
          state.mentor.items.some((i) => i.id === userId)
            ? state.mentor.total - 1
            : state.mentor.total,
        ),
      },
    }));

    try {
      const res = await dismissMatchApi(userId);
      useToastStore.getState().addToast({
        variant: 'info',
        title: 'Match dismissed',
        description: 'You will not see this person in your discovery results.',
      });
      return res;
    } catch (err) {
      set({ peer: prevPeer, mentor: prevMentor });
      useToastStore.getState().addToast({
        variant: 'error',
        title: 'Could not dismiss match',
        description: err.message || 'Please try again.',
      });
      throw err;
    }
  },

  resetDismissed: async (type = 'peer') => {
    const data = await resetDismissedMatchesApi();
    await get().fetchDiscover({
      type,
      skill: get()[type]?.skill || '',
      page: 1,
    });
    useToastStore.getState().addToast({
      variant: 'success',
      title: 'Dismissed matches restored',
      description:
        data.cleared > 0
          ? `${data.cleared} dismissed profile${data.cleared === 1 ? '' : 's'} can appear again.`
          : 'No dismissed profiles were waiting to be restored.',
    });
    return data;
  },

  removeCandidate: (userId) => {
    set((state) => ({
      peer: {
        ...state.peer,
        items: state.peer.items.filter((item) => item.id !== userId),
        total: state.peer.items.some((i) => i.id === userId)
          ? Math.max(0, state.peer.total - 1)
          : state.peer.total,
      },
      mentor: {
        ...state.mentor,
        items: state.mentor.items.filter((item) => item.id !== userId),
        total: state.mentor.items.some((i) => i.id === userId)
          ? Math.max(0, state.mentor.total - 1)
          : state.mentor.total,
      },
    }));
  },

  resetMatchState: () =>
    set({
      peer: createEmptyBucket(),
      mentor: createEmptyBucket(),
    }),
}));
