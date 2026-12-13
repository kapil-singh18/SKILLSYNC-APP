import Block from '../models/Block.js';
import Connection from '../models/Connection.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';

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

  await Promise.all([
    Connection.updateMany(
      { ...betweenFilter, status: 'pending' },
      { $set: { status: 'cancelled', respondedAt: now } },
    ),
    Connection.deleteMany({ ...betweenFilter, status: 'accepted' }),
  ]);

  return {
    blocked: true,
    userId: targetUserId.toString(),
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
