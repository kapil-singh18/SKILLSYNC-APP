import crypto from 'crypto';
import mongoose from 'mongoose';
import {
  ROOM_BROWSE_DEFAULT_LIMIT,
  ROOM_BROWSE_MAX_LIMIT,
  ROOM_INVITE_CODE_LENGTH,
  ROOM_MAX_OWNED_PER_USER,
} from '../../config/chat.js';
import Block from '../../models/Block.js';
import Message from '../../models/Message.js';
import Room from '../../models/Room.js';
import User from '../../models/User.js';
import AppError from '../../utils/AppError.js';
import { dedupeStrings, escapeRegex } from '../../utils/sanitize.js';
import {
  assertCanAccessRoom,
  CHAT_USER_PROJECTION,
  formatChatUser,
  hasBlockBetween,
} from './access.js';
import { computeRoomUnreadCount } from './chatService.js';
import {
  emitRoomRemoved,
  emitToRoom,
  emitToUser,
  isUserOnline,
} from './realtime.js';
import { notify } from '../notifications/notify.js';

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateInviteCode(length = ROOM_INVITE_CODE_LENGTH) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return out;
}

const GENERIC_JOIN_CODE_ERROR_MESSAGE =
  'Unable to join room. The invite code may be invalid, expired, or the room is full.';

function assertNotLinkedProjectRoom(room) {
  if (room?.linkedProject) {
    throw new AppError(
      'This room is linked to a project and must be managed from the project page.',
      409,
      'LINKED_ROOM_LOCKED',
    );
  }
}

function clampProjectRoomName(title = '') {
  const cleaned = String(title || '').replace(/\s+/g, ' ').trim();
  const sliced = cleaned.slice(0, 60).trim();
  return sliced.length >= 2 ? sliced : 'Project Chat';
}

function formatRoomSummary(room, viewerIdStr, unreadCount = 0) {
  const ownerId = room.owner?._id
    ? room.owner._id.toString()
    : room.owner.toString();
  const isOwner = ownerId === viewerIdStr;
  const myMember = (room.members || []).find(
    (m) => (m.user?._id ? m.user._id.toString() : m.user.toString()) === viewerIdStr,
  );

  const summary = {
    id: room._id.toString(),
    name: room.name,
    topic: room.topic || '',
    tags: Array.isArray(room.tags) ? [...room.tags] : [],
    visibility: room.visibility,
    owner: ownerId,
    memberCount: Array.isArray(room.members) ? room.members.length : 0,
    maxMembers: room.maxMembers,
    status: room.status,
    linkedProject: room.linkedProject ? room.linkedProject.toString() : null,
    lastMessageAt: room.lastMessageAt || null,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    unreadCount,
    myRole: myMember?.role || (isOwner ? 'owner' : 'member'),
  };

  if (isOwner && room.visibility === 'private' && room.inviteCode) {
    summary.inviteCode = room.inviteCode;
  }

  return summary;
}

function formatRoomDetail(room, viewerIdStr) {
  const ownerId = room.owner?._id
    ? room.owner._id.toString()
    : room.owner.toString();
  const isOwner = ownerId === viewerIdStr;
  const myMember = (room.members || []).find(
    (m) => (m.user?._id ? m.user._id.toString() : m.user.toString()) === viewerIdStr,
  );

  const members = (room.members || [])
    .filter((m) => m.user)
    .map((m) => {
      const uid = m.user._id ? m.user._id.toString() : m.user.toString();
      return {
        user: {
          ...formatChatUser(m.user),
          online: isUserOnline(uid),
        },
        role: m.role,
        joinedAt: m.joinedAt,
      };
    });

  const detail = {
    id: room._id.toString(),
    name: room.name,
    topic: room.topic || '',
    tags: Array.isArray(room.tags) ? [...room.tags] : [],
    visibility: room.visibility,
    owner: ownerId,
    memberCount: members.length,
    maxMembers: room.maxMembers,
    status: room.status,
    linkedProject: room.linkedProject ? room.linkedProject.toString() : null,
    lastMessageAt: room.lastMessageAt || null,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    myRole: myMember?.role || (isOwner ? 'owner' : 'member'),
    members,
  };

  if (isOwner && room.visibility === 'private' && room.inviteCode) {
    detail.inviteCode = room.inviteCode;
  }

  return detail;
}

function formatPublicRoomUpdateEvent(room) {
  return {
    roomId: room._id.toString(),
    name: room.name,
    topic: room.topic || '',
    tags: Array.isArray(room.tags) ? [...room.tags] : [],
    visibility: room.visibility,
    owner: room.owner?._id ? room.owner._id.toString() : room.owner.toString(),
    memberCount: Array.isArray(room.members) ? room.members.length : 0,
    maxMembers: room.maxMembers,
    status: room.status,
    linkedProject: room.linkedProject ? room.linkedProject.toString() : null,
    lastMessageAt: room.lastMessageAt || null,
  };
}

function broadcastRoomUpdated(room) {
  const payload = formatPublicRoomUpdateEvent(room);
  emitToRoom(room._id.toString(), 'room:updated', payload);
  for (const m of room.members || []) {
    const uid = m.user?._id ? m.user._id.toString() : m.user.toString();
    emitToUser(uid, 'room:updated', payload);
  }
}

export async function listMyRooms(userId) {
  const userIdStr = userId.toString();
  const rooms = await Room.find({
    'members.user': userId,
    status: 'active',
  })
    .sort({ lastMessageAt: -1, updatedAt: -1 })
    .lean();

  const unreadCounts = await Promise.all(
    rooms.map((room) => computeRoomUnreadCount(room, userId)),
  );

  return {
    rooms: rooms.map((room, idx) =>
      formatRoomSummary(room, userIdStr, unreadCounts[idx]),
    ),
  };
}

export async function browsePublicRooms(
  viewerId,
  {
    q = '',
    tag = '',
    page = 1,
    limit = ROOM_BROWSE_DEFAULT_LIMIT,
  } = {},
) {
  const safeLimit = Math.min(
    ROOM_BROWSE_MAX_LIMIT,
    Math.max(1, Number(limit) || ROOM_BROWSE_DEFAULT_LIMIT),
  );
  const viewerIdStr = viewerId.toString();

  const blocks = await Block.find({
    $or: [{ blocker: viewerId }, { blocked: viewerId }],
  })
    .select('blocker blocked')
    .lean();

  const blockedOwnerIds = blocks.map((b) =>
    b.blocker.toString() === viewerIdStr ? b.blocked : b.blocker,
  );

  const filter = {
    visibility: 'public',
    status: 'active',
    ...(blockedOwnerIds.length > 0 ? { owner: { $nin: blockedOwnerIds } } : {}),
  };

  const trimmedQ = String(q || '').trim();
  if (trimmedQ) {
    const regex = new RegExp(escapeRegex(trimmedQ), 'i');
    filter.$or = [{ name: regex }, { topic: regex }, { tags: regex }];
  }

  const trimmedTag = String(tag || '').trim();
  if (trimmedTag) {
    filter.tags = new RegExp(`^${escapeRegex(trimmedTag)}$`, 'i');
  }

  const skip = (page - 1) * safeLimit;
  const [docs, total] = await Promise.all([
    Room.find(filter)
      .sort({ lastMessageAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .populate('owner', '_id name')
      .lean(),
    Room.countDocuments(filter),
  ]);

  return {
    rooms: docs.map((room) => ({
      id: room._id.toString(),
      name: room.name,
      topic: room.topic || '',
      tags: Array.isArray(room.tags) ? [...room.tags] : [],
      visibility: 'public',
      memberCount: Array.isArray(room.members) ? room.members.length : 0,
      maxMembers: room.maxMembers,
      ownerName: room.owner?.name || 'Member',
      lastMessageAt: room.lastMessageAt || null,
      isMember: (room.members || []).some(
        (m) => m.user.toString() === viewerIdStr,
      ),
    })),
    pagination: {
      page,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

export async function createRoom(
  user,
  { name, topic = '', tags = [], visibility = 'public', maxMembers = 25 },
) {
  const ownedCount = await Room.countDocuments({
    owner: user._id,
    status: 'active',
    linkedProject: null,
  });

  if (ownedCount >= ROOM_MAX_OWNED_PER_USER) {
    throw new AppError(
      `You can own at most ${ROOM_MAX_OWNED_PER_USER} active study rooms.`,
      429,
      'ROOM_OWNERSHIP_LIMIT',
    );
  }

  const cleanTags = dedupeStrings(tags).slice(0, 5);
  const now = new Date();

  let created = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const inviteCode = visibility === 'private' ? generateInviteCode() : undefined;
    // TODO(Module 8): Emit room-invite notification hook when private room invites are shared
    try {
      created = await Room.create({
        name,
        topic,
        tags: cleanTags,
        visibility,
        owner: user._id,
        members: [
          {
            user: user._id,
            role: 'owner',
            joinedAt: now,
            lastReadAt: now,
            lastReadMessageId: null,
          },
        ],
        maxMembers,
        ...(inviteCode ? { inviteCode } : {}),
        status: 'active',
        lastMessageAt: now,
      });
      break;
    } catch (err) {
      if (err?.code === 11000 && err?.keyPattern?.inviteCode && attempt < 4) {
        continue;
      }
      throw err;
    }
  }

  const populated = await Room.findById(created._id)
    .populate('members.user', CHAT_USER_PROJECTION)
    .lean();

  return {
    room: formatRoomDetail(populated, user._id.toString()),
  };
}

export async function getRoomDetail(user, roomId) {
  const room = await Room.findById(roomId)
    .populate('members.user', CHAT_USER_PROJECTION)
    .lean();

  assertCanAccessRoom(user, room);

  return {
    room: formatRoomDetail(room, user._id.toString()),
  };
}

export async function joinPublicRoom(user, roomId) {
  const existing = await Room.findById(roomId).lean();
  if (!existing || existing.status !== 'active') {
    throw new AppError('Study room not found.', 404, 'ROOM_NOT_FOUND');
  }

  assertNotLinkedProjectRoom(existing);

  if (existing.visibility !== 'public') {
    throw new AppError(
      'This study room is private. Join using an invite code.',
      403,
      'ROOM_PRIVATE',
    );
  }

  const blocked = await hasBlockBetween(user._id, existing.owner);
  if (blocked) {
    throw new AppError(
      'You cannot join this study room.',
      403,
      'USER_BLOCKED',
    );
  }

  const alreadyMember = (existing.members || []).some(
    (m) => m.user.toString() === user._id.toString(),
  );
  if (alreadyMember) {
    const populated = await Room.findById(roomId)
      .populate('members.user', CHAT_USER_PROJECTION)
      .lean();
    return {
      room: formatRoomDetail(populated, user._id.toString()),
    };
  }

  const latestMsg = await Message.findOne({ room: existing._id })
    .sort({ _id: -1 })
    .select('_id')
    .lean();

  const now = new Date();
  const updated = await Room.findOneAndUpdate(
    {
      _id: existing._id,
      status: 'active',
      visibility: 'public',
      'members.user': { $ne: user._id },
      $expr: { $lt: [{ $size: '$members' }, '$maxMembers'] },
    },
    {
      $push: {
        members: {
          user: user._id,
          role: 'member',
          joinedAt: now,
          lastReadAt: now,
          lastReadMessageId: latestMsg?._id || null,
        },
      },
    },
    { new: true },
  )
    .populate('members.user', CHAT_USER_PROJECTION)
    .lean();

  if (!updated) {
    const check = await Room.findById(roomId).lean();
    if (!check || check.status !== 'active') {
      throw new AppError('Study room not found.', 404, 'ROOM_NOT_FOUND');
    }
    if ((check.members || []).some((m) => m.user.toString() === user._id.toString())) {
      const populated = await Room.findById(roomId)
        .populate('members.user', CHAT_USER_PROJECTION)
        .lean();
      return { room: formatRoomDetail(populated, user._id.toString()) };
    }
    throw new AppError(
      'This study room has reached its member capacity.',
      409,
      'ROOM_FULL',
    );
  }

  broadcastRoomUpdated(updated);

  return {
    room: formatRoomDetail(updated, user._id.toString()),
  };
}

export async function joinRoomByCode(user, rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  const existing = await Room.findOne({
    inviteCode: code,
    visibility: 'private',
    status: 'active',
  }).lean();

  if (!existing || existing.linkedProject) {
    throw new AppError(GENERIC_JOIN_CODE_ERROR_MESSAGE, 400, 'JOIN_FAILED');
  }

  const blocked = await hasBlockBetween(user._id, existing.owner);
  if (blocked) {
    throw new AppError(GENERIC_JOIN_CODE_ERROR_MESSAGE, 400, 'JOIN_FAILED');
  }

  const alreadyMember = (existing.members || []).some(
    (m) => m.user.toString() === user._id.toString(),
  );
  if (alreadyMember) {
    const populated = await Room.findById(existing._id)
      .populate('members.user', CHAT_USER_PROJECTION)
      .lean();
    return {
      room: formatRoomDetail(populated, user._id.toString()),
    };
  }

  const latestMsg = await Message.findOne({ room: existing._id })
    .sort({ _id: -1 })
    .select('_id')
    .lean();

  const now = new Date();
  const updated = await Room.findOneAndUpdate(
    {
      _id: existing._id,
      status: 'active',
      visibility: 'private',
      'members.user': { $ne: user._id },
      $expr: { $lt: [{ $size: '$members' }, '$maxMembers'] },
    },
    {
      $push: {
        members: {
          user: user._id,
          role: 'member',
          joinedAt: now,
          lastReadAt: now,
          lastReadMessageId: latestMsg?._id || null,
        },
      },
    },
    { new: true },
  )
    .populate('members.user', CHAT_USER_PROJECTION)
    .lean();

  if (!updated) {
    throw new AppError(GENERIC_JOIN_CODE_ERROR_MESSAGE, 400, 'JOIN_FAILED');
  }

  broadcastRoomUpdated(updated);

  return {
    room: formatRoomDetail(updated, user._id.toString()),
  };
}

export async function leaveRoom(user, roomId) {
  const userIdStr = user._id.toString();
  const room = await Room.findById(roomId);
  assertCanAccessRoom(user, room);
  assertNotLinkedProjectRoom(room);

  if (room.owner.toString() === userIdStr) {
    throw new AppError(
      'Transfer room ownership to another member or archive the room before leaving.',
      409,
      'OWNER_MUST_TRANSFER',
    );
  }

  room.members = room.members.filter((m) => m.user.toString() !== userIdStr);
  await room.save();

  await emitRoomRemoved(roomId, [userIdStr], 'left');
  broadcastRoomUpdated(room);

  return {
    left: true,
    roomId: room._id.toString(),
  };
}

export async function transferRoomOwnership(user, roomId, targetUserId) {
  const userIdStr = user._id.toString();
  const room = await Room.findById(roomId);
  assertCanAccessRoom(user, room);
  assertNotLinkedProjectRoom(room);

  if (room.owner.toString() !== userIdStr) {
    throw new AppError(
      'Only the room owner can transfer ownership.',
      403,
      'FORBIDDEN',
    );
  }

  if (targetUserId === userIdStr) {
    throw new AppError(
      'You already own this room.',
      422,
      'CANNOT_TRANSFER_SELF',
    );
  }

  const targetMember = room.members.find(
    (m) => m.user.toString() === targetUserId,
  );
  if (!targetMember) {
    throw new AppError(
      'Target user must already be a member of the room.',
      422,
      'TARGET_NOT_MEMBER',
    );
  }

  const targetUser = await User.findById(targetUserId)
    .select('isActive emailVerified')
    .lean();
  if (!targetUser || !targetUser.isActive || !targetUser.emailVerified) {
    throw new AppError('Target user is unavailable.', 404, 'USER_NOT_FOUND');
  }

  const targetOwnedCount = await Room.countDocuments({
    owner: targetUserId,
    status: 'active',
    linkedProject: null,
  });
  if (targetOwnedCount >= ROOM_MAX_OWNED_PER_USER) {
    throw new AppError(
      'That member has reached the maximum number of owned rooms.',
      429,
      'TARGET_OWNERSHIP_LIMIT',
    );
  }

  room.owner = new mongoose.Types.ObjectId(targetUserId);
  for (const m of room.members) {
    m.role = m.user.toString() === targetUserId ? 'owner' : 'member';
  }
  await room.save();

  const populated = await Room.findById(room._id)
    .populate('members.user', CHAT_USER_PROJECTION)
    .lean();

  broadcastRoomUpdated(populated);

  return {
    room: formatRoomDetail(populated, userIdStr),
  };
}

export async function updateRoom(user, roomId, updates) {
  const userIdStr = user._id.toString();
  const room = await Room.findById(roomId);
  assertCanAccessRoom(user, room);
  assertNotLinkedProjectRoom(room);

  if (room.owner.toString() !== userIdStr) {
    throw new AppError(
      'Only the room owner can update room settings.',
      403,
      'FORBIDDEN',
    );
  }

  if (
    updates.maxMembers !== undefined &&
    updates.maxMembers < room.members.length
  ) {
    throw new AppError(
      `Maximum members cannot be lower than the current member count (${room.members.length}).`,
      422,
      'MAX_MEMBERS_TOO_LOW',
    );
  }

  if (updates.name !== undefined) room.name = updates.name;
  if (updates.topic !== undefined) room.topic = updates.topic;
  if (updates.tags !== undefined) {
    room.tags = dedupeStrings(updates.tags).slice(0, 5);
  }
  if (updates.maxMembers !== undefined) room.maxMembers = updates.maxMembers;

  if (updates.visibility !== undefined && updates.visibility !== room.visibility) {
    room.visibility = updates.visibility;
    if (updates.visibility === 'private') {
      room.inviteCode = generateInviteCode();
    } else {
      room.inviteCode = undefined;
    }
  }

  await room.save();

  const populated = await Room.findById(room._id)
    .populate('members.user', CHAT_USER_PROJECTION)
    .lean();

  broadcastRoomUpdated(populated);

  return {
    room: formatRoomDetail(populated, userIdStr),
  };
}

export async function regenerateRoomInviteCode(user, roomId) {
  const userIdStr = user._id.toString();
  const room = await Room.findById(roomId);
  assertCanAccessRoom(user, room);
  assertNotLinkedProjectRoom(room);

  if (room.owner.toString() !== userIdStr) {
    throw new AppError(
      'Only the room owner can regenerate the invite code.',
      403,
      'FORBIDDEN',
    );
  }

  if (room.visibility !== 'private') {
    throw new AppError(
      'Only private rooms use invite codes.',
      422,
      'ROOM_NOT_PRIVATE',
    );
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    room.inviteCode = generateInviteCode();
    try {
      await room.save();
      break;
    } catch (err) {
      if (err?.code === 11000 && err?.keyPattern?.inviteCode && attempt < 4) {
        continue;
      }
      throw err;
    }
  }

  return {
    inviteCode: room.inviteCode,
  };
}

export async function removeRoomMember(user, roomId, targetUserId) {
  const userIdStr = user._id.toString();
  const room = await Room.findById(roomId);
  assertCanAccessRoom(user, room);
  assertNotLinkedProjectRoom(room);

  if (room.owner.toString() !== userIdStr) {
    throw new AppError(
      'Only the room owner can remove members.',
      403,
      'FORBIDDEN',
    );
  }

  if (targetUserId === userIdStr) {
    throw new AppError(
      'You cannot remove yourself from a room you own.',
      422,
      'CANNOT_REMOVE_SELF',
    );
  }

  const exists = room.members.some((m) => m.user.toString() === targetUserId);
  if (!exists) {
    throw new AppError('Member not found in this room.', 404, 'MEMBER_NOT_FOUND');
  }

  room.members = room.members.filter((m) => m.user.toString() !== targetUserId);
  await room.save();

  await emitRoomRemoved(room._id.toString(), [targetUserId], 'removed');
  broadcastRoomUpdated(room);

  await notify({
    type: 'room_member_removed',
    userId: targetUserId,
    actor: user._id,
    data: {
      roomId: room._id.toString(),
      roomName: room.name,
    },
  });

  return {
    removed: true,
    roomId: room._id.toString(),
    userId: targetUserId,
  };
}

export async function archiveRoom(user, roomId) {
  const userIdStr = user._id.toString();
  const room = await Room.findById(roomId);
  assertCanAccessRoom(user, room);
  assertNotLinkedProjectRoom(room);

  if (room.owner.toString() !== userIdStr) {
    throw new AppError(
      'Only the room owner can archive the room.',
      403,
      'FORBIDDEN',
    );
  }

  const memberIds = room.members.map((m) => m.user.toString());
  room.status = 'archived';
  room.inviteCode = undefined;
  await room.save();

  await emitRoomRemoved(room._id.toString(), memberIds, 'archived');

  return {
    archived: true,
    roomId: room._id.toString(),
  };
}

// --- Module 9 Linked Project Room Sync Helpers ---

export async function createLinkedProjectRoom({
  projectId,
  title,
  ownerId,
  maxMembers = 8,
}) {
  const now = new Date();
  const room = await Room.create({
    name: clampProjectRoomName(title),
    topic: 'Project team chat',
    tags: [],
    visibility: 'private',
    owner: ownerId,
    members: [
      {
        user: ownerId,
        role: 'owner',
        joinedAt: now,
        lastReadAt: now,
        lastReadMessageId: null,
      },
    ],
    maxMembers: Math.min(50, Math.max(2, Number(maxMembers) || 8)),
    status: 'active',
    lastMessageAt: now,
    linkedProject: projectId,
  });

  return room;
}

export async function syncLinkedRoomMemberAdded(roomId, userId) {
  if (!roomId || !userId) return;
  const userIdStr = userId.toString();
  const latestMsg = await Message.findOne({ room: roomId })
    .sort({ _id: -1 })
    .select('_id')
    .lean();

  const now = new Date();
  const updated = await Room.findOneAndUpdate(
    {
      _id: roomId,
      'members.user': { $ne: userId },
    },
    {
      $push: {
        members: {
          user: userId,
          role: 'member',
          joinedAt: now,
          lastReadAt: now,
          lastReadMessageId: latestMsg?._id || null,
        },
      },
    },
    { returnDocument: 'after' },
  ).lean();

  if (updated) {
    broadcastRoomUpdated(updated);
  } else {
    const existing = await Room.findById(roomId).lean();
    if (existing) broadcastRoomUpdated(existing);
  }
  emitToUser(userIdStr, 'room:updated', {
    roomId: roomId.toString(),
    linkedProjectAdded: true,
  });
}

export async function syncLinkedRoomMemberRemoved(
  roomId,
  userId,
  reason = 'removed',
) {
  if (!roomId || !userId) return;
  const userIdStr = userId.toString();
  const updated = await Room.findOneAndUpdate(
    { _id: roomId },
    { $pull: { members: { user: userId } } },
    { returnDocument: 'after' },
  ).lean();

  await emitRoomRemoved(roomId.toString(), [userIdStr], reason);
  if (updated) {
    broadcastRoomUpdated(updated);
  }
}

export async function syncLinkedRoomOwnerTransferred(roomId, newOwnerId) {
  if (!roomId || !newOwnerId) return;
  const newOwnerStr = newOwnerId.toString();
  const room = await Room.findById(roomId);
  if (!room) return;

  room.owner = new mongoose.Types.ObjectId(newOwnerStr);
  for (const m of room.members) {
    m.role = m.user.toString() === newOwnerStr ? 'owner' : 'member';
  }
  await room.save();
  broadcastRoomUpdated(room);
}

export async function syncLinkedRoomMetadata(roomId, { title, maxMembers } = {}) {
  if (!roomId) return;
  const set = {};
  if (title !== undefined) {
    set.name = clampProjectRoomName(title);
  }
  if (maxMembers !== undefined) {
    set.maxMembers = Math.min(50, Math.max(2, Number(maxMembers) || 8));
  }
  if (Object.keys(set).length === 0) return;

  const updated = await Room.findByIdAndUpdate(
    roomId,
    { $set: set },
    { returnDocument: 'after' },
  ).lean();
  if (updated) {
    broadcastRoomUpdated(updated);
  }
}

export async function syncLinkedRoomStatus(roomId, status) {
  if (!roomId) return;
  if (status === 'archived') {
    const room = await Room.findById(roomId);
    if (!room) return;
    const memberIds = room.members.map((m) => m.user.toString());
    room.status = 'archived';
    room.inviteCode = undefined;
    await room.save();
    await emitRoomRemoved(room._id.toString(), memberIds, 'archived');
    return;
  }

  if (status === 'active') {
    const updated = await Room.findByIdAndUpdate(
      roomId,
      { $set: { status: 'active' } },
      { returnDocument: 'after' },
    ).lean();
    if (updated) {
      broadcastRoomUpdated(updated);
    }
  }
}
