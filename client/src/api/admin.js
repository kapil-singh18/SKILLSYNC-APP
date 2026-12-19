import http from './http';

export const AUDIT_ACTION_META = {
  user_suspended: { label: 'User suspended', variant: 'danger' },
  user_reactivated: { label: 'User reactivated', variant: 'success' },
  user_sessions_revoked: { label: 'Sessions revoked', variant: 'warning' },
  mentor_disabled: { label: 'Mentor intake disabled', variant: 'warning' },
  opportunity_removed: { label: 'Opportunity removed', variant: 'danger' },
  opportunity_reports_dismissed: { label: 'Reports dismissed', variant: 'neutral' },
};

export async function getAdminOverviewApi() {
  const { data } = await http.get('/admin/overview');
  return data.data;
}

export async function listAdminUsersApi(params = {}) {
  const { data } = await http.get('/admin/users', { params });
  return data.data;
}

export async function getAdminUserDetailApi(id) {
  const { data } = await http.get(`/admin/users/${id}`);
  return data.data;
}

export async function suspendUserApi(id, { reason }) {
  const { data } = await http.post(`/admin/users/${id}/suspend`, { reason });
  return data.data;
}

export async function reactivateUserApi(id, { reason }) {
  const { data } = await http.post(`/admin/users/${id}/reactivate`, { reason });
  return data.data;
}

export async function revokeUserSessionsApi(id, { reason }) {
  const { data } = await http.post(`/admin/users/${id}/revoke-sessions`, {
    reason,
  });
  return data.data;
}

export async function disableMentorStatusApi(id, { reason }) {
  const { data } = await http.post(`/admin/users/${id}/mentor-status`, {
    acceptingMentees: false,
    reason,
  });
  return data.data;
}

export async function listAdminReportsApi(params = {}) {
  const { data } = await http.get('/admin/reports', { params });
  return data.data;
}

export async function getAdminReportDetailApi(opportunityId) {
  const { data } = await http.get(`/admin/reports/${opportunityId}`);
  return data.data;
}

export async function moderateOpportunityApi(id, { action, reason }) {
  const { data } = await http.post(`/admin/opportunities/${id}/moderate`, {
    action,
    reason,
  });
  return data.data;
}

export async function listAdminOpportunitiesApi(params = {}) {
  const { data } = await http.get('/admin/opportunities', { params });
  return data.data;
}

export async function listAdminAuditApi(params = {}) {
  const { data } = await http.get('/admin/audit', { params });
  return data.data;
}
