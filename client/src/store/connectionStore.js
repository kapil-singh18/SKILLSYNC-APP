import { create } from 'zustand';
import {
  blockUserApi,
  listBlockedUsersApi,
  unblockUserApi,
} from '../api/blocks';
import {
  acceptConnectionRequestApi,
  cancelConnectionRequestApi,
  declineConnectionRequestApi,
  getConnectionCountsApi,
  getConnectionStatusApi,
  listConnectionsApi,
  listIncomingRequestsApi,
  listOutgoingRequestsApi,
  removeConnectionApi,
  sendConnectionRequestApi,
} from '../api/connections';
import { useMatchStore } from './matchStore';
import { useToastStore } from './toastStore';

let inFlightCountsPromise = null;

const initialState = {
  incoming: [],
  outgoing: [],
  accepted: [],
  blockedUsers: [],
  counts: {
    incomingPending: 0,
    outgoingPending: 0,
    accepted: 0,
  },
  countsLoaded: false,
  statusByUser: {},
  incomingStatus: 'idle',
  outgoingStatus: 'idle',
  acceptedStatus: 'idle',
  blocksStatus: 'idle',
  mutatingIds: {},
  error: null,
};

export const useConnectionStore = create((set, get) => ({
  ...initialState,

  fetchCounts: async ({ force = false } = {}) => {
    if (!force && get().countsLoaded) {
      return get().counts;
    }
    if (inFlightCountsPromise) {
      return inFlightCountsPromise;
    }

    inFlightCountsPromise = getConnectionCountsApi()
      .then((counts) => {
        set({ counts, countsLoaded: true });
        return counts;
      })
      .catch(() => get().counts)
      .finally(() => {
        inFlightCountsPromise = null;
      });

    return inFlightCountsPromise;
  },

  fetchAll: async () => {
    set({
      incomingStatus: 'loading',
      outgoingStatus: 'loading',
      acceptedStatus: 'loading',
      blocksStatus: 'loading',
      error: null,
    });

    try {
      const [incomingData, outgoingData, acceptedData, blocksData, counts] =
        await Promise.all([
          listIncomingRequestsApi({ page: 1, limit: 50 }),
          listOutgoingRequestsApi({ page: 1, limit: 50 }),
          listConnectionsApi({ status: 'accepted', page: 1, limit: 50 }),
          listBlockedUsersApi(),
          get().fetchCounts({ force: true }),
        ]);

      set({
        incoming: incomingData.requests || [],
        outgoing: outgoingData.requests || [],
        accepted: acceptedData.connections || [],
        blockedUsers: blocksData.blockedUsers || [],
        counts,
        countsLoaded: true,
        incomingStatus: 'succeeded',
        outgoingStatus: 'succeeded',
        acceptedStatus: 'succeeded',
        blocksStatus: 'succeeded',
        error: null,
      });
    } catch (err) {
      set({
        incomingStatus: 'error',
        outgoingStatus: 'error',
        acceptedStatus: 'error',
        blocksStatus: 'error',
        error: err.message || 'Could not load network data.',
      });
      throw err;
    }
  },

  fetchStatus: async (userId) => {
    const data = await getConnectionStatusApi(userId);
    set((state) => ({
      statusByUser: {
        ...state.statusByUser,
        [userId]: data,
      },
    }));
    return data;
  },

  send: async ({ userId, type, message = '' }) => {
    const res = await sendConnectionRequestApi({ userId, type, message });
    const created = res.connection;

    set((state) => ({
      outgoing: [created, ...state.outgoing.filter((r) => r.id !== created.id)],
      counts: {
        ...state.counts,
        outgoingPending: state.counts.outgoingPending + 1,
      },
      statusByUser: {
        ...state.statusByUser,
        [userId]: {
          status: 'pending_sent',
          connectionId: created.id,
          type: created.type,
        },
      },
    }));

    useMatchStore.getState().removeCandidate(userId);
    return created;
  },

  accept: async (connectionId) => {
    const state = get();
    const target = state.incoming.find((item) => item.id === connectionId);
    const prevIncoming = state.incoming;
    const prevCounts = state.counts;
    const prevStatusByUser = state.statusByUser;

    set((curr) => ({
      incoming: curr.incoming.filter((item) => item.id !== connectionId),
      counts: {
        ...curr.counts,
        incomingPending: Math.max(0, curr.counts.incomingPending - 1),
        accepted: curr.counts.accepted + 1,
      },
      mutatingIds: { ...curr.mutatingIds, [connectionId]: true },
      ...(target?.user?.id
        ? {
            statusByUser: {
              ...curr.statusByUser,
              [target.user.id]: {
                status: 'connected',
                connectionId,
                type: target.type,
              },
            },
          }
        : {}),
    }));

    try {
      const res = await acceptConnectionRequestApi(connectionId);
      const acceptedData = await listConnectionsApi({
        status: 'accepted',
        page: 1,
        limit: 50,
      }).catch(() => null);

      set((curr) => {
        const nextMutating = { ...curr.mutatingIds };
        delete nextMutating[connectionId];
        return {
          mutatingIds: nextMutating,
          ...(acceptedData ? { accepted: acceptedData.connections || [] } : {}),
        };
      });

      useToastStore.getState().addToast({
        variant: 'success',
        title: 'Request accepted',
        description: target?.user?.name
          ? `You are now connected with ${target.user.name}.`
          : 'Connection added.',
      });
      return res;
    } catch (err) {
      set((curr) => {
        const nextMutating = { ...curr.mutatingIds };
        delete nextMutating[connectionId];
        return {
          incoming: prevIncoming,
          counts: prevCounts,
          statusByUser: prevStatusByUser,
          mutatingIds: nextMutating,
        };
      });
      useToastStore.getState().addToast({
        variant: 'error',
        title: 'Could not accept request',
        description: err.message || 'Please try again.',
      });
      throw err;
    }
  },

  decline: async (connectionId) => {
    const state = get();
    const target = state.incoming.find((item) => item.id === connectionId);
    const prevIncoming = state.incoming;
    const prevCounts = state.counts;
    const prevStatusByUser = state.statusByUser;

    set((curr) => ({
      incoming: curr.incoming.filter((item) => item.id !== connectionId),
      counts: {
        ...curr.counts,
        incomingPending: Math.max(0, curr.counts.incomingPending - 1),
      },
      mutatingIds: { ...curr.mutatingIds, [connectionId]: true },
      ...(target?.user?.id
        ? {
            statusByUser: {
              ...curr.statusByUser,
              [target.user.id]: {
                status: 'none',
                connectionId: null,
                type: null,
              },
            },
          }
        : {}),
    }));

    try {
      const res = await declineConnectionRequestApi(connectionId);
      set((curr) => {
        const nextMutating = { ...curr.mutatingIds };
        delete nextMutating[connectionId];
        return { mutatingIds: nextMutating };
      });
      useToastStore.getState().addToast({
        variant: 'info',
        title: 'Request declined',
      });
      return res;
    } catch (err) {
      set((curr) => {
        const nextMutating = { ...curr.mutatingIds };
        delete nextMutating[connectionId];
        return {
          incoming: prevIncoming,
          counts: prevCounts,
          statusByUser: prevStatusByUser,
          mutatingIds: nextMutating,
        };
      });
      useToastStore.getState().addToast({
        variant: 'error',
        title: 'Could not decline request',
        description: err.message || 'Please try again.',
      });
      throw err;
    }
  },

  cancel: async (connectionId) => {
    const state = get();
    const target = state.outgoing.find((item) => item.id === connectionId);
    const targetUserId = target?.user?.id || target?.recipient?.id;
    const prevOutgoing = state.outgoing;
    const prevCounts = state.counts;
    const prevStatusByUser = state.statusByUser;

    set((curr) => ({
      outgoing: curr.outgoing.filter((item) => item.id !== connectionId),
      counts: {
        ...curr.counts,
        outgoingPending: Math.max(0, curr.counts.outgoingPending - 1),
      },
      mutatingIds: { ...curr.mutatingIds, [connectionId]: true },
      ...(targetUserId
        ? {
            statusByUser: {
              ...curr.statusByUser,
              [targetUserId]: {
                status: 'none',
                connectionId: null,
                type: null,
              },
            },
          }
        : {}),
    }));

    try {
      const res = await cancelConnectionRequestApi(connectionId);
      set((curr) => {
        const nextMutating = { ...curr.mutatingIds };
        delete nextMutating[connectionId];
        return { mutatingIds: nextMutating };
      });
      useToastStore.getState().addToast({
        variant: 'info',
        title: 'Request cancelled',
      });
      return res;
    } catch (err) {
      set((curr) => {
        const nextMutating = { ...curr.mutatingIds };
        delete nextMutating[connectionId];
        return {
          outgoing: prevOutgoing,
          counts: prevCounts,
          statusByUser: prevStatusByUser,
          mutatingIds: nextMutating,
        };
      });
      useToastStore.getState().addToast({
        variant: 'error',
        title: 'Could not cancel request',
        description: err.message || 'Please try again.',
      });
      throw err;
    }
  },

  remove: async (connectionId) => {
    const state = get();
    const target = state.accepted.find((item) => item.id === connectionId);
    const prevAccepted = state.accepted;
    const prevCounts = state.counts;
    const prevStatusByUser = state.statusByUser;

    set((curr) => ({
      accepted: curr.accepted.filter((item) => item.id !== connectionId),
      counts: {
        ...curr.counts,
        accepted: Math.max(0, curr.counts.accepted - 1),
      },
      mutatingIds: { ...curr.mutatingIds, [connectionId]: true },
      ...(target?.user?.id
        ? {
            statusByUser: {
              ...curr.statusByUser,
              [target.user.id]: {
                status: 'none',
                connectionId: null,
                type: null,
              },
            },
          }
        : {}),
    }));

    try {
      const res = await removeConnectionApi(connectionId);
      set((curr) => {
        const nextMutating = { ...curr.mutatingIds };
        delete nextMutating[connectionId];
        return { mutatingIds: nextMutating };
      });
      useToastStore.getState().addToast({
        variant: 'info',
        title: 'Connection removed',
      });
      return res;
    } catch (err) {
      set((curr) => {
        const nextMutating = { ...curr.mutatingIds };
        delete nextMutating[connectionId];
        return {
          accepted: prevAccepted,
          counts: prevCounts,
          statusByUser: prevStatusByUser,
          mutatingIds: nextMutating,
        };
      });
      useToastStore.getState().addToast({
        variant: 'error',
        title: 'Could not remove connection',
        description: err.message || 'Please try again.',
      });
      throw err;
    }
  },

  block: async (userId) => {
    const prev = {
      incoming: get().incoming,
      outgoing: get().outgoing,
      accepted: get().accepted,
      counts: get().counts,
      statusByUser: get().statusByUser,
    };

    set((curr) => {
      const nextIncoming = curr.incoming.filter((r) => r.user?.id !== userId);
      const nextOutgoing = curr.outgoing.filter(
        (r) => (r.user?.id || r.recipient?.id) !== userId,
      );
      const nextAccepted = curr.accepted.filter((c) => c.user?.id !== userId);
      return {
        incoming: nextIncoming,
        outgoing: nextOutgoing,
        accepted: nextAccepted,
        counts: {
          incomingPending: nextIncoming.length,
          outgoingPending: nextOutgoing.length,
          accepted: nextAccepted.length,
        },
        statusByUser: {
          ...curr.statusByUser,
          [userId]: {
            status: 'blocked_by_me',
            connectionId: null,
            type: null,
          },
        },
      };
    });

    try {
      const res = await blockUserApi(userId);
      useMatchStore.getState().removeCandidate(userId);
      const [blocksData, counts] = await Promise.all([
        listBlockedUsersApi().catch(() => null),
        get().fetchCounts({ force: true }).catch(() => null),
      ]);
      set(() => ({
        ...(blocksData ? { blockedUsers: blocksData.blockedUsers || [] } : {}),
        ...(counts ? { counts } : {}),
      }));
      useToastStore.getState().addToast({
        variant: 'info',
        title: 'User blocked',
        description: 'They will no longer appear in your matches or be able to send you requests.',
      });
      return res;
    } catch (err) {
      set(prev);
      useToastStore.getState().addToast({
        variant: 'error',
        title: 'Could not block user',
        description: err.message || 'Please try again.',
      });
      throw err;
    }
  },

  unblock: async (userId) => {
    const prevBlocked = get().blockedUsers;
    const prevStatus = get().statusByUser;

    set((curr) => ({
      blockedUsers: curr.blockedUsers.filter((b) => b.id !== userId),
      statusByUser: {
        ...curr.statusByUser,
        [userId]: {
          status: 'none',
          connectionId: null,
          type: null,
        },
      },
    }));

    try {
      const res = await unblockUserApi(userId);
      useToastStore.getState().addToast({
        variant: 'success',
        title: 'User unblocked',
      });
      return res;
    } catch (err) {
      set({ blockedUsers: prevBlocked, statusByUser: prevStatus });
      useToastStore.getState().addToast({
        variant: 'error',
        title: 'Could not unblock user',
        description: err.message || 'Please try again.',
      });
      throw err;
    }
  },

  resetConnectionState: () => {
    inFlightCountsPromise = null;
    set({ ...initialState });
  },
}));
