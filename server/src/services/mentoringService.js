import { DateTime } from 'luxon';
import {
  AVAILABILITY_MAX_RULES,
  DEFAULT_BUFFER_MINUTES,
  DEFAULT_MAX_DAYS_AHEAD,
  DEFAULT_MAX_SESSIONS_PER_DAY,
  DEFAULT_MIN_NOTICE_HOURS,
  DEFAULT_SESSION_MINUTES,
} from '../config/sessions.js';
import AvailabilityException from '../models/AvailabilityException.js';
import AvailabilityRule from '../models/AvailabilityRule.js';
import MentorSettings from '../models/MentorSettings.js';
import AppError from '../utils/AppError.js';
import { isValidIanaZone } from '../utils/sessionTime.js';

export function formatMentorSettings(doc) {
  return {
    sessionMinutes: doc?.sessionMinutes ?? DEFAULT_SESSION_MINUTES,
    bufferMinutes: doc?.bufferMinutes ?? DEFAULT_BUFFER_MINUTES,
    minNoticeHours: doc?.minNoticeHours ?? DEFAULT_MIN_NOTICE_HOURS,
    maxDaysAhead: doc?.maxDaysAhead ?? DEFAULT_MAX_DAYS_AHEAD,
    maxSessionsPerDay: doc?.maxSessionsPerDay ?? DEFAULT_MAX_SESSIONS_PER_DAY,
    meetingLink: doc?.meetingLink || '',
    meetingInstructions: doc?.meetingInstructions || '',
    acceptingBookings:
      typeof doc?.acceptingBookings === 'boolean' ? doc.acceptingBookings : true,
  };
}

export function formatAvailabilityRule(doc) {
  return {
    id: doc._id.toString(),
    weekday: doc.weekday,
    startMinute: doc.startMinute,
    endMinute: doc.endMinute,
    isActive: doc.isActive !== false,
  };
}

export function formatAvailabilityException(doc) {
  return {
    id: doc._id.toString(),
    date: doc.date,
    type: doc.type,
    note: doc.note || '',
    createdAt: doc.createdAt,
  };
}

function assertMentorRole(user) {
  if (!user || user.role !== 'mentor') {
    throw new AppError(
      'Only mentors can manage mentoring availability and settings.',
      403,
      'FORBIDDEN',
    );
  }
}

function assertValidMentorTimezone(user) {
  const tz = user?.profile?.timezone || '';
  if (!isValidIanaZone(tz)) {
    throw new AppError(
      'Please set a valid IANA timezone in your profile before managing availability.',
      422,
      'TIMEZONE_REQUIRED',
    );
  }
  return tz.trim();
}

export async function getSettings(mentorUser) {
  assertMentorRole(mentorUser);
  const doc = await MentorSettings.findOne({ mentor: mentorUser._id }).lean();
  const timezone = mentorUser.profile?.timezone || '';

  return {
    settings: formatMentorSettings(doc),
    timezone,
    hasValidTimezone: isValidIanaZone(timezone),
  };
}

export async function updateSettings(mentorUser, payload) {
  assertMentorRole(mentorUser);

  const setFields = {};
  const fields = [
    'sessionMinutes',
    'bufferMinutes',
    'minNoticeHours',
    'maxDaysAhead',
    'maxSessionsPerDay',
    'meetingLink',
    'meetingInstructions',
    'acceptingBookings',
  ];

  for (const key of fields) {
    if (payload[key] !== undefined) {
      setFields[key] = payload[key];
    }
  }

  const updated = await MentorSettings.findOneAndUpdate(
    { mentor: mentorUser._id },
    {
      $set: setFields,
      $setOnInsert: { mentor: mentorUser._id },
    },
    {
      upsert: true,
      returnDocument: 'after',
      runValidators: true,
    },
  ).lean();

  const timezone = mentorUser.profile?.timezone || '';
  return {
    settings: formatMentorSettings(updated),
    timezone,
    hasValidTimezone: isValidIanaZone(timezone),
  };
}

export async function getAvailability(mentorUser) {
  assertMentorRole(mentorUser);

  const [rules, exceptions, settingsDoc] = await Promise.all([
    AvailabilityRule.find({ mentor: mentorUser._id })
      .sort({ weekday: 1, startMinute: 1 })
      .lean(),
    AvailabilityException.find({ mentor: mentorUser._id })
      .sort({ date: 1 })
      .lean(),
    MentorSettings.findOne({ mentor: mentorUser._id }).lean(),
  ]);

  const timezone = mentorUser.profile?.timezone || '';
  return {
    timezone,
    hasValidTimezone: isValidIanaZone(timezone),
    settings: formatMentorSettings(settingsDoc),
    rules: rules.map(formatAvailabilityRule),
    exceptions: exceptions.map(formatAvailabilityException),
  };
}

export async function replaceAvailability(mentorUser, { rules }) {
  assertMentorRole(mentorUser);
  const timezone = assertValidMentorTimezone(mentorUser);

  if (!Array.isArray(rules) || rules.length > AVAILABILITY_MAX_RULES) {
    throw new AppError(
      `You can configure at most ${AVAILABILITY_MAX_RULES} availability rules.`,
      422,
      'VALIDATION_ERROR',
    );
  }

  const normalized = rules.map((r) => ({
    mentor: mentorUser._id,
    weekday: r.weekday,
    startMinute: r.startMinute,
    endMinute: r.endMinute,
    isActive: r.isActive !== undefined ? Boolean(r.isActive) : true,
  }));

  // Check for overlaps on the same weekday before touching database
  const byWeekday = new Map();
  for (const item of normalized) {
    if (!byWeekday.has(item.weekday)) byWeekday.set(item.weekday, []);
    byWeekday.get(item.weekday).push(item);
  }

  for (const dayRules of byWeekday.values()) {
    dayRules.sort((a, b) => a.startMinute - b.startMinute);
    for (let i = 1; i < dayRules.length; i += 1) {
      if (dayRules[i].startMinute < dayRules[i - 1].endMinute) {
        throw new AppError(
          'Availability windows on the same day cannot overlap.',
          422,
          'OVERLAPPING_AVAILABILITY',
        );
      }
    }
  }

  // Validate every document before deleting existing rules
  for (const item of normalized) {
    const doc = new AvailabilityRule(item);
    const err = doc.validateSync();
    if (err) {
      throw new AppError(
        err.message || 'Invalid availability rule.',
        422,
        'VALIDATION_ERROR',
      );
    }
  }

  await AvailabilityRule.deleteMany({ mentor: mentorUser._id });
  let inserted = [];
  if (normalized.length > 0) {
    inserted = await AvailabilityRule.insertMany(normalized);
  }

  inserted.sort((a, b) =>
    a.weekday !== b.weekday
      ? a.weekday - b.weekday
      : a.startMinute - b.startMinute,
  );

  return {
    timezone,
    hasValidTimezone: true,
    rules: inserted.map(formatAvailabilityRule),
  };
}

export async function listExceptions(mentorUser) {
  assertMentorRole(mentorUser);
  const exceptions = await AvailabilityException.find({ mentor: mentorUser._id })
    .sort({ date: 1 })
    .lean();

  return {
    exceptions: exceptions.map(formatAvailabilityException),
  };
}

export async function createException(
  mentorUser,
  { date, note = '' },
  { now = new Date() } = {},
) {
  assertMentorRole(mentorUser);
  const timezone = assertValidMentorTimezone(mentorUser);

  const parsedDate = DateTime.fromISO(date, { zone: timezone });
  if (!parsedDate.isValid || parsedDate.toISODate() !== date) {
    throw new AppError(
      'Invalid calendar date for blocked day.',
      422,
      'VALIDATION_ERROR',
    );
  }

  const mentorTodayStr = DateTime.fromJSDate(new Date(now), {
    zone: timezone,
  }).toISODate();

  if (date < mentorTodayStr) {
    throw new AppError(
      'Blocked dates cannot be in the past.',
      422,
      'PAST_DATE',
    );
  }

  try {
    const created = await AvailabilityException.create({
      mentor: mentorUser._id,
      date,
      type: 'blocked',
      note,
    });
    return {
      exception: formatAvailabilityException(created),
    };
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(
        'This date is already blocked.',
        409,
        'EXCEPTION_EXISTS',
      );
    }
    throw err;
  }
}

export async function deleteException(mentorUser, exceptionId) {
  assertMentorRole(mentorUser);

  const deleted = await AvailabilityException.findOneAndDelete({
    _id: exceptionId,
    mentor: mentorUser._id,
  });

  if (!deleted) {
    throw new AppError(
      'Availability exception not found.',
      404,
      'EXCEPTION_NOT_FOUND',
    );
  }

  return {
    deleted: true,
    id: deleted._id.toString(),
  };
}
