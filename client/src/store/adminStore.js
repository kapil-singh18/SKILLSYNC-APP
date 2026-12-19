import { create } from 'zustand';
import {
  disableMentorStatusApi,
  getAdminOverviewApi,
  getAdminReportDetailApi,
  getAdminUserDetailApi,
  listAdminAuditApi,
  listAdminOpportunitiesApi,
  listAdminReportsApi,
  listAdminUsersApi,
  moderateOpportunityApi,
  reactivateUserApi,
  revokeUserSessionsApi,
  suspendUserApi,
} from '../api/admin';

const INITIAL_STATE = {
  overview: null,
  overviewStatus: 'idle',
  overviewError: null,

  users: [],
  usersPagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  usersFilters: { q: '', role: '', status: '', page: 1 },
  usersStatus: 'idle',
  usersError: null,

  selectedUserDetail: null,
  selectedUserStatus: 'idle',
  selectedUserError: null,

  reports: [],
  reportsPagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  reportsFilters: { status: 'open', page: 1 },
  reportsStatus: 'idle',
  reportsError: null,

  selectedReportDetail: null,
  selectedReportStatus: 'idle',
  selectedReportError: null,

  opportunities: [],
  opportunitiesPagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  opportunitiesFilters: { q: '', status: 'all', page: 1 },
  opportunitiesStatus: 'idle',
  opportunitiesError: null,

  auditItems: [],
  auditPagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  auditFilters: { action: '', targetId: '', actorId: '', page: 1 },
  auditStatus: 'idle',
  auditError: null,

  mutating: false,
};

export const useAdminStore = create((set, get) => ({
  ...INITIAL_STATE,

  fetchOverview: async () => {
    set({ overviewStatus: 'loading', overviewError: null });
    try {
      const data = await getAdminOverviewApi();
      set({
        overview: data.counts || null,
        overviewStatus: 'ready',
        overviewError: null,
      });
      return data.counts;
    } catch (err) {
      set({
        overviewStatus: 'error',
        overviewError: err?.message || 'Unable to load admin overview.',
      });
      return null;
    }
  },

  fetchUsers: async (overrides = {}) => {
    const nextFilters = { ...get().usersFilters, ...overrides };
    set({
      usersFilters: nextFilters,
      usersStatus: 'loading',
      usersError: null,
    });
    try {
      const params = { page: nextFilters.page, limit: 20 };
      if (nextFilters.q?.trim()) params.q = nextFilters.q.trim();
      if (nextFilters.role) params.role = nextFilters.role;
      if (nextFilters.status) params.status = nextFilters.status;

      const data = await listAdminUsersApi(params);
      set({
        users: data.items || [],
        usersPagination: data.pagination || {
          page: nextFilters.page,
          limit: 20,
          total: 0,
          totalPages: 1,
        },
        usersStatus: 'ready',
        usersError: null,
      });
      return data;
    } catch (err) {
      set({
        usersStatus: 'error',
        usersError: err?.message || 'Unable to load users.',
      });
      return null;
    }
  },

  fetchUserDetail: async (userId) => {
    set({
      selectedUserStatus: 'loading',
      selectedUserError: null,
      selectedUserDetail: null,
    });
    try {
      const data = await getAdminUserDetailApi(userId);
      set({
        selectedUserDetail: data,
        selectedUserStatus: 'ready',
        selectedUserError: null,
      });
      return data;
    } catch (err) {
      set({
        selectedUserStatus: 'error',
        selectedUserError: err?.message || 'Unable to load user details.',
      });
      return null;
    }
  },

  clearUserDetail: () => {
    set({
      selectedUserDetail: null,
      selectedUserStatus: 'idle',
      selectedUserError: null,
    });
  },

  fetchReports: async (overrides = {}) => {
    const nextFilters = { ...get().reportsFilters, ...overrides };
    set({
      reportsFilters: nextFilters,
      reportsStatus: 'loading',
      reportsError: null,
    });
    try {
      const data = await listAdminReportsApi({
        status: nextFilters.status || 'open',
        page: nextFilters.page,
        limit: 20,
      });
      set({
        reports: data.items || [],
        reportsPagination: data.pagination || {
          page: nextFilters.page,
          limit: 20,
          total: 0,
          totalPages: 1,
        },
        reportsStatus: 'ready',
        reportsError: null,
      });
      return data;
    } catch (err) {
      set({
        reportsStatus: 'error',
        reportsError: err?.message || 'Unable to load reported opportunities.',
      });
      return null;
    }
  },

  fetchReportDetail: async (opportunityId) => {
    set({
      selectedReportStatus: 'loading',
      selectedReportError: null,
      selectedReportDetail: null,
    });
    try {
      const data = await getAdminReportDetailApi(opportunityId);
      set({
        selectedReportDetail: data,
        selectedReportStatus: 'ready',
        selectedReportError: null,
      });
      return data;
    } catch (err) {
      set({
        selectedReportStatus: 'error',
        selectedReportError: err?.message || 'Unable to load report details.',
      });
      return null;
    }
  },

  clearReportDetail: () => {
    set({
      selectedReportDetail: null,
      selectedReportStatus: 'idle',
      selectedReportError: null,
    });
  },

  fetchOpportunities: async (overrides = {}) => {
    const nextFilters = { ...get().opportunitiesFilters, ...overrides };
    set({
      opportunitiesFilters: nextFilters,
      opportunitiesStatus: 'loading',
      opportunitiesError: null,
    });
    try {
      const params = {
        status: nextFilters.status || 'all',
        page: nextFilters.page,
        limit: 20,
      };
      if (nextFilters.q?.trim()) params.q = nextFilters.q.trim();

      const data = await listAdminOpportunitiesApi(params);
      set({
        opportunities: data.items || [],
        opportunitiesPagination: data.pagination || {
          page: nextFilters.page,
          limit: 20,
          total: 0,
          totalPages: 1,
        },
        opportunitiesStatus: 'ready',
        opportunitiesError: null,
      });
      return data;
    } catch (err) {
      set({
        opportunitiesStatus: 'error',
        opportunitiesError: err?.message || 'Unable to load opportunities.',
      });
      return null;
    }
  },

  fetchAuditLogs: async (overrides = {}) => {
    const nextFilters = { ...get().auditFilters, ...overrides };
    set({
      auditFilters: nextFilters,
      auditStatus: 'loading',
      auditError: null,
    });
    try {
      const params = { page: nextFilters.page, limit: 20 };
      if (nextFilters.action) params.action = nextFilters.action;
      if (nextFilters.targetId?.trim()) {
        params.targetId = nextFilters.targetId.trim();
      }
      if (nextFilters.actorId?.trim()) {
        params.actorId = nextFilters.actorId.trim();
      }

      const data = await listAdminAuditApi(params);
      set({
        auditItems: data.items || [],
        auditPagination: data.pagination || {
          page: nextFilters.page,
          limit: 20,
          total: 0,
          totalPages: 1,
        },
        auditStatus: 'ready',
        auditError: null,
      });
      return data;
    } catch (err) {
      set({
        auditStatus: 'error',
        auditError: err?.message || 'Unable to load audit log.',
      });
      return null;
    }
  },

  runUserAction: async (userId, actionType, reason) => {
    set({ mutating: true });
    try {
      let result;
      if (actionType === 'suspend') {
        result = await suspendUserApi(userId, { reason });
      } else if (actionType === 'reactivate') {
        result = await reactivateUserApi(userId, { reason });
      } else if (actionType === 'revoke-sessions') {
        result = await revokeUserSessionsApi(userId, { reason });
      } else if (actionType === 'disable-mentor') {
        result = await disableMentorStatusApi(userId, { reason });
      } else {
        throw new Error(`Unknown admin action: ${actionType}`);
      }

      await Promise.all([
        get().fetchOverview(),
        get().fetchUsers(),
        get().selectedUserDetail?.user?.id === userId
          ? get().fetchUserDetail(userId)
          : Promise.resolve(),
      ]);

      return result;
    } finally {
      set({ mutating: false });
    }
  },

  moderateOpportunity: async (opportunityId, { action, reason }) => {
    set({ mutating: true });
    try {
      const result = await moderateOpportunityApi(opportunityId, {
        action,
        reason,
      });
      await Promise.all([
        get().fetchOverview(),
        get().fetchReports(),
        get().fetchOpportunities(),
        get().selectedReportDetail?.opportunity?.id === opportunityId
          ? get().fetchReportDetail(opportunityId)
          : Promise.resolve(),
      ]);
      return result;
    } finally {
      set({ mutating: false });
    }
  },

  resetAdminState: () => {
    set({ ...INITIAL_STATE });
  },
}));
