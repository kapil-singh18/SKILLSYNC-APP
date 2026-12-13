import mongoose from 'mongoose';
import Block from '../../models/Block.js';
import Connection from '../../models/Connection.js';
import Room from '../../models/Room.js';
import User from '../../models/User.js';
import AppError from '../../utils/AppError.js';

export const CHAT_USER_PROJECTION =
  '_id name role isActive emailVerified profile.headline profile.avatar.url';

export function formatChatUser(userDoc) {
  if (!userDoc) return null;
  const id = userDoc._id ? userDoc._id.toString() : String(userDoc.id || '');
  return {
    id,
    name: userDoc.name || 'Member',
    role: userDoc.role || 'learner',
    avatar: {
      url: userDoc.profile?.avatar?.url || '',
    },
    headline: userDoc.profile?.headline || '',
  };
}

function toIdString(val) {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (val._id) return val._id.toString();
  return String(val);
}

/**
 * Centralized DM authorization:
 * True iff both users are active & verified, neither blocked the other,
 * and an accepted Connection exists between them.
 */
export async function canMessageUser(userAInput, userBInput) {
  const idA = toIdString(userAInput);
  const idB = toIdString(userBInput);

  if (
    !idA ||
    !idB ||
    !mongoose.Types.ObjectId.isValid(idA) ||
    !mongoose.Types.ObjectId.isValid(idB)
  ) {
    return { allowed: false, code: 'INVALID_USER', message: 'Invalid user.' };
  }

  if (idA === idB) {
    return {
      allowed: false,
      code: 'CANNOT_MESSAGE_SELF',
      message: 'You cannot message yourself.',
    };
  }

  const [users, acceptedConnection, blocked] = await Promise.all([
    User.find({ _id: { $in: [idA, idB] } })
      .select('_id isActive emailVerified role')
      .lean(),
    Connection.exists({
      $or: [
        { requester: idA, recipient: idB },
        { requester: idB, recipient: idA },
      ],
      status: 'accepted',
    }),
    Block.exists({
      $or: [
        { blocker: idA, blocked: idB },
        { blocker: idB, blocked: idA },
      ],
    }),
  ]);

  if (users.length !== 2) {
    return {
      allowed: false,
      code: 'USER_NOT_FOUND',
      message: 'User not found.',
    };
  }

  const allActive = users.every(
    (u) => u.isActive === true && u.emailVerified === true && u.role !== 'admin',
  );
  if (!allActive) {
    return {
      allowed: false,
      code: 'USER_UNAVAILABLE',
      message: 'This user account is not available for messaging.',
    };
  }

  if (blocked) {
    return {
      allowed: false,
      code: 'USER_BLOCKED',
      message: 'Messaging is unavailable because a block exists between users.',
    };
  }

  if (!acceptedConnection) {
    return {
      allowed: false,
      code: 'NOT_CONNECTED',
      message: 'You can only message accepted connections.',
    };
  }

  return { allowed: true };
}

export async function assertCanMessageUser(userAInput, userBInput) {
  const result = await canMessageUser(userAInput, userBInput);
  if (!result.allowed) {
    const status =
      result.code === 'USER_NOT_FOUND'
        ? 404
        : result.code === 'INVALID_USER'
          ? 422
          : 403;
    throw new AppError(result.message, status, result.code);
  }
}

/**
 * Centralized Room access authorization:
 * True iff user is active & verified, room is active, and user is a member.
 */
export function canAccessRoom(user, room) {
  const userId = toIdString(user);
  if (!userId || !room || room.status !== 'active') {
    return false;
  }
  if (user && typeof user === 'object' && user._id) {
    if (user.isActive !== true || user.emailVerified !== true) {
      return false;
    }
  }
  const members = Array.isArray(room.members) ? room.members : [];
  return members.some((m) => toIdString(m.user) === userId);
}

export function assertCanAccessRoom(user, room) {
  if (!room || room.status !== 'active') {
    throw new AppError('Study room not found.', 404, 'ROOM_NOT_FOUND');
  }
  if (!canAccessRoom(user, room)) {
    throw new AppError(
      'You must be a member of this study room to access it.',
      403,
      'ROOM_FORBIDDEN',
    );
  }
}

export async function hasBlockBetween(userAInput, userBInput) {
  const idA = toIdString(userAInput);
  const idB = toIdString(userBInput);
  if (!idA || !idB) return false;
  return Boolean(
    await Block.exists({
      $or: [
        { blocker: idA, blocked: idB },
        { blocker: idB, blocked: idA },
      ],
    }),
  );
}

/**
 * Returns the set of user IDs allowed to view or receive presence updates for `userId`:
 * - Accepted, unblocked connections
 * - Fellow members of active study rooms
 */
export async function getAuthorizedPresencePeerIds(userIdInput) {
  const userId = toIdString(userIdInput);
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    return new Set();
  }

  const [connections, blocks, rooms] = await Promise.all([
    Connection.find({
      $or: [{ requester: userId }, { recipient: userId }],
      status: 'accepted',
    })
      .select('requester recipient')
      .lean(),
    Block.find({
      $or: [{ blocker: userId }, { blocked: userId }],
    })
      .select('blocker blocked')
      .lean(),
    Room.find({
      'members.user': userId,
      status: 'active',
    })
      .select('members.user')
      .lean(),
  ]);

  const blockedSet = new Set();
  for (const b of blocks) {
    const blockerId = b.blocker.toString();
    const blockedId = b.blocked.toString();
    if (blockerId !== userId) blockedSet.add(blockerId);
    if (blockedId !== userId) blockedSet.add(blockedId);
  }

  const allowed = new Set();
  for (const conn of connections) {
    const otherId =
      conn.requester.toString() === userId
        ? conn.recipient.toString()
        : conn.requester.toString();
    if (!blockedSet.has(otherId)) {
      allowed.add(otherId);
    }
  }

  for (const room of rooms) {
    for (const member of room.members || []) {
      const mId = toIdString(member.user);
      if (mId && mId !== userId && !blockedSet.has(mId)) {
        allowed.add(mId);
      }
    }
  }

  return allowed;
}
