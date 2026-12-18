import { DateTime, IANAZone } from 'luxon';
import {
  DEFAULT_BUFFER_MINUTES,
  DEFAULT_MAX_DAYS_AHEAD,
  DEFAULT_MAX_SESSIONS_PER_DAY,
  DEFAULT_MIN_NOTICE_HOURS,
  DEFAULT_SESSION_MINUTES,
} from '../config/sessions.js';

/**
 * Validates that a string is a valid IANA timezone identifier (not a fixed offset).
 */
export function isValidIanaZone(tz) {
  if (typeof tz !== 'string') return false;
  const trimmed = tz.trim();
  if (!trimmed || /^[+-]\d/.test(trimmed)) return false;
  return IANAZone.isValidZone(trimmed);
}

/**
 * Maps a Luxon DateTime weekday (1=Mon..7=Sun) to 0=Sun..6=Sat.
 */
export function getWeekdaySundayZero(dt) {
  return dt.weekday % 7;
}

/**
 * Converts a YYYY-MM-DD local date + wall-clock minute-of-day (0..1440) in `zone`
 * into a Luxon DateTime in that zone.
 */
export function wallTimeToDateTime(localDateStr, minuteOfDay, zone) {
  const baseDay = DateTime.fromISO(localDateStr, { zone }).startOf('day');
  if (minuteOfDay >= 1440) {
    return baseDay.plus({ days: 1 }).startOf('day');
  }
  const hour = Math.floor(minuteOfDay / 60);
  const minute = minuteOfDay % 60;
  return baseDay.set({ hour, minute, second: 0, millisecond: 0 });
}

/**
 * Formats a UTC instant in the viewer's IANA timezone with the timezone name included.
 */
export function formatInstantInTimezone(date, timezone) {
  const zone = isValidIanaZone(timezone) ? timezone.trim() : 'UTC';
  const dt = DateTime.fromJSDate(new Date(date), { zone });
  if (!dt.isValid) return '';
  const abbr = dt.offsetNameShort || zone;
  const formatted = dt.toFormat("ccc, LLL d, yyyy 'at' h:mm a");
  return abbr === zone ? `${formatted} (${zone})` : `${formatted} ${abbr} (${zone})`;
}

/**
 * Expands weekly availability rules in `mentorTimezone` into concrete UTC slots.
 *
 * Time model rules:
 * - Rules are defined as wall-clock minutes in `mentorTimezone`.
 * - For each local calendar day, rule bounds are anchored in `mentorTimezone` using the
 *   IANA database so DST spring-forward and fall-back shifts are handled automatically.
 * - Stepping within a window advances by exact elapsed UTC milliseconds
 *   (sessionMinutes + bufferMinutes) so slot durations are always exact and never
 *   duplicate or skip across a DST transition hour.
 */
export function expandAvailabilitySlots({
  rules = [],
  exceptions = [],
  bookedSessions = [],
  settings = {},
  mentorTimezone,
  from = null,
  days = null,
  now = new Date(),
}) {
  if (!isValidIanaZone(mentorTimezone)) {
    throw new Error('Invalid mentor IANA timezone.');
  }

  const sessionMinutes = settings.sessionMinutes ?? DEFAULT_SESSION_MINUTES;
  const bufferMinutes = settings.bufferMinutes ?? DEFAULT_BUFFER_MINUTES;
  const minNoticeHours = settings.minNoticeHours ?? DEFAULT_MIN_NOTICE_HOURS;
  const maxDaysAhead = settings.maxDaysAhead ?? DEFAULT_MAX_DAYS_AHEAD;
  const maxSessionsPerDay =
    settings.maxSessionsPerDay ?? DEFAULT_MAX_SESSIONS_PER_DAY;
  const acceptingBookings =
    typeof settings.acceptingBookings === 'boolean'
      ? settings.acceptingBookings
      : true;

  const mentorNow = DateTime.fromJSDate(new Date(now), {
    zone: mentorTimezone,
  });
  const mentorToday = mentorNow.startOf('day');
  const horizonLastDay = mentorToday.plus({ days: maxDaysAhead - 1 });

  let startDay = mentorToday;
  if (from && typeof from === 'string') {
    const parsedFrom = DateTime.fromISO(from.trim(), {
      zone: mentorTimezone,
    }).startOf('day');
    if (parsedFrom.isValid) {
      if (parsedFrom > mentorToday) {
        startDay = parsedFrom;
      }
    }
  }

  const requestedDays =
    Number.isInteger(Number(days)) && Number(days) > 0
      ? Math.min(Number(days), maxDaysAhead)
      : maxDaysAhead;

  if (!acceptingBookings || startDay > horizonLastDay) {
    return {
      mentorTimezone,
      acceptingBookings,
      days: [],
      settings: {
        sessionMinutes,
        bufferMinutes,
        minNoticeHours,
        maxDaysAhead,
        maxSessionsPerDay,
        acceptingBookings,
      },
    };
  }

  const blockedDates = new Set(
    exceptions
      .filter((ex) => ex && ex.type === 'blocked' && typeof ex.date === 'string')
      .map((ex) => ex.date),
  );

  // Pre-compute active booked intervals + counts per mentor-local date
  const bookedIntervals = [];
  const bookingsCountByLocalDate = new Map();
  const bufferMs = bufferMinutes * 60 * 1000;

  for (const s of bookedSessions) {
    if (!s || !s.startsAt || !s.endsAt) continue;
    const startMs = new Date(s.startsAt).getTime();
    const endMs = new Date(s.endsAt).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) continue;

    bookedIntervals.push({ startMs, endMs });
    const localDateKey = DateTime.fromMillis(startMs, {
      zone: mentorTimezone,
    }).toISODate();
    if (localDateKey) {
      bookingsCountByLocalDate.set(
        localDateKey,
        (bookingsCountByLocalDate.get(localDateKey) || 0) + 1,
      );
    }
  }

  const rulesByWeekday = new Map();
  for (const rule of rules) {
    if (!rule || rule.isActive === false) continue;
    const wd = rule.weekday;
    if (!rulesByWeekday.has(wd)) rulesByWeekday.set(wd, []);
    rulesByWeekday.get(wd).push(rule);
  }
  for (const list of rulesByWeekday.values()) {
    list.sort((a, b) => a.startMinute - b.startMinute);
  }

  const nowMs = new Date(now).getTime();
  const earliestAllowedMs = nowMs + minNoticeHours * 60 * 60 * 1000;
  const sessionMs = sessionMinutes * 60 * 1000;
  const stepMs = (sessionMinutes + bufferMinutes) * 60 * 1000;

  const groupedDays = [];

  for (let i = 0; i < requestedDays; i += 1) {
    const dayDt = startDay.plus({ days: i });
    if (dayDt > horizonLastDay) break;

    const dateStr = dayDt.toISODate();
    const weekday = getWeekdaySundayZero(dayDt);

    if (blockedDates.has(dateStr)) {
      groupedDays.push({ date: dateStr, weekday, blocked: true, slots: [] });
      continue;
    }

    const dayBookedCount = bookingsCountByLocalDate.get(dateStr) || 0;
    if (dayBookedCount >= maxSessionsPerDay) {
      groupedDays.push({
        date: dateStr,
        weekday,
        blocked: false,
        capReached: true,
        slots: [],
      });
      continue;
    }

    const dayRules = rulesByWeekday.get(weekday) || [];
    const daySlots = [];
    const seenStarts = new Set();

    for (const rule of dayRules) {
      const windowStartDt = wallTimeToDateTime(
        dateStr,
        rule.startMinute,
        mentorTimezone,
      );
      const windowEndDt = wallTimeToDateTime(
        dateStr,
        rule.endMinute,
        mentorTimezone,
      );

      let cursorMs = windowStartDt.toMillis();
      const windowEndMs = windowEndDt.toMillis();

      while (cursorMs + sessionMs <= windowEndMs) {
        const slotStartMs = cursorMs;
        const slotEndMs = cursorMs + sessionMs;
        cursorMs += stepMs;

        if (slotStartMs <= nowMs || slotStartMs < earliestAllowedMs) {
          continue;
        }

        const conflictsWithBooked = bookedIntervals.some(
          (b) => slotStartMs < b.endMs + bufferMs && slotEndMs + bufferMs > b.startMs,
        );
        if (conflictsWithBooked) {
          continue;
        }

        const startsIso = new Date(slotStartMs).toISOString();
        if (seenStarts.has(startsIso)) continue;
        seenStarts.add(startsIso);

        daySlots.push({
          startsAt: startsIso,
          endsAt: new Date(slotEndMs).toISOString(),
        });
      }
    }

    daySlots.sort((a, b) => (a.startsAt < b.startsAt ? -1 : a.startsAt > b.startsAt ? 1 : 0));

    groupedDays.push({
      date: dateStr,
      weekday,
      blocked: false,
      slots: daySlots,
    });
  }

  return {
    mentorTimezone,
    acceptingBookings,
    days: groupedDays,
    settings: {
      sessionMinutes,
      bufferMinutes,
      minNoticeHours,
      maxDaysAhead,
      maxSessionsPerDay,
      acceptingBookings,
    },
  };
}
