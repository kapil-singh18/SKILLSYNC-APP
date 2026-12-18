import {
  CONNECTION_DECLINE_COOLDOWN_DAYS,
  CONNECTION_MAX_DAILY_NEW,
  CONNECTION_MAX_OUTGOING_PENDING,
  CONNECTION_MENTOR_MAX_INCOMING_PENDING,
} from '../config/matching.js';
import Block from '../models/Block.js';
import Connection from '../models/Connection.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { sanitizeText } from '../utils/sanitize.js';
import { emitConnectionEnded } from './chat/realtime.js';
import { notify } from './notifications/notify.js';
import { cancelFutureSessionsOnConnectionEnded } from './sessionService.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const PUBLIC_SUMMARY_PROJECTION =
  '_id name role profile.headline profile.avatar.url profile.skills profile.mentor.expertise profile.mentor.yearsOfExperience';

function formatPublicUserSummary(userDoc) {
  if (!userDoc) return null;
  const profile = userDoc.profile || {};
  const summary = {
    id: userDoc._id.toString(),
    name: userDoc.name,
    role: userDoc.role,
    avatar: {
      url: profile.avatar?.url || '',
    },
    headline: profile.headline || '',
    skills: Array.isArray(profile.skills)
      ? profile.skills.slice(0, 6).map((s) => ({
          name: s.name,
          key: s.key,
          level: s.level,
          verified: Boolean(s.verified),
        }))
      : [],
  };

  if (userDoc.role === 'mentor') {
    summary.mentor = {
      expertise: Array.isArray(profile.mentor?.expertise)
        ? [...profile.mentor.expertise]
        : [],
      yearsOfExperience: profile.mentor?.yearsOfExperience ?? null,
    };
  }

  return summary;
}

export async function sendConnectionRequest(
  requesterUser,
  { userId, type, message = '' },
) {
  const requesterId = requesterUser._id;
  if (requesterId.toString() === userId.toString()) {
    throw new AppError(
      'You cannot send a connection request to yourself.',
      422,
      'CANNOT_CONNECT_SELF',
    );
  }

  const recipient = await User.findById(userId)
    .select('name role isActive emailVerified profile.mentor')
    .lean();

  if (!recipient || !recipient.isActive || !recipient.emailVerified) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  if (recipient.role === 'admin') {
    throw new AppError(
      'Connection requests cannot be sent to administrator accounts.',
      403,
      'FORBIDDEN',
    );
  }

  const isBlocked = await Block.exists({
    $or: [
      { blocker: requesterId, blocked: recipient._id },
      { blocker: recipient._id, blocked: requesterId },
    ],
  });
  if (isBlocked) {
    throw new AppError(
      'Unable to send a request to this user.',
      403,
      'USER_BLOCKED',
    );
  }

  if (
    type === 'mentorship' &&
    (recipient.role !== 'mentor' ||
      recipient.profile?.mentor?.acceptingMentees !== true)
  ) {
    throw new AppError(
      'This user is not currently accepting mentorship requests.',
      422,
      'MENTOR_NOT_ACCEPTING',
    );
  }

  // If the target already sent me a pending request, surface INCOMING_REQUEST_EXISTS with its id
  const reversePendingList = await Connection.find({
    requester: recipient._id,
    recipient: requesterId,
    status: 'pending',
  })
    .select('_id type')
    .lean();

  if (reversePendingList.length > 0) {
    const preferred =
      reversePendingList.find((c) => c.type === type) || reversePendingList[0];
    throw new AppError(
      'This user has already sent you a pending request.',
      409,
      'INCOMING_REQUEST_EXISTS',
      {
        connectionId: preferred._id.toString(),
        type: preferred.type,
      },
    );
  }

  // Check duplicate pending or accepted connection of same type in either direction
  const existingActive = await Connection.findOne({
    $or: [
      { requester: requesterId, recipient: recipient._id },
      { requester: recipient._id, recipient: requesterId },
    ],
    type,
    status: { $in: ['pending', 'accepted'] },
  })
    .select('_id status')
    .lean();

  if (existingActive) {
    if (existingActive.status === 'accepted') {
      throw new AppError(
        `You already have an active ${type} connection with this user.`,
        409,
        'ALREADY_CONNECTED',
      );
    }
    throw new AppError(
      `You already have a pending ${type} request with this user.`,
      409,
      'DUPLICATE_REQUEST',
    );
  }

  // Enforce 7-day cooldown after a decline for the same recipient + type
  const lastDeclined = await Connection.findOne({
    requester: requesterId,
    recipient: recipient._id,
    type,
    status: 'declined',
  })
    .sort({ declinedAt: -1, updatedAt: -1 })
    .select('declinedAt updatedAt')
    .lean();

  if (lastDeclined) {
    const declinedAt = new Date(
      lastDeclined.declinedAt || lastDeclined.updatedAt,
    );
    const retryAt = new Date(
      declinedAt.getTime() + CONNECTION_DECLINE_COOLDOWN_DAYS * MS_PER_DAY,
    );
    if (Date.now() < retryAt.getTime()) {
      throw new AppError(
        `Your previous request was declined. You can send another request on ${retryAt.toISOString().slice(0, 10)}.`,
        429,
        'REQUEST_COOLDOWN',
        { retryAt: retryAt.toISOString() },
      );
    }
  }

  const oneDayAgo = new Date(Date.now() - MS_PER_DAY);
  const [outgoingPendingCount, dailySentCount, mentorIncomingCount] =
    await Promise.all([
      Connection.countDocuments({
        requester: requesterId,
        status: 'pending',
      }),
      Connection.countDocuments({
        requester: requesterId,
        createdAt: { $gte: oneDayAgo },
      }),
      type === 'mentorship'
        ? Connection.countDocuments({
            recipient: recipient._id,
            type: 'mentorship',
            status: 'pending',
          })
        : Promise.resolve(0),
    ]);

  if (outgoingPendingCount >= CONNECTION_MAX_OUTGOING_PENDING) {
    throw new AppError(
      `You have reached the maximum of ${CONNECTION_MAX_OUTGOING_PENDING} pending outgoing requests.`,
      429,
      'OUTGOING_LIMIT_REACHED',
    );
  }

  if (dailySentCount >= CONNECTION_MAX_DAILY_NEW) {
    throw new AppError(
      `You have reached the daily limit of ${CONNECTION_MAX_DAILY_NEW} new connection requests.`,
      429,
      'DAILY_REQUEST_LIMIT',
    );
  }

  if (
    type === 'mentorship' &&
    mentorIncomingCount >= CONNECTION_MENTOR_MAX_INCOMING_PENDING
  ) {
    throw new AppError(
      'This mentor has many pending requests right now. Please try again later.',
      429,
      'MENTOR_REQUEST_CAPACITY',
    );
  }

  const cleanMessage = sanitizeText(message).slice(0, 300);

  const created = await Connection.create({
    requester: requesterId,
    recipient: recipient._id,
    type,
    status: 'pending',
    message: cleanMessage,
  });

  await notify({
    type: 'connection_request',
    userId: recipient._id,
    actor: requesterId,
    data: {
      connectionId: created._id.toString(),
      connectionType: created.type,
    },
  });

  return {
    connection: {
      id: created._id.toString(),
      type: created.type,
      status: created.status,
      message: created.message,
      createdAt: created.createdAt,
      recipient: formatPublicUserSummary(recipient),
    },
  };
}

export async function listAcceptedConnections(
  userId,
  { status = 'accepted', type, page = 1, limit = 20 } = {},
) {
  const filter = {
    $or: [{ requester: userId }, { recipient: userId }],
    status,
  };
  if (type) {
    filter.type = type;
  }

  const skip = (page - 1) * limit;
  const [docs, total] = await Promise.all([
    Connection.find(filter)
      .sort({ respondedAt: -1, updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('requester', PUBLIC_SUMMARY_PROJECTION)
      .populate('recipient', PUBLIC_SUMMARY_PROJECTION)
      .lean(),
    Connection.countDocuments(filter),
  ]);

  const userIdStr = userId.toString();
  const connections = docs
    .map((doc) => {
      const other =
        doc.requester?._id?.toString() === userIdStr
          ? doc.recipient
          : doc.requester;
      if (!other) return null;
      return {
        id: doc._id.toString(),
        type: doc.type,
        status: doc.status,
        connectedAt: doc.respondedAt || doc.updatedAt,
        user: formatPublicUserSummary(other),
      };
    })
    .filter(Boolean);

  return {
    connections,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function listIncomingRequests(
  userId,
  { page = 1, limit = 20 } = {},
) {
  const filter = { recipient: userId, status: 'pending' };
  const skip = (page - 1) * limit;

  const [docs, total] = await Promise.all([
    Connection.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('requester', PUBLIC_SUMMARY_PROJECTION)
      .lean(),
    Connection.countDocuments(filter),
  ]);

  return {
    requests: docs
      .filter((doc) => doc.requester)
      .map((doc) => ({
        id: doc._id.toString(),
        type: doc.type,
        status: doc.status,
        message: doc.message || '',
        createdAt: doc.createdAt,
        user: formatPublicUserSummary(doc.requester),
      })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function listOutgoingRequests(
  userId,
  { page = 1, limit = 20 } = {},
) {
  const filter = { requester: userId, status: 'pending' };
  const skip = (page - 1) * limit;

  const [docs, total] = await Promise.all([
    Connection.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('recipient', PUBLIC_SUMMARY_PROJECTION)
      .lean(),
    Connection.countDocuments(filter),
  ]);

  return {
    requests: docs
      .filter((doc) => doc.recipient)
      .map((doc) => ({
        id: doc._id.toString(),
        type: doc.type,
        status: doc.status,
        message: doc.message || '',
        createdAt: doc.createdAt,
        user: formatPublicUserSummary(doc.recipient),
      })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getConnectionCounts(userId) {
  const [incomingPending, outgoingPending, accepted] = await Promise.all([
    Connection.countDocuments({ recipient: userId, status: 'pending' }),
    Connection.countDocuments({ requester: userId, status: 'pending' }),
    Connection.countDocuments({
      $or: [{ requester: userId }, { recipient: userId }],
      status: 'accepted',
    }),
  ]);

  return {
    incomingPending,
    outgoingPending,
    accepted,
  };
}

export async function getRelationshipStatus(viewerId, targetUserId) {
  if (viewerId.toString() === targetUserId.toString()) {
    return {
      status: 'none',
      connectionId: null,
      type: null,
    };
  }

  const blockedByMe = await Block.exists({
    blocker: viewerId,
    blocked: targetUserId,
  });
  if (blockedByMe) {
    return {
      status: 'blocked_by_me',
      connectionId: null,
      type: null,
    };
  }

  const active = await Connection.find({
    $or: [
      { requester: viewerId, recipient: targetUserId },
      { requester: targetUserId, recipient: viewerId },
    ],
    status: { $in: ['accepted', 'pending'] },
  })
    .sort({ createdAt: -1 })
    .lean();

  const accepted = active.find((c) => c.status === 'accepted');
  if (accepted) {
    return {
      status: 'connected',
      connectionId: accepted._id.toString(),
      type: accepted.type,
    };
  }

  const viewerIdStr = viewerId.toString();
  const pendingSent = active.find(
    (c) => c.status === 'pending' && c.requester.toString() === viewerIdStr,
  );
  if (pendingSent) {
    return {
      status: 'pending_sent',
      connectionId: pendingSent._id.toString(),
      type: pendingSent.type,
    };
  }

  const pendingReceived = active.find(
    (c) => c.status === 'pending' && c.recipient.toString() === viewerIdStr,
  );
  if (pendingReceived) {
    return {
      status: 'pending_received',
      connectionId: pendingReceived._id.toString(),
      type: pendingReceived.type,
    };
  }

  return {
    status: 'none',
    connectionId: null,
    type: null,
  };
}

export async function acceptConnectionRequest(userId, connectionId) {
  const connection = await Connection.findOne({
    _id: connectionId,
    recipient: userId,
    status: 'pending',
  });

  if (!connection) {
    throw new AppError(
      'Pending connection request not found',
      404,
      'CONNECTION_NOT_FOUND',
    );
  }

  connection.status = 'accepted';
  connection.respondedAt = new Date();
  await connection.save();

  await notify({
    type: 'connection_accepted',
    userId: connection.requester,
    actor: userId,
    data: {
      connectionId: connection._id.toString(),
      connectionType: connection.type,
    },
  });

  return {
    connection: {
      id: connection._id.toString(),
      type: connection.type,
      status: connection.status,
      respondedAt: connection.respondedAt,
    },
  };
}

export async function declineConnectionRequest(userId, connectionId) {
  const connection = await Connection.findOne({
    _id: connectionId,
    recipient: userId,
    status: 'pending',
  });

  if (!connection) {
    throw new AppError(
      'Pending connection request not found',
      404,
      'CONNECTION_NOT_FOUND',
    );
  }

  const now = new Date();
  connection.status = 'declined';
  connection.respondedAt = now;
  connection.declinedAt = now;
  await connection.save();

  return {
    connection: {
      id: connection._id.toString(),
      type: connection.type,
      status: connection.status,
      declinedAt: connection.declinedAt,
    },
  };
}

export async function cancelConnectionRequest(userId, connectionId) {
  const connection = await Connection.findOne({
    _id: connectionId,
    requester: userId,
    status: 'pending',
  });

  if (!connection) {
    throw new AppError(
      'Pending outgoing request not found',
      404,
      'CONNECTION_NOT_FOUND',
    );
  }

  connection.status = 'cancelled';
  connection.respondedAt = new Date();
  await connection.save();

  return {
    connection: {
      id: connection._id.toString(),
      type: connection.type,
      status: connection.status,
    },
  };
}

export async function removeAcceptedConnection(userId, connectionId) {
  const deleted = await Connection.findOneAndDelete({
    _id: connectionId,
    $or: [{ requester: userId }, { recipient: userId }],
    status: 'accepted',
  });

  if (!deleted) {
    throw new AppError(
      'Accepted connection not found',
      404,
      'CONNECTION_NOT_FOUND',
    );
  }

  if (deleted.type === 'mentorship') {
    try {
      await cancelFutureSessionsOnConnectionEnded(
        deleted.requester,
        deleted.recipient,
        { reason: 'connection ended' },
      );
    } catch {
      // Non-fatal: connection removal must still succeed
    }
  }

  emitConnectionEnded(
    deleted.requester,
    deleted.recipient,
    'connection_removed',
  );

  return {
    removed: true,
    id: deleted._id.toString(),
  };
}
