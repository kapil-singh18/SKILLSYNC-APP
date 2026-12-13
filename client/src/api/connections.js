import http from './http';

export async function sendConnectionRequestApi({ userId, type, message = '' }) {
  const { data } = await http.post('/connections', {
    userId,
    type,
    message,
  });
  return data.data;
}

export async function listConnectionsApi({
  status = 'accepted',
  type,
  page = 1,
  limit = 20,
} = {}) {
  const params = { status, page, limit };
  if (type) params.type = type;
  const { data } = await http.get('/connections', { params });
  return data.data;
}

export async function listIncomingRequestsApi({ page = 1, limit = 20 } = {}) {
  const { data } = await http.get('/connections/requests/incoming', {
    params: { page, limit },
  });
  return data.data;
}

export async function listOutgoingRequestsApi({ page = 1, limit = 20 } = {}) {
  const { data } = await http.get('/connections/requests/outgoing', {
    params: { page, limit },
  });
  return data.data;
}

export async function getConnectionCountsApi() {
  const { data } = await http.get('/connections/counts');
  return data.data;
}

export async function getConnectionStatusApi(userId) {
  const { data } = await http.get(
    `/connections/status/${encodeURIComponent(userId)}`,
  );
  return data.data;
}

export async function acceptConnectionRequestApi(id) {
  const { data } = await http.put(
    `/connections/${encodeURIComponent(id)}/accept`,
  );
  return data.data;
}

export async function declineConnectionRequestApi(id) {
  const { data } = await http.put(
    `/connections/${encodeURIComponent(id)}/decline`,
  );
  return data.data;
}

export async function cancelConnectionRequestApi(id) {
  const { data } = await http.put(
    `/connections/${encodeURIComponent(id)}/cancel`,
  );
  return data.data;
}

export async function removeConnectionApi(id) {
  const { data } = await http.delete(`/connections/${encodeURIComponent(id)}`);
  return data.data;
}
