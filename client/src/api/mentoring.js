import http from './http';

export const SESSION_MINUTES_OPTIONS = [30, 45, 60];
export const BUFFER_MINUTES_OPTIONS = [0, 10, 15];
export const MIN_NOTICE_HOURS_OPTIONS = [2, 6, 12, 24];
export const MAX_DAYS_AHEAD_OPTIONS = [7, 14, 30, 60];
export const MAX_SESSIONS_PER_DAY_OPTIONS = [1, 2, 3, 4, 5, 6];

export async function getMentoringSettingsApi() {
  const { data } = await http.get('/mentoring/settings');
  return data.data;
}

export async function updateMentoringSettingsApi(payload) {
  const { data } = await http.put('/mentoring/settings', payload);
  return data.data;
}

export async function getMentoringAvailabilityApi() {
  const { data } = await http.get('/mentoring/availability');
  return data.data;
}

export async function replaceMentoringAvailabilityApi(rules) {
  const { data } = await http.put('/mentoring/availability', { rules });
  return data.data;
}

export async function listAvailabilityExceptionsApi() {
  const { data } = await http.get('/mentoring/availability/exceptions');
  return data.data;
}

export async function createAvailabilityExceptionApi(payload) {
  const { data } = await http.post('/mentoring/availability/exceptions', payload);
  return data.data;
}

export async function deleteAvailabilityExceptionApi(id) {
  const { data } = await http.delete(`/mentoring/availability/exceptions/${id}`);
  return data.data;
}
