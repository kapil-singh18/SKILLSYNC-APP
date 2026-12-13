import http from './http';

export async function listBlockedUsersApi() {
  const { data } = await http.get('/blocks');
  return data.data;
}

export async function blockUserApi(userId) {
  const { data } = await http.post(`/blocks/${encodeURIComponent(userId)}`);
  return data.data;
}

export async function unblockUserApi(userId) {
  const { data } = await http.delete(`/blocks/${encodeURIComponent(userId)}`);
  return data.data;
}
