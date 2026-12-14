import http from './http';

export const SUPPORTED_JOB_COUNTRIES = [
  { code: 'in', name: 'India', currency: '₹' },
  { code: 'us', name: 'United States', currency: '$' },
  { code: 'gb', name: 'United Kingdom', currency: '£' },
  { code: 'au', name: 'Australia', currency: 'A$' },
  { code: 'ca', name: 'Canada', currency: 'C$' },
  { code: 'de', name: 'Germany', currency: '€' },
  { code: 'fr', name: 'France', currency: '€' },
  { code: 'nl', name: 'Netherlands', currency: '€' },
  { code: 'sg', name: 'Singapore', currency: 'S$' },
  { code: 'nz', name: 'New Zealand', currency: 'NZ$' },
  { code: 'za', name: 'South Africa', currency: 'R' },
  { code: 'br', name: 'Brazil', currency: 'R$' },
  { code: 'pl', name: 'Poland', currency: 'zł' },
  { code: 'at', name: 'Austria', currency: '€' },
  { code: 'es', name: 'Spain', currency: '€' },
  { code: 'it', name: 'Italy', currency: '€' },
  { code: 'ch', name: 'Switzerland', currency: 'CHF' },
  { code: 'be', name: 'Belgium', currency: '€' },
  { code: 'mx', name: 'Mexico', currency: 'MX$' },
];

export const CONTRACT_OPTIONS = [
  { value: '', label: 'All contract types' },
  { value: 'full_time', label: 'Full-time' },
  { value: 'part_time', label: 'Part-time' },
  { value: 'permanent', label: 'Permanent' },
  { value: 'contract', label: 'Contract' },
];

export const SORT_OPTIONS = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'date', label: 'Newest' },
];

export function formatJobSalary(job) {
  if (!job) return '';
  const min = typeof job.salaryMin === 'number' ? job.salaryMin : null;
  const max = typeof job.salaryMax === 'number' ? job.salaryMax : null;
  if (min === null && max === null) return '';

  const currency = job.currency || '';
  const fmt = (n) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(n);

  let range;
  if (min !== null && max !== null && min !== max) {
    range = `${currency}${fmt(min)} – ${currency}${fmt(max)}`;
  } else {
    const val = min !== null ? min : max;
    range = `${currency}${fmt(val)}`;
  }

  return job.salaryIsPredicted ? `${range} (est.)` : range;
}

export function formatRelativePosted(isoDate) {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const diffDays = Math.floor((Date.now() - date.getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return '1d ago';
  if (diffDays < 30) return `${diffDays}d ago`;
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
    }).format(date);
  } catch {
    return '';
  }
}

export function isValidExternalHttpsUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function searchJobsApi(params = {}, signal) {
  const { data } = await http.get('/jobs/search', {
    params,
    signal,
  });
  return data.data;
}

export async function getSuggestedJobsApi(params = {}, signal) {
  const { data } = await http.get('/jobs/suggested', {
    params,
    signal,
  });
  return data.data;
}

export async function getJobDetailApi(id, signal) {
  const { data } = await http.get(`/jobs/${id}`, { signal });
  return data.data;
}

export async function explainJobFitApi(id) {
  const { data } = await http.post(`/jobs/${id}/explain`);
  return data.data;
}

export async function listSavedJobsApi(params = {}) {
  const { data } = await http.get('/jobs/saved', { params });
  return data.data;
}

export async function saveJobApi(jobId) {
  const { data } = await http.post('/jobs/saved', { jobId });
  return data.data;
}

export async function unsaveJobApi(savedId) {
  const { data } = await http.delete(`/jobs/saved/${savedId}`);
  return data.data;
}

export async function getJobPreferencesApi() {
  const { data } = await http.get('/jobs/preferences');
  return data.data;
}

export async function updateJobPreferencesApi(payload) {
  const { data } = await http.put('/jobs/preferences', payload);
  return data.data;
}
