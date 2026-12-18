import http from './http';

export const SESSION_STATUS_META = {
  requested: { label: 'Requested', variant: 'warning' },
  confirmed: { label: 'Confirmed', variant: 'success' },
  declined: { label: 'Declined', variant: 'danger' },
  cancelled: { label: 'Cancelled', variant: 'neutral' },
  completed: { label: 'Completed', variant: 'accent' },
  no_show: { label: 'No-show', variant: 'danger' },
};

export const SESSION_ERROR_MESSAGES = {
  SLOT_TAKEN: 'This time slot was just taken. Pick another open slot below.',
  SLOT_UNAVAILABLE: 'That slot is no longer available. Please choose another time.',
  MENTORSHIP_REQUIRED:
    'You need an accepted mentorship connection with this mentor before booking.',
  MENTOR_NOT_ACCEPTING: 'This mentor is not currently accepting session bookings.',
  MENTOR_TIMEZONE_MISSING:
    'This mentor has not configured a valid timezone yet.',
  SESSION_LIMIT_TOTAL: 'You already have 3 upcoming sessions scheduled.',
  SESSION_LIMIT_MENTOR:
    'You already have an upcoming session scheduled with this mentor.',
  DAILY_BOOKING_LIMIT:
    'You have reached today’s limit of 10 session requests. Try again tomorrow.',
  MEETING_LINK_REQUIRED:
    'Please provide a valid https:// meeting link before confirming.',
};

export async function getSessionSummaryApi() {
  const { data } = await http.get('/sessions/summary');
  return data.data;
}

export async function getBookableMentorsApi() {
  const { data } = await http.get('/sessions/mentors/bookable');
  return data.data;
}

export async function getMentorSlotsApi(mentorId, params = {}) {
  const { data } = await http.get(`/sessions/mentors/${mentorId}/slots`, {
    params,
  });
  return data.data;
}

export async function bookSessionApi(payload) {
  const { data } = await http.post('/sessions', payload);
  return data.data;
}

export async function listSessionsApi(params = {}) {
  const { data } = await http.get('/sessions', { params });
  return data.data;
}

export async function getSessionByIdApi(id) {
  const { data } = await http.get(`/sessions/${id}`);
  return data.data;
}

export async function confirmSessionApi(id, payload = {}) {
  const { data } = await http.post(`/sessions/${id}/confirm`, payload);
  return data.data;
}

export async function declineSessionApi(id, payload = {}) {
  const { data } = await http.post(`/sessions/${id}/decline`, payload);
  return data.data;
}

export async function cancelSessionApi(id, payload = {}) {
  const { data } = await http.post(`/sessions/${id}/cancel`, payload);
  return data.data;
}

export async function completeSessionApi(id, payload = {}) {
  const { data } = await http.post(`/sessions/${id}/complete`, payload);
  return data.data;
}

export async function markSessionNoShowApi(id, payload = {}) {
  const { data } = await http.post(`/sessions/${id}/no-show`, payload);
  return data.data;
}

export async function downloadSessionIcsApi(id) {
  const response = await http.get(`/sessions/${id}/ics`, {
    responseType: 'blob',
  });
  const blob = new Blob([response.data], {
    type: 'text/calendar;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `skillsync-session-${id}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
