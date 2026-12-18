import Block from '../models/Block.js';
import Connection from '../models/Connection.js';
import Room from '../models/Room.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import {
  emitConnectionEnded,
  emitRoomRemoved,
  emitToRoom,
  emitToUser,
} from './chat/realtime.js';
import { cancelFutureSessionsOnConnectionEnded } from './sessionService.js';

export async function blockUser(blockerId, targetUserId) {
  if (blockerId.toString() === targetUserId.toString()) {
    throw new AppError(
      'You cannot block your own account.',
      422,
      'CANNOT_BLOCK_SELF',
    );
  }

  const targetExists = await User.exists({ _id: targetUserId });
  if (!targetExists) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  await Block.updateOne(
    { blocker: blockerId, blocked: targetUserId },
    { $setOnInsert: { blocker: blockerId, blocked: targetUserId } },
    { upsert: true },
  );

  const now = new Date();
  const betweenFilter = {
    $or: [
      { requester: blockerId, recipient: targetUserId },
      { requester: targetUserId, recipient: blockerId },
    ],
  };

  const affectedRooms = await Room.find({
    owner: blockerId,
    status: 'active',
    linkedProject: null,
    'members.user': targetUserId,
  }).lean();

  await Promise.all([
    Connection.updateMany(
      { ...betweenFilter, status: 'pending' },
      { $set: { status: 'cancelled', respondedAt: now } },
    ),
    Connection.deleteMany({ ...betweenFilter, status: 'accepted' }),
    affectedRooms.length > 0
      ? Room.updateMany(
          {
            _id: { $in: affectedRooms.map((r) => r._id) },
          },
          { $pull: { members: { user: targetUserId } } },
        )
      : Promise.resolve(),
  ]);

  const targetIdStr = targetUserId.toString();
  for (const room of affectedRooms) {
    const roomIdStr = room._id.toString();
    await emitRoomRemoved(roomIdStr, [targetIdStr], 'blocked');

    const remainingMembers = (room.members || []).filter(
      (m) => m.user.toString() !== targetIdStr,
    );
    const updatePayload = {
      roomId: roomIdStr,
      name: room.name,
      topic: room.topic || '',
      tags: Array.isArray(room.tags) ? [...room.tags] : [],
      visibility: room.visibility,
      owner: room.owner.toString(),
      memberCount: remainingMembers.length,
      maxMembers: room.maxMembers,
      status: room.status,
      lastMessageAt: room.lastMessageAt || null,
    };
    emitToRoom(roomIdStr, 'room:updated', updatePayload);
    for (const m of remainingMembers) {
      emitToUser(m.user.toString(), 'room:updated', updatePayload);
    }
  }

  try {
    await cancelFutureSessionsOnConnectionEnded(blockerId, targetUserId, {
      reason: 'connection ended',
    });
  } catch {
    // Non-fatal: block must still succeed
  }

  emitConnectionEnded(blockerId, targetUserId, 'blocked');

  return {
    blocked: true,
    userId: targetIdStr,
  };
}

export async function unblockUser(blockerId, targetUserId) {
  await Block.deleteOne({ blocker: blockerId, blocked: targetUserId });
  return {
    unblocked: true,
    userId: targetUserId.toString(),
  };
}

export async function listBlockedUsers(blockerId) {
  const blocks = await Block.find({ blocker: blockerId })
    .sort({ createdAt: -1 })
    .populate('blocked', '_id name profile.avatar.url')
    .lean();

  const blockedUsers = blocks
    .filter((entry) => entry.blocked)
    .map((entry) => ({
      id: entry.blocked._id.toString(),
      name: entry.blocked.name,
      avatar: {
        url: entry.blocked.profile?.avatar?.url || '',
      },
      blockedAt: entry.createdAt,
    }));

  return { blockedUsers };
}
