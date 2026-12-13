import http from './http';

export async function listNotificationsApi({ cursor, limit = 20, unread = false } = {}) {
  const params = { limit };
  if (cursor) params.cursor = cursor;
  if (unread) params.unread = 'true';

  const res = await http.get('/notifications', { params });
  return {
    items: res.data?.data?.items || [],
    nextCursor: res.data?.data?.nextCursor || null,
    hasMore: Boolean(res.data?.data?.hasMore),
    unreadCount: res.data?.meta?.unreadCount ?? 0,
  };
}

export async function getUnreadCountApi() {
  const res = await http.get('/notifications/unread-count');
  return res.data?.data?.unreadCount ?? 0;
}

export async function markNotificationReadApi(id) {
  const res = await http.patch(`/notifications/${id}/read`);
  return res.data?.data;
}

export async function markAllNotificationsReadApi() {
  const res = await http.post('/notifications/read-all');
  return res.data?.data;
}

export async function deleteNotificationApi(id) {
  const res = await http.delete(`/notifications/${id}`);
  return res.data?.data;
}

export async function clearReadNotificationsApi() {
  const res = await http.delete('/notifications', {
    params: { read: 'true' },
  });
  return res.data?.data;
}

export async function getNotificationPreferencesApi() {
  const res = await http.get('/notifications/preferences');
  return res.data?.data?.preferences;
}

export async function updateNotificationPreferencesApi(payload) {
  const res = await http.put('/notifications/preferences', payload);
  return res.data?.data?.preferences;
}

export async function unsubscribeEmailApi(token) {
  const res = await http.post('/notifications/unsubscribe', { token });
  return res.data?.data;
}
