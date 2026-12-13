import http from './http';

export async function listConversationsApi() {
  const res = await http.get('/chat/conversations');
  return res.data.data;
}

export async function openConversationApi(userId) {
  const res = await http.post(`/chat/conversations/${userId}`);
  return res.data.data;
}

export async function getDmMessagesApi(userId, { before, limit = 30 } = {}) {
  const params = { limit };
  if (before) params.before = before;
  const res = await http.get(`/chat/conversations/${userId}/messages`, { params });
  return res.data.data;
}

export async function listMyRoomsApi() {
  const res = await http.get('/chat/rooms/mine');
  return res.data.data;
}

export async function browseRoomsApi({ q = '', tag = '', page = 1, limit = 12 } = {}) {
  const params = { page, limit };
  if (q.trim()) params.q = q.trim();
  if (tag.trim()) params.tag = tag.trim();
  const res = await http.get('/chat/rooms/browse', { params });
  return res.data.data;
}

export async function createRoomApi(payload) {
  const res = await http.post('/chat/rooms', payload);
  return res.data.data;
}

export async function getRoomDetailApi(roomId) {
  const res = await http.get(`/chat/rooms/${roomId}`);
  return res.data.data;
}

export async function joinPublicRoomApi(roomId) {
  const res = await http.post(`/chat/rooms/${roomId}/join`);
  return res.data.data;
}

export async function joinRoomByCodeApi(code) {
  const res = await http.post('/chat/rooms/join-by-code', { code });
  return res.data.data;
}

export async function leaveRoomApi(roomId) {
  const res = await http.post(`/chat/rooms/${roomId}/leave`);
  return res.data.data;
}

export async function transferRoomOwnershipApi(roomId, userId) {
  const res = await http.post(`/chat/rooms/${roomId}/transfer`, { userId });
  return res.data.data;
}

export async function updateRoomApi(roomId, payload) {
  const res = await http.patch(`/chat/rooms/${roomId}`, payload);
  return res.data.data;
}

export async function regenerateRoomCodeApi(roomId) {
  const res = await http.post(`/chat/rooms/${roomId}/invite-code/regenerate`);
  return res.data.data;
}

export async function removeRoomMemberApi(roomId, userId) {
  const res = await http.delete(`/chat/rooms/${roomId}/members/${userId}`);
  return res.data.data;
}

export async function archiveRoomApi(roomId) {
  const res = await http.delete(`/chat/rooms/${roomId}`);
  return res.data.data;
}

export async function getRoomMessagesApi(roomId, { before, limit = 30 } = {}) {
  const params = { limit };
  if (before) params.before = before;
  const res = await http.get(`/chat/rooms/${roomId}/messages`, { params });
  return res.data.data;
}

export async function deleteMessageApi(messageId) {
  const res = await http.delete(`/chat/messages/${messageId}`);
  return res.data.data;
}

export async function markReadApi(payload) {
  const res = await http.post('/chat/read', payload);
  return res.data.data;
}

export async function getUnreadSummaryApi() {
  const res = await http.get('/chat/unread-summary');
  return res.data.data;
}

export async function getPresenceApi(ids = []) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return { presence: {} };
  }
  const res = await http.get('/chat/presence', {
    params: { ids: ids.slice(0, 100).join(',') },
  });
  return res.data.data;
}
