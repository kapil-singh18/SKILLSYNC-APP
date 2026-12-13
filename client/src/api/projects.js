import http from './http';

export async function listMyProjectsApi({ status = 'active' } = {}) {
  const { data } = await http.get('/projects/mine', {
    params: { status },
  });
  return data.data;
}

export async function exploreProjectsApi({
  q = '',
  skill = '',
  page = 1,
  limit = 12,
} = {}) {
  const { data } = await http.get('/projects/explore', {
    params: { q, skill, page, limit },
  });
  return data.data;
}

export async function listInvitationsApi() {
  const { data } = await http.get('/projects/invitations');
  return data.data;
}

export async function listMyTasksApi() {
  const { data } = await http.get('/projects/my-tasks');
  return data.data;
}

export async function createProjectApi(payload) {
  const { data } = await http.post('/projects', payload);
  return data.data;
}

export async function getProjectDetailApi(projectId) {
  const { data } = await http.get(`/projects/${encodeURIComponent(projectId)}`);
  return data.data;
}

export async function updateProjectApi(projectId, payload) {
  const { data } = await http.patch(
    `/projects/${encodeURIComponent(projectId)}`,
    payload,
  );
  return data.data;
}

export async function updateProjectStatusApi(projectId, status) {
  const { data } = await http.post(
    `/projects/${encodeURIComponent(projectId)}/status`,
    { status },
  );
  return data.data;
}

export async function transferProjectOwnershipApi(projectId, userId) {
  const { data } = await http.post(
    `/projects/${encodeURIComponent(projectId)}/transfer`,
    { userId },
  );
  return data.data;
}

export async function leaveProjectApi(projectId) {
  const { data } = await http.post(
    `/projects/${encodeURIComponent(projectId)}/leave`,
  );
  return data.data;
}

export async function removeProjectMemberApi(projectId, userId) {
  const { data } = await http.delete(
    `/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`,
  );
  return data.data;
}

export async function deleteProjectApi(projectId, confirmTitle) {
  const { data } = await http.delete(
    `/projects/${encodeURIComponent(projectId)}`,
    { data: { confirmTitle } },
  );
  return data.data;
}

export async function createJoinRequestApi(projectId, message = '') {
  const { data } = await http.post(
    `/projects/${encodeURIComponent(projectId)}/requests`,
    { message },
  );
  return data.data;
}

export async function createProjectInviteApi(projectId, { userId, message = '' }) {
  const { data } = await http.post(
    `/projects/${encodeURIComponent(projectId)}/invites`,
    { userId, message },
  );
  return data.data;
}

export async function getProjectPendingApi(projectId) {
  const { data } = await http.get(
    `/projects/${encodeURIComponent(projectId)}/pending`,
  );
  return data.data;
}

export async function acceptProjectInviteApi(inviteId) {
  const { data } = await http.post(
    `/projects/invites/${encodeURIComponent(inviteId)}/accept`,
  );
  return data.data;
}

export async function declineProjectInviteApi(inviteId) {
  const { data } = await http.post(
    `/projects/invites/${encodeURIComponent(inviteId)}/decline`,
  );
  return data.data;
}

export async function cancelProjectInviteApi(inviteId) {
  const { data } = await http.post(
    `/projects/invites/${encodeURIComponent(inviteId)}/cancel`,
  );
  return data.data;
}

export async function createTaskApi(projectId, payload) {
  const { data } = await http.post(
    `/projects/${encodeURIComponent(projectId)}/tasks`,
    payload,
  );
  return data.data;
}

export async function updateTaskApi(projectId, taskId, payload) {
  const { data } = await http.patch(
    `/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`,
    payload,
  );
  return data.data;
}

export async function moveTaskApi(projectId, taskId, payload) {
  const { data } = await http.post(
    `/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/move`,
    payload,
  );
  return data.data;
}

export async function deleteTaskApi(projectId, taskId) {
  const { data } = await http.delete(
    `/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`,
  );
  return data.data;
}
