import http from './http';

export const OPPORTUNITY_TYPE_LABELS = {
  internship: 'Internship',
  part_time: 'Part-time',
  contract: 'Contract',
  full_time: 'Full-time',
  project: 'Project',
  referral: 'Referral',
};

export const OPPORTUNITY_WORK_MODE_LABELS = {
  remote: 'Remote',
  hybrid: 'Hybrid',
  onsite: 'On-site',
};

export const OPPORTUNITY_EXPERIENCE_LABELS = {
  student: 'Student',
  entry: 'Entry level',
  mid: 'Mid level',
  senior: 'Senior',
};

export const OPPORTUNITY_STATUS_META = {
  draft: { label: 'Draft', variant: 'neutral' },
  open: { label: 'Open', variant: 'success' },
  closed: { label: 'Closed', variant: 'warning' },
  filled: { label: 'Filled', variant: 'accent' },
  removed: { label: 'Removed', variant: 'danger' },
};

export const OPPORTUNITY_TYPE_OPTIONS = [
  { value: '', label: 'All types' },
  { value: 'internship', label: 'Internship' },
  { value: 'part_time', label: 'Part-time' },
  { value: 'contract', label: 'Contract' },
  { value: 'full_time', label: 'Full-time' },
  { value: 'project', label: 'Project' },
  { value: 'referral', label: 'Referral' },
];

export const OPPORTUNITY_WORK_MODE_OPTIONS = [
  { value: '', label: 'All work modes' },
  { value: 'remote', label: 'Remote' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'onsite', label: 'On-site' },
];

export const OPPORTUNITY_EXPERIENCE_OPTIONS = [
  { value: 'student', label: 'Student' },
  { value: 'entry', label: 'Entry level' },
  { value: 'mid', label: 'Mid level' },
  { value: 'senior', label: 'Senior' },
];

export const CURRENCY_OPTIONS = [
  { value: '', label: 'Select currency (optional)' },
  { value: 'INR', label: 'INR (₹)' },
  { value: 'USD', label: 'USD ($)' },
  { value: 'EUR', label: 'EUR (€)' },
  { value: 'GBP', label: 'GBP (£)' },
  { value: 'CAD', label: 'CAD (C$)' },
  { value: 'AUD', label: 'AUD (A$)' },
  { value: 'SGD', label: 'SGD (S$)' },
];

export function formatOpportunityStipend(opp) {
  if (!opp) return '';
  const min = typeof opp.stipendMin === 'number' ? opp.stipendMin : null;
  const max = typeof opp.stipendMax === 'number' ? opp.stipendMax : null;
  if (min === null && max === null) return '';

  const currency = opp.currency ? `${opp.currency} ` : '';
  const fmt = (n) =>
    new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(n);

  if (min === 0 && (max === null || max === 0)) {
    return 'Unpaid / Volunteer';
  }
  if (min !== null && max !== null && min !== max) {
    return `${currency}${fmt(min)} – ${currency}${fmt(max)}`;
  }
  const value = min !== null ? min : max;
  return `${currency}${fmt(value)}`;
}

export function getDeadlineInfo(iso) {
  if (!iso) return { label: '', closesSoon: false, expired: false };
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) {
    return { label: '', closesSoon: false, expired: false };
  }
  const diffMs = target.getTime() - Date.now();
  const diffDays = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  const formatted = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(target);

  if (diffMs <= 0) {
    return { label: `Closed ${formatted}`, closesSoon: false, expired: true };
  }
  if (diffDays <= 5) {
    return {
      label:
        diffDays <= 1
          ? `Closes in 1 day (${formatted})`
          : `Closes in ${diffDays} days (${formatted})`,
      closesSoon: true,
      expired: false,
    };
  }
  return {
    label: `Apply by ${formatted}`,
    closesSoon: false,
    expired: false,
  };
}

export async function browseOpportunitiesApi(params = {}, signal) {
  const { data } = await http.get('/opportunities', { params, signal });
  return data.data;
}

export async function getMyOpportunitiesApi() {
  const { data } = await http.get('/opportunities/mine');
  return data.data;
}

export async function getOpportunityDetailApi(id, signal) {
  const { data } = await http.get(`/opportunities/${id}`, { signal });
  return data.data;
}

export async function createOpportunityApi(payload) {
  const { data } = await http.post('/opportunities', payload);
  return data.data;
}

export async function updateOpportunityApi(id, payload) {
  const { data } = await http.patch(`/opportunities/${id}`, payload);
  return data.data;
}

export async function updateOpportunityStatusApi(id, status) {
  const { data } = await http.patch(`/opportunities/${id}/status`, { status });
  return data.data;
}

export async function reportOpportunityApi(id, payload) {
  const { data } = await http.post(`/opportunities/${id}/report`, payload);
  return data.data;
}

export async function applyToOpportunityApi(id, payload) {
  const { data } = await http.post(`/opportunities/${id}/apply`, payload);
  return data.data;
}

export async function listOpportunityApplicantsApi(id, params = {}) {
  const { data } = await http.get(`/opportunities/${id}/applicants`, { params });
  return data.data;
}
