import http from './http';

export const TRACKER_COLUMNS = [
  { id: 'saved', label: 'Saved' },
  { id: 'applied', label: 'Applied' },
  { id: 'interviewing', label: 'Interviewing' },
  { id: 'offer', label: 'Offer' },
  { id: 'rejected', label: 'Rejected' },
];

export const TRACKER_STATUS_META = {
  saved: { label: 'Saved', variant: 'neutral' },
  applied: { label: 'Applied', variant: 'accent' },
  interviewing: { label: 'Interviewing', variant: 'warning' },
  offer: { label: 'Offer', variant: 'success' },
  rejected: { label: 'Rejected', variant: 'danger' },
  withdrawn: { label: 'Withdrawn', variant: 'neutral' },
};

export const OPPORTUNITY_APPLICATION_STATUS_META = {
  submitted: { label: 'Submitted', variant: 'neutral' },
  under_review: { label: 'Under review', variant: 'accent' },
  shortlisted: { label: 'Shortlisted', variant: 'accent' },
  interview: { label: 'Interview', variant: 'warning' },
  offered: { label: 'Offered', variant: 'success' },
  rejected: { label: 'Not selected', variant: 'danger' },
  withdrawn: { label: 'Withdrawn', variant: 'neutral' },
};

export const OPPORTUNITY_APPLICATION_FINAL_STATUSES = [
  'offered',
  'rejected',
  'withdrawn',
];

export async function getApplicationSummaryApi() {
  const { data } = await http.get('/applications/summary');
  return data.data;
}

export async function listApplicationsApi(params = {}) {
  const { data } = await http.get('/applications', { params });
  return data.data;
}

export async function createTrackedApplicationApi(payload) {
  const { data } = await http.post('/applications', payload);
  return data.data;
}

export async function updateTrackedApplicationApi(id, payload) {
  const { data } = await http.patch(`/applications/${id}`, payload);
  return data.data;
}

export async function deleteTrackedApplicationApi(id) {
  const { data } = await http.delete(`/applications/${id}`);
  return data.data;
}

export async function withdrawApplicationApi(id) {
  const { data } = await http.post(`/applications/${id}/withdraw`);
  return data.data;
}

export async function updateApplicationStatusApi(id, payload) {
  const { data } = await http.patch(`/applications/${id}/status`, payload);
  return data.data;
}

export async function updatePosterNotesApi(id, posterNotes) {
  const { data } = await http.patch(`/applications/${id}/notes`, { posterNotes });
  return data.data;
}

export async function getApplicationResumeUrlApi(id) {
  const { data } = await http.get(`/applications/${id}/resume-url`);
  return data.data;
}
