const MINUTE_OPTIONS_STEP = 15;

export function getBrowserTimezone() {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved && typeof resolved === 'string') {
      return resolved;
    }
  } catch {
    // Ignore Intl errors in restricted environments
  }
  return '';
}

export function resolveViewerTimezone(profileTimezone = '') {
  const browserTz = getBrowserTimezone();
  if (browserTz) return browserTz;
  if (profileTimezone && typeof profileTimezone === 'string') {
    return profileTimezone;
  }
  return 'UTC';
}

export function getTimezoneShortName(dateInput, timeZone) {
  const dt = new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return timeZone || 'UTC';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'short',
    }).formatToParts(dt);
    const tzPart = parts.find((p) => p.type === 'timeZoneName');
    return tzPart?.value || timeZone;
  } catch {
    return timeZone || 'UTC';
  }
}

export function getDateKeyInTimezone(dateInput, timeZone) {
  const dt = new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(dt);
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Fallback below
  }
  return dt.toISOString().slice(0, 10);
}

export function formatDateKeyLabel(dateKey, timeZone) {
  if (!dateKey) return '';
  const dt = new Date(`${dateKey}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return dateKey;
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(dt);
  } catch {
    return dateKey;
  }
}

export function formatClockTime(dateInput, timeZone, includeZone = true) {
  const dt = new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return '';
  try {
    const timeStr = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
    }).format(dt);
    if (!includeZone) return timeStr;
    const tzShort = getTimezoneShortName(dt, timeZone);
    return `${timeStr} ${tzShort}`;
  } catch {
    return dt.toISOString();
  }
}

export function formatSessionDateTimeRange(startsAt, endsAt, timeZone) {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';

  try {
    const dateLabel = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(start);
    const startTime = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
    }).format(start);
    const endTime = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
    }).format(end);
    const tzShort = getTimezoneShortName(start, timeZone);
    return `${dateLabel} · ${startTime} – ${endTime} ${tzShort}`;
  } catch {
    return `${start.toISOString()} – ${end.toISOString()} UTC`;
  }
}

export function formatRelativeCountdown(startsAt, nowMs = Date.now()) {
  const startMs = new Date(startsAt).getTime();
  if (!Number.isFinite(startMs)) return '';
  const diffMs = startMs - nowMs;

  if (diffMs <= 0 && diffMs >= -15 * 60 * 1000) {
    return 'Starting now';
  }
  if (diffMs < 0) {
    return 'In progress';
  }

  const mins = Math.round(diffMs / (60 * 1000));
  if (mins < 60) {
    return `in ${mins} ${mins === 1 ? 'minute' : 'minutes'}`;
  }
  const hours = Math.round(diffMs / (60 * 60 * 1000));
  if (hours < 48) {
    return `in ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  }
  const days = Math.round(diffMs / (24 * 60 * 60 * 1000));
  return `in ${days} ${days === 1 ? 'day' : 'days'}`;
}

export function isJoinWindowOpen(startsAt, endsAt, nowMs = Date.now()) {
  const startMs = new Date(startsAt).getTime();
  const endMs = new Date(endsAt).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
  return nowMs >= startMs - 15 * 60 * 1000 && nowMs <= endMs;
}

export const WEEKDAY_OPTIONS = [
  { value: 0, label: 'Sunday', short: 'Sun' },
  { value: 1, label: 'Monday', short: 'Mon' },
  { value: 2, label: 'Tuesday', short: 'Tue' },
  { value: 3, label: 'Wednesday', short: 'Wed' },
  { value: 4, label: 'Thursday', short: 'Thu' },
  { value: 5, label: 'Friday', short: 'Fri' },
  { value: 6, label: 'Saturday', short: 'Sat' },
];

export function minutesToLabel(minuteOfDay) {
  if (minuteOfDay === 1440) return '12:00 AM (next day)';
  const hour24 = Math.floor(minuteOfDay / 60);
  const min = minuteOfDay % 60;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(min).padStart(2, '0')} ${period}`;
}

export function getTimeSelectOptions({ includeMidnightEnd = false } = {}) {
  const max = includeMidnightEnd ? 1440 : 1440 - MINUTE_OPTIONS_STEP;
  const options = [];
  for (let m = includeMidnightEnd ? MINUTE_OPTIONS_STEP : 0; m <= max; m += MINUTE_OPTIONS_STEP) {
    options.push({
      value: m,
      label: minutesToLabel(m),
    });
  }
  return options;
}
