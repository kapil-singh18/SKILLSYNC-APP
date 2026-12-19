import {
  LEARNER_MAX_DAILY_REQUESTS,
  LEARNER_MAX_UPCOMING_PER_MENTOR,
  LEARNER_MAX_UPCOMING_TOTAL,
  SESSION_ACTIVE_STATUSES,
  SESSION_COMPLETION_WINDOW_DAYS,
  SESSION_LATE_CANCEL_HOURS,
  SESSION_LIST_DEFAULT_LIMIT,
  SESSION_LIST_MAX_LIMIT,
} from '../config/sessions.js';
import AvailabilityException from '../models/AvailabilityException.js';
import AvailabilityRule from '../models/AvailabilityRule.js';
import Block from '../models/Block.js';
import Connection from '../models/Connection.js';
import MentorSettings from '../models/MentorSettings.js';
import Session from '../models/Session.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { buildSessionIcs } from '../utils/ics.js';
import {
  expandAvailabilitySlots,
  formatInstantInTimezone,
  isValidIanaZone,
} from '../utils/sessionTime.js';
import { formatMentorSettings } from './mentoringService.js';
import { notify } from './notifications/notify.js';

const PUBLIC_USER_PROJECTION =
  '_id name role profile.headline profile.avatar.url profile.timezone profile.mentor.acceptingMentees';

function formatParticipantSummary(userDoc) {
  if (!userDoc) return null;
  const profile = userDoc.profile || {};
  return {
    id: userDoc._id.toString(),
    name: userDoc.name,
    role: userDoc.role,
    headline: profile.headline || '',
    timezone: profile.timezone || '',
    avatar: {
      url: profile.avatar?.url || '',
    },
  };
}

function sanitizePublicSettings(settingsDoc) {
  const formatted = formatMentorSettings(settingsDoc);
  return {
    sessionMinutes: formatted.sessionMinutes,
    bufferMinutes: formatted.bufferMinutes,
    minNoticeHours: formatted.minNoticeHours,
    maxDaysAhead: formatted.maxDaysAhead,
    maxSessionsPerDay: formatted.maxSessionsPerDay,
    acceptingBookings: formatted.acceptingBookings,
  };
}

export function isMentorBookingsOpen(mentorDoc, settingsDoc) {
  return Boolean(
    mentorDoc &&
      mentorDoc.role === 'mentor' &&
      mentorDoc.isActive &&
      mentorDoc.emailVerified &&
      mentorDoc.profile?.mentor?.acceptingMentees === true &&
      isValidIanaZone(mentorDoc.profile?.timezone) &&
      (settingsDoc ? settingsDoc.acceptingBookings !== false : true),
  );
}

export function formatSessionForViewer(
  sessionDoc,
  viewerId,
  settingsByMentorId = new Map(),
) {
  const mentorIdStr =
    sessionDoc.mentor?._id?.toString() || sessionDoc.mentor?.toString() || '';
  const learnerIdStr =
    sessionDoc.learner?._id?.toString() || sessionDoc.learner?.toString() || '';
  const viewerIdStr = viewerId.toString();

  const isConfirmed = sessionDoc.status === 'confirmed';
  const isCompleted = sessionDoc.status === 'completed';
  const mentorSettings = settingsByMentorId.get(mentorIdStr) || null;

  return {
    id: sessionDoc._id.toString(),
    mentor:
      sessionDoc.mentor && sessionDoc.mentor.name
        ? formatParticipantSummary(sessionDoc.mentor)
        : { id: mentorIdStr },
    learner:
      sessionDoc.learner && sessionDoc.learner.name
        ? formatParticipantSummary(sessionDoc.learner)
        : { id: learnerIdStr },
    viewerRole: mentorIdStr === viewerIdStr ? 'mentor' : 'learner',
    startsAt: new Date(sessionDoc.startsAt).toISOString(),
    endsAt: new Date(sessionDoc.endsAt).toISOString(),
    mentorTimezone: sessionDoc.mentorTimezone,
    learnerTimezone: sessionDoc.learnerTimezone || 'UTC',
    topic: sessionDoc.topic,
    agenda: sessionDoc.agenda || '',
    status: sessionDoc.status,
    // Strictly hide meetingLink and instructions until confirmed
    meetingLink: isConfirmed ? sessionDoc.meetingLink || '' : '',
    meetingInstructions: isConfirmed
      ? mentorSettings?.meetingInstructions || ''
      : '',
    cancelReason: sessionDoc.cancelReason || '',
    cancelledBy: sessionDoc.cancelledBy
      ? sessionDoc.cancelledBy.toString()
      : null,
    mentorNote: isCompleted ? sessionDoc.mentorNote || '' : '',
    confirmedAt: sessionDoc.confirmedAt
      ? new Date(sessionDoc.confirmedAt).toISOString()
      : null,
    completedAt: sessionDoc.completedAt
      ? new Date(sessionDoc.completedAt).toISOString()
      : null,
    statusHistory: Array.isArray(sessionDoc.statusHistory)
      ? sessionDoc.statusHistory.map((entry) => ({
          status: entry.status,
          at: new Date(entry.at).toISOString(),
          by: entry.by ? entry.by.toString() : null,
          note: entry.note || '',
          lateCancellation: Boolean(entry.lateCancellation),
        }))
      : [],
    createdAt: sessionDoc.createdAt
      ? new Date(sessionDoc.createdAt).toISOString()
      : null,
    updatedAt: sessionDoc.updatedAt
      ? new Date(sessionDoc.updatedAt).toISOString()
      : null,
  };
}

export async function verifyMentorshipEligibility(learnerUser, mentorId) {
  const learnerId = learnerUser._id;
  if (learnerId.toString() === mentorId.toString()) {
    throw new AppError(
      'You cannot book a session with yourself.',
      422,
      'CANNOT_BOOK_SELF',
    );
  }

  if (learnerUser.role !== 'learner') {
    throw new AppError(
      'Only learners can book mentoring sessions.',
      403,
      'FORBIDDEN',
    );
  }

  const mentor = await User.findById(mentorId)
    .select(
      '_id name role isActive emailVerified profile.timezone profile.headline profile.avatar.url profile.mentor.acceptingMentees',
    )
    .lean();

  if (!mentor || !mentor.isActive || !mentor.emailVerified) {
    throw new AppError('Mentor not found.', 404, 'MENTOR_NOT_FOUND');
  }

  if (mentor.role !== 'mentor') {
    throw new AppError(
      'Sessions can only be booked with verified mentors.',
      422,
      'NOT_A_MENTOR',
    );
  }

  const [blocked, connection, settingsDoc] = await Promise.all([
    Block.exists({
      $or: [
        { blocker: learnerId, blocked: mentor._id },
        { blocker: mentor._id, blocked: learnerId },
      ],
    }),
    Connection.findOne({
      $or: [
        { requester: learnerId, recipient: mentor._id },
        { requester: mentor._id, recipient: learnerId },
      ],
      type: 'mentorship',
      status: 'accepted',
    })
      .select('_id type status')
      .lean(),
    MentorSettings.findOne({ mentor: mentor._id }).lean(),
  ]);

  if (blocked) {
    throw new AppError(
      'Unable to book sessions with this user.',
      403,
      'USER_BLOCKED',
    );
  }

  if (!connection) {
    throw new AppError(
      'An accepted mentorship connection is required to book a session.',
      403,
      'MENTORSHIP_REQUIRED',
    );
  }

  if (
    mentor.profile?.mentor?.acceptingMentees !== true ||
    (settingsDoc && settingsDoc.acceptingBookings === false)
  ) {
    throw new AppError(
      'This mentor is not currently accepting session bookings.',
      422,
      'MENTOR_NOT_ACCEPTING',
    );
  }

  if (!isValidIanaZone(mentor.profile?.timezone)) {
    throw new AppError(
      'This mentor has not configured a valid timezone yet.',
      422,
      'MENTOR_TIMEZONE_MISSING',
    );
  }

  return {
    mentor,
    connection,
    settings: formatMentorSettings(settingsDoc),
  };
}

export async function getBookableMentorIdsForLearner(learnerUser) {
  if (!learnerUser || learnerUser.role !== 'learner') {
    return { mentorIds: [] };
  }

  const learnerId = learnerUser._id;
  const acceptedConnections = await Connection.find({
    $or: [{ requester: learnerId }, { recipient: learnerId }],
    type: 'mentorship',
    status: 'accepted',
  })
    .select('requester recipient')
    .lean();

  if (acceptedConnections.length === 0) {
    return { mentorIds: [] };
  }

  const learnerIdStr = learnerId.toString();
  const otherUserIds = [
    ...new Set(
      acceptedConnections.map((c) =>
        c.requester.toString() === learnerIdStr
          ? c.recipient.toString()
          : c.requester.toString(),
      ),
    ),
  ];

  const [blocks, mentors, settingsDocs] = await Promise.all([
    Block.find({
      $or: [
        { blocker: learnerId, blocked: { $in: otherUserIds } },
        { blocker: { $in: otherUserIds }, blocked: learnerId },
      ],
    })
      .select('blocker blocked')
      .lean(),
    User.find({
      _id: { $in: otherUserIds },
      role: 'mentor',
      isActive: true,
      emailVerified: true,
      'profile.mentor.acceptingMentees': true,
    })
      .select('_id role isActive emailVerified profile.timezone profile.mentor.acceptingMentees')
      .lean(),
    MentorSettings.find({ mentor: { $in: otherUserIds } })
      .select('mentor acceptingBookings')
      .lean(),
  ]);

  const blockedIds = new Set();
  for (const b of blocks) {
    const blockerStr = b.blocker.toString();
    const blockedStr = b.blocked.toString();
    blockedIds.add(blockerStr === learnerIdStr ? blockedStr : blockerStr);
  }

  const settingsByMentor = new Map(
    settingsDocs.map((s) => [s.mentor.toString(), s]),
  );

  const mentorIds = mentors
    .filter((m) => {
      const mId = m._id.toString();
      if (blockedIds.has(mId)) return false;
      return isMentorBookingsOpen(m, settingsByMentor.get(mId));
    })
    .map((m) => m._id.toString());

  return { mentorIds };
}

export async function getAvailableSlots(
  viewerUser,
  mentorId,
  { from, days } = {},
  { now = new Date() } = {},
) {
  const isSelf = viewerUser._id.toString() === mentorId.toString();

  let mentorDoc;
  let settingsObj;

  if (isSelf) {
    if (viewerUser.role !== 'mentor') {
      throw new AppError(
        'Only mentors can preview their own booking slots.',
        403,
        'FORBIDDEN',
      );
    }
    if (!isValidIanaZone(viewerUser.profile?.timezone)) {
      throw new AppError(
        'Please set a valid IANA timezone in your profile to preview slots.',
        422,
        'TIMEZONE_REQUIRED',
      );
    }
    mentorDoc = viewerUser;
    const settingsDoc = await MentorSettings.findOne({
      mentor: viewerUser._id,
    }).lean();
    settingsObj = formatMentorSettings(settingsDoc);
  } else {
    const eligible = await verifyMentorshipEligibility(viewerUser, mentorId);
    mentorDoc = eligible.mentor;
    settingsObj = eligible.settings;
  }

  const lookbackStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const [rules, exceptions, bookedSessions] = await Promise.all([
    AvailabilityRule.find({ mentor: mentorDoc._id, isActive: true })
      .sort({ weekday: 1, startMinute: 1 })
      .lean(),
    AvailabilityException.find({ mentor: mentorDoc._id, type: 'blocked' }).lean(),
    Session.find({
      mentor: mentorDoc._id,
      status: { $in: SESSION_ACTIVE_STATUSES },
      endsAt: { $gt: lookbackStart },
    })
      .select('startsAt endsAt')
      .lean(),
  ]);

  const expanded = expandAvailabilitySlots({
    rules,
    exceptions,
    bookedSessions,
    settings: settingsObj,
    mentorTimezone: mentorDoc.profile.timezone,
    from,
    days,
    now,
  });

  return {
    mentor: formatParticipantSummary(mentorDoc),
    mentorTimezone: expanded.mentorTimezone,
    settings: sanitizePublicSettings(settingsObj),
    days: expanded.days,
  };
}

export async function bookSession(
  learnerUser,
  { mentorId, startsAt, topic, agenda = '' },
  { now = new Date() } = {},
) {
  const { mentor, connection, settings } = await verifyMentorshipEligibility(
    learnerUser,
    mentorId,
  );

  const requestedStart = new Date(startsAt);
  if (Number.isNaN(requestedStart.getTime())) {
    throw new AppError('Invalid start timestamp.', 422, 'VALIDATION_ERROR');
  }

  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const [upcomingTotal, upcomingWithMentor, dailyRequests] = await Promise.all([
    Session.countDocuments({
      learner: learnerUser._id,
      status: { $in: SESSION_ACTIVE_STATUSES },
      endsAt: { $gt: now },
    }),
    Session.countDocuments({
      learner: learnerUser._id,
      mentor: mentor._id,
      status: { $in: SESSION_ACTIVE_STATUSES },
      endsAt: { $gt: now },
    }),
    Session.countDocuments({
      learner: learnerUser._id,
      createdAt: { $gte: oneDayAgo },
    }),
  ]);

  if (upcomingTotal >= LEARNER_MAX_UPCOMING_TOTAL) {
    throw new AppError(
      `You can have at most ${LEARNER_MAX_UPCOMING_TOTAL} upcoming sessions at a time.`,
      429,
      'SESSION_LIMIT_TOTAL',
    );
  }

  if (upcomingWithMentor >= LEARNER_MAX_UPCOMING_PER_MENTOR) {
    throw new AppError(
      'You already have an upcoming session scheduled with this mentor.',
      429,
      'SESSION_LIMIT_MENTOR',
    );
  }

  if (dailyRequests >= LEARNER_MAX_DAILY_REQUESTS) {
    throw new AppError(
      `You have reached the limit of ${LEARNER_MAX_DAILY_REQUESTS} session requests per day.`,
      429,
      'DAILY_BOOKING_LIMIT',
    );
  }

  const mentorTimezone = mentor.profile.timezone;
  const lookbackStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const [rules, exceptions, bookedSessions] = await Promise.all([
    AvailabilityRule.find({ mentor: mentor._id, isActive: true }).lean(),
    AvailabilityException.find({ mentor: mentor._id, type: 'blocked' }).lean(),
    Session.find({
      mentor: mentor._id,
      status: { $in: SESSION_ACTIVE_STATUSES },
      endsAt: { $gt: lookbackStart },
    })
      .select('startsAt endsAt')
      .lean(),
  ]);

  const expanded = expandAvailabilitySlots({
    rules,
    exceptions,
    bookedSessions,
    settings,
    mentorTimezone,
    days: settings.maxDaysAhead,
    now,
  });

  const targetMs = requestedStart.getTime();
  let matchedSlot = null;
  for (const day of expanded.days) {
    const found = day.slots.find(
      (slot) => new Date(slot.startsAt).getTime() === targetMs,
    );
    if (found) {
      matchedSlot = found;
      break;
    }
  }

  if (!matchedSlot) {
    throw new AppError(
      'This time slot is not available. Please choose an open slot.',
      409,
      'SLOT_UNAVAILABLE',
    );
  }

  const learnerTimezone = isValidIanaZone(learnerUser.profile?.timezone)
    ? learnerUser.profile.timezone.trim()
    : 'UTC';

  let created;
  try {
    created = await Session.create({
      mentor: mentor._id,
      learner: learnerUser._id,
      connection: connection._id,
      startsAt: new Date(matchedSlot.startsAt),
      endsAt: new Date(matchedSlot.endsAt),
      mentorTimezone,
      learnerTimezone,
      topic,
      agenda,
      status: 'requested',
      meetingLink: '',
      statusHistory: [
        {
          status: 'requested',
          at: now,
          by: learnerUser._id,
        },
      ],
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(
        'This slot was just booked by another learner. Please pick another time.',
        409,
        'SLOT_TAKEN',
      );
    }
    throw err;
  }

  await notify({
    type: 'session_requested',
    userId: mentor._id,
    actor: learnerUser._id,
    data: {
      sessionId: created._id.toString(),
      topic: created.topic,
      startsAt: created.startsAt.toISOString(),
      formattedTime: formatInstantInTimezone(created.startsAt, mentorTimezone),
    },
  });

  return {
    session: formatSessionForViewer(
      {
        ...created.toObject(),
        mentor,
        learner: learnerUser,
      },
      learnerUser._id,
    ),
  };
}

export async function listSessions(
  user,
  {
    role,
    status,
    when,
    page = 1,
    limit = SESSION_LIST_DEFAULT_LIMIT,
  } = {},
  { now = new Date() } = {},
) {
  const safeLimit = Math.min(Math.max(1, Number(limit) || 20), SESSION_LIST_MAX_LIMIT);
  const safePage = Math.max(1, Number(page) || 1);
  const skip = (safePage - 1) * safeLimit;

  const query = {};
  if (role === 'mentor') {
    query.mentor = user._id;
  } else if (role === 'learner') {
    query.learner = user._id;
  } else {
    query.$or = [{ mentor: user._id }, { learner: user._id }];
  }

  if (status) {
    query.status = status;
  }

  if (when === 'upcoming') {
    query.endsAt = { $gt: now };
    if (!status) {
      query.status = { $in: SESSION_ACTIVE_STATUSES };
    }
  } else if (when === 'past') {
    if (!status) {
      query.$and = [
        {
          $or: [
            {
              status: {
                $in: ['declined', 'cancelled', 'completed', 'no_show'],
              },
            },
            { endsAt: { $lte: now } },
          ],
        },
      ];
    }
  }

  const sortOrder = when === 'upcoming' ? { startsAt: 1 } : { startsAt: -1 };

  const [docs, total] = await Promise.all([
    Session.find(query)
      .sort(sortOrder)
      .skip(skip)
      .limit(safeLimit)
      .populate('mentor', PUBLIC_USER_PROJECTION)
      .populate('learner', PUBLIC_USER_PROJECTION)
      .lean(),
    Session.countDocuments(query),
  ]);

  const confirmedMentorIds = [
    ...new Set(
      docs
        .filter((d) => d.status === 'confirmed' && d.mentor?._id)
        .map((d) => d.mentor._id.toString()),
    ),
  ];

  const settingsByMentor = new Map();
  if (confirmedMentorIds.length > 0) {
    const settingsDocs = await MentorSettings.find({
      mentor: { $in: confirmedMentorIds },
    })
      .select('mentor meetingInstructions')
      .lean();
    for (const s of settingsDocs) {
      settingsByMentor.set(s.mentor.toString(), s);
    }
  }

  return {
    sessions: docs.map((d) =>
      formatSessionForViewer(d, user._id, settingsByMentor),
    ),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

async function loadSessionForParticipant(user, sessionId, { requireMentor = false } = {}) {
  const session = await Session.findById(sessionId)
    .populate('mentor', PUBLIC_USER_PROJECTION)
    .populate('learner', PUBLIC_USER_PROJECTION)
    .lean();

  if (!session) {
    throw new AppError('Session not found.', 404, 'SESSION_NOT_FOUND');
  }

  const userIdStr = user._id.toString();
  const mentorIdStr = session.mentor?._id?.toString() || session.mentor?.toString();
  const learnerIdStr = session.learner?._id?.toString() || session.learner?.toString();

  if (userIdStr !== mentorIdStr && userIdStr !== learnerIdStr) {
    throw new AppError('Session not found.', 404, 'SESSION_NOT_FOUND');
  }

  if (requireMentor && userIdStr !== mentorIdStr) {
    throw new AppError(
      'Only the mentor for this session can perform this action.',
      403,
      'FORBIDDEN',
    );
  }

  return session;
}

export async function getSessionById(user, sessionId) {
  const session = await loadSessionForParticipant(user, sessionId);
  const settingsMap = new Map();

  if (session.status === 'confirmed' && session.mentor?._id) {
    const sDoc = await MentorSettings.findOne({ mentor: session.mentor._id })
      .select('mentor meetingInstructions')
      .lean();
    if (sDoc) {
      settingsMap.set(session.mentor._id.toString(), sDoc);
    }
  }

  return {
    session: formatSessionForViewer(session, user._id, settingsMap),
  };
}

export async function confirmSession(
  mentorUser,
  sessionId,
  { meetingLink } = {},
  { now = new Date() } = {},
) {
  const session = await loadSessionForParticipant(mentorUser, sessionId, {
    requireMentor: true,
  });

  if (session.status !== 'requested') {
    throw new AppError(
      'Only pending session requests can be confirmed.',
      409,
      'INVALID_STATUS_TRANSITION',
    );
  }

  if (new Date(session.startsAt).getTime() <= now.getTime()) {
    throw new AppError(
      'This session start time has already passed.',
      409,
      'SESSION_EXPIRED',
    );
  }

  const learnerId = session.learner._id || session.learner;
  const [blocked, connection, settingsDoc] = await Promise.all([
    Block.exists({
      $or: [
        { blocker: mentorUser._id, blocked: learnerId },
        { blocker: learnerId, blocked: mentorUser._id },
      ],
    }),
    Connection.findOne({
      _id: session.connection,
      status: 'accepted',
      type: 'mentorship',
    })
      .select('_id')
      .lean(),
    MentorSettings.findOne({ mentor: mentorUser._id }).lean(),
  ]);

  if (blocked || !connection) {
    throw new AppError(
      'This mentorship connection is no longer active.',
      409,
      'CONNECTION_ENDED',
    );
  }

  const resolvedLink =
    (typeof meetingLink === 'string' && meetingLink.trim()) ||
    settingsDoc?.meetingLink ||
    '';

  if (!resolvedLink) {
    throw new AppError(
      'Please provide a valid https:// meeting link in your mentoring settings or when confirming.',
      422,
      'MEETING_LINK_REQUIRED',
    );
  }

  const updated = await Session.findOneAndUpdate(
    {
      _id: session._id,
      status: 'requested',
      version: session.version,
    },
    {
      $set: {
        status: 'confirmed',
        meetingLink: resolvedLink,
        confirmedAt: now,
      },
      $inc: { version: 1 },
      $push: {
        statusHistory: {
          status: 'confirmed',
          at: now,
          by: mentorUser._id,
        },
      },
    },
    { returnDocument: 'after' },
  )
    .populate('mentor', PUBLIC_USER_PROJECTION)
    .populate('learner', PUBLIC_USER_PROJECTION)
    .lean();

  if (!updated) {
    throw new AppError(
      'Session status changed concurrently. Please refresh.',
      409,
      'INVALID_STATUS_TRANSITION',
    );
  }

  const learnerTz =
    updated.learner?.profile?.timezone || updated.learnerTimezone || 'UTC';

  await notify({
    type: 'session_confirmed',
    userId: learnerId,
    actor: mentorUser._id,
    data: {
      sessionId: updated._id.toString(),
      topic: updated.topic,
      startsAt: new Date(updated.startsAt).toISOString(),
      endsAt: new Date(updated.endsAt).toISOString(),
      formattedTime: formatInstantInTimezone(updated.startsAt, learnerTz),
    },
  });

  const settingsMap = new Map();
  if (settingsDoc) {
    settingsMap.set(mentorUser._id.toString(), settingsDoc);
  }

  return {
    session: formatSessionForViewer(updated, mentorUser._id, settingsMap),
  };
}

export async function declineSession(
  mentorUser,
  sessionId,
  { reason = '' } = {},
  { now = new Date() } = {},
) {
  const session = await loadSessionForParticipant(mentorUser, sessionId, {
    requireMentor: true,
  });

  if (session.status !== 'requested') {
    throw new AppError(
      'Only pending session requests can be declined.',
      409,
      'INVALID_STATUS_TRANSITION',
    );
  }

  const updated = await Session.findOneAndUpdate(
    {
      _id: session._id,
      status: 'requested',
      version: session.version,
    },
    {
      $set: {
        status: 'declined',
        cancelReason: reason,
        cancelledBy: mentorUser._id,
        meetingLink: '',
      },
      $inc: { version: 1 },
      $push: {
        statusHistory: {
          status: 'declined',
          at: now,
          by: mentorUser._id,
          note: reason,
        },
      },
    },
    { returnDocument: 'after' },
  )
    .populate('mentor', PUBLIC_USER_PROJECTION)
    .populate('learner', PUBLIC_USER_PROJECTION)
    .lean();

  if (!updated) {
    throw new AppError(
      'Session status changed concurrently. Please refresh.',
      409,
      'INVALID_STATUS_TRANSITION',
    );
  }

  const learnerId = updated.learner._id || updated.learner;
  await notify({
    type: 'session_declined',
    userId: learnerId,
    actor: mentorUser._id,
    data: {
      sessionId: updated._id.toString(),
      topic: updated.topic,
      reason,
    },
  });

  return {
    session: formatSessionForViewer(updated, mentorUser._id),
  };
}

export async function cancelSession(
  user,
  sessionId,
  { reason = '' } = {},
  { now = new Date() } = {},
) {
  const session = await loadSessionForParticipant(user, sessionId);

  if (!SESSION_ACTIVE_STATUSES.includes(session.status)) {
    throw new AppError(
      'Only requested or confirmed sessions can be cancelled.',
      409,
      'INVALID_STATUS_TRANSITION',
    );
  }

  const userIdStr = user._id.toString();
  const mentorId = session.mentor._id || session.mentor;
  const learnerId = session.learner._id || session.learner;
  const isLearner = learnerId.toString() === userIdStr;
  const msUntilStart = new Date(session.startsAt).getTime() - now.getTime();
  const lateCancellation =
    isLearner && msUntilStart < SESSION_LATE_CANCEL_HOURS * 60 * 60 * 1000;

  const updated = await Session.findOneAndUpdate(
    {
      _id: session._id,
      status: { $in: SESSION_ACTIVE_STATUSES },
      version: session.version,
    },
    {
      $set: {
        status: 'cancelled',
        cancelReason: reason,
        cancelledBy: user._id,
        meetingLink: '',
      },
      $inc: { version: 1 },
      $push: {
        statusHistory: {
          status: 'cancelled',
          at: now,
          by: user._id,
          note: reason,
          lateCancellation,
        },
      },
    },
    { returnDocument: 'after' },
  )
    .populate('mentor', PUBLIC_USER_PROJECTION)
    .populate('learner', PUBLIC_USER_PROJECTION)
    .lean();

  if (!updated) {
    throw new AppError(
      'Session status changed concurrently. Please refresh.',
      409,
      'INVALID_STATUS_TRANSITION',
    );
  }

  const otherPartyId = isLearner ? mentorId : learnerId;
  await notify({
    type: 'session_cancelled',
    userId: otherPartyId,
    actor: user._id,
    data: {
      sessionId: updated._id.toString(),
      topic: updated.topic,
      reason,
      lateCancellation,
    },
  });

  return {
    session: formatSessionForViewer(updated, user._id),
  };
}

async function finalizeConfirmedSession(
  mentorUser,
  sessionId,
  targetStatus,
  { note = '' } = {},
  { now = new Date() } = {},
) {
  const session = await loadSessionForParticipant(mentorUser, sessionId, {
    requireMentor: true,
  });

  if (session.status !== 'confirmed') {
    throw new AppError(
      'Only confirmed sessions can be marked completed or no-show.',
      409,
      'INVALID_STATUS_TRANSITION',
    );
  }

  const endsAtMs = new Date(session.endsAt).getTime();
  if (now.getTime() < endsAtMs) {
    throw new AppError(
      'You can finalize a session only after its scheduled end time.',
      422,
      'SESSION_NOT_ENDED',
    );
  }

  const windowCloseMs =
    endsAtMs + SESSION_COMPLETION_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  if (now.getTime() > windowCloseMs) {
    throw new AppError(
      `Sessions can only be finalized within ${SESSION_COMPLETION_WINDOW_DAYS} days of ending.`,
      409,
      'COMPLETION_WINDOW_EXPIRED',
    );
  }

  const updated = await Session.findOneAndUpdate(
    {
      _id: session._id,
      status: 'confirmed',
      version: session.version,
    },
    {
      $set: {
        status: targetStatus,
        mentorNote: note,
        completedAt: now,
        meetingLink: '',
      },
      $inc: { version: 1 },
      $push: {
        statusHistory: {
          status: targetStatus,
          at: now,
          by: mentorUser._id,
          note: note.slice(0, 200),
        },
      },
    },
    { returnDocument: 'after' },
  )
    .populate('mentor', PUBLIC_USER_PROJECTION)
    .populate('learner', PUBLIC_USER_PROJECTION)
    .lean();

  if (!updated) {
    throw new AppError(
      'Session status changed concurrently. Please refresh.',
      409,
      'INVALID_STATUS_TRANSITION',
    );
  }

  if (targetStatus === 'completed') {
    const learnerId = updated.learner._id || updated.learner;
    await notify({
      type: 'session_completed',
      userId: learnerId,
      actor: mentorUser._id,
      data: {
        sessionId: updated._id.toString(),
        topic: updated.topic,
      },
    });
  }

  return {
    session: formatSessionForViewer(updated, mentorUser._id),
  };
}

export async function completeSession(
  mentorUser,
  sessionId,
  payload,
  options,
) {
  return finalizeConfirmedSession(
    mentorUser,
    sessionId,
    'completed',
    payload,
    options,
  );
}

export async function markNoShow(mentorUser, sessionId, payload, options) {
  return finalizeConfirmedSession(
    mentorUser,
    sessionId,
    'no_show',
    payload,
    options,
  );
}

export async function getSessionIcs(user, sessionId, { now = new Date() } = {}) {
  const session = await loadSessionForParticipant(user, sessionId);
  if (session.status !== 'confirmed') {
    throw new AppError(
      'Calendar export is only available for confirmed sessions.',
      409,
      'SESSION_NOT_CONFIRMED',
    );
  }

  const content = buildSessionIcs({
    session,
    mentorName: session.mentor?.name || 'Mentor',
    learnerName: session.learner?.name || 'Learner',
    now,
  });

  return {
    filename: `skillsync-session-${session._id.toString()}.ics`,
    content,
  };
}

export async function getSessionSummary(user, { now = new Date() } = {}) {
  const participantFilter = {
    $or: [{ mentor: user._id }, { learner: user._id }],
  };

  const [upcomingCount, pendingRequests, nextConfirmed, nextRequested] =
    await Promise.all([
      Session.countDocuments({
        ...participantFilter,
        status: { $in: SESSION_ACTIVE_STATUSES },
        endsAt: { $gt: now },
      }),
      user.role === 'mentor'
        ? Session.countDocuments({
            mentor: user._id,
            status: 'requested',
            startsAt: { $gt: now },
          })
        : Session.countDocuments({
            learner: user._id,
            status: 'requested',
            startsAt: { $gt: now },
          }),
      Session.findOne({
        ...participantFilter,
        status: 'confirmed',
        endsAt: { $gt: now },
      })
        .sort({ startsAt: 1 })
        .populate('mentor', PUBLIC_USER_PROJECTION)
        .populate('learner', PUBLIC_USER_PROJECTION)
        .lean(),
      Session.findOne({
        ...participantFilter,
        status: 'requested',
        startsAt: { $gt: now },
      })
        .sort({ startsAt: 1 })
        .populate('mentor', PUBLIC_USER_PROJECTION)
        .populate('learner', PUBLIC_USER_PROJECTION)
        .lean(),
    ]);

  const nextDoc = nextConfirmed || nextRequested || null;
  const settingsMap = new Map();
  if (nextDoc?.status === 'confirmed' && nextDoc.mentor?._id) {
    const sDoc = await MentorSettings.findOne({ mentor: nextDoc.mentor._id })
      .select('mentor meetingInstructions')
      .lean();
    if (sDoc) {
      settingsMap.set(nextDoc.mentor._id.toString(), sDoc);
    }
  }

  return {
    upcomingCount,
    pendingRequests,
    next: nextDoc ? formatSessionForViewer(nextDoc, user._id, settingsMap) : null,
  };
}

export async function cancelFutureSessionsOnConnectionEnded(
  userAId,
  userBId,
  { reason = 'connection ended', now = new Date() } = {},
) {
  const activeSessions = await Session.find({
    $or: [
      { mentor: userAId, learner: userBId },
      { mentor: userBId, learner: userAId },
    ],
    status: { $in: SESSION_ACTIVE_STATUSES },
    endsAt: { $gt: now },
  })
    .select('_id mentor learner topic status version')
    .lean();

  let cancelledCount = 0;

  for (const s of activeSessions) {
    const updated = await Session.findOneAndUpdate(
      {
        _id: s._id,
        status: { $in: SESSION_ACTIVE_STATUSES },
        version: s.version,
      },
      {
        $set: {
          status: 'cancelled',
          cancelReason: reason,
          meetingLink: '',
        },
        $inc: { version: 1 },
        $push: {
          statusHistory: {
            status: 'cancelled',
            at: now,
            by: null,
            note: reason,
          },
        },
      },
      { returnDocument: 'after' },
    ).lean();

    if (!updated) continue;
    cancelledCount += 1;

    await Promise.all([
      notify({
        type: 'session_cancelled',
        userId: s.mentor,
        actor: null,
        data: {
          sessionId: s._id.toString(),
          topic: s.topic,
          reason: 'connection ended',
        },
      }),
      notify({
        type: 'session_cancelled',
        userId: s.learner,
        actor: null,
        data: {
          sessionId: s._id.toString(),
          topic: s.topic,
          reason: 'connection ended',
        },
      }),
    ]);
  }

  return cancelledCount;
}

export async function cancelUpcomingSessionsForSuspendedUser(
  userId,
  { reason = 'account suspended', now = new Date() } = {},
) {
  const activeSessions = await Session.find({
    $or: [{ mentor: userId }, { learner: userId }],
    status: { $in: SESSION_ACTIVE_STATUSES },
    endsAt: { $gt: now },
  })
    .select('_id mentor learner topic status version')
    .lean();

  const userIdStr = userId.toString();
  let cancelledCount = 0;

  for (const s of activeSessions) {
    const updated = await Session.findOneAndUpdate(
      {
        _id: s._id,
        status: { $in: SESSION_ACTIVE_STATUSES },
        version: s.version,
      },
      {
        $set: {
          status: 'cancelled',
          cancelReason: reason,
          meetingLink: '',
        },
        $inc: { version: 1 },
        $push: {
          statusHistory: {
            status: 'cancelled',
            at: now,
            by: null,
            note: reason,
          },
        },
      },
      { returnDocument: 'after' },
    ).lean();

    if (!updated) continue;
    cancelledCount += 1;

    const mentorIdStr = s.mentor?.toString();
    const learnerIdStr = s.learner?.toString();
    const otherUserId = mentorIdStr === userIdStr ? learnerIdStr : mentorIdStr;

    if (otherUserId) {
      notify({
        type: 'session_cancelled',
        userId: otherUserId,
        actor: null,
        data: {
          sessionId: s._id.toString(),
          topic: s.topic,
          reason,
        },
      }).catch(() => {});
    }
  }

  return cancelledCount;
}
