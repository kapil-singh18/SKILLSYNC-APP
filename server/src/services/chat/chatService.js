import mongoose from 'mongoose';
import {
  CHAT_LAST_MESSAGE_PREVIEW_LENGTH,
  CHAT_MESSAGES_DEFAULT_LIMIT,
  CHAT_MESSAGES_MAX_LIMIT,
  PRESENCE_MAX_IDS,
} from '../../config/chat.js';
import Block from '../../models/Block.js';
import Connection from '../../models/Connection.js';
import Conversation from '../../models/Conversation.js';
import Message from '../../models/Message.js';
import Room from '../../models/Room.js';
import AppError from '../../utils/AppError.js';
import {
  buildPlainMessagePreview,
  sanitizePlainMessageText,
} from '../../utils/sanitize.js';
import {
  assertCanAccessRoom,
  assertCanMessageUser,
  canMessageUser,
  CHAT_USER_PROJECTION,
  formatChatUser,
  getAuthorizedPresencePeerIds,
} from './access.js';
import {
  emitToRoom,
  emitToUser,
  isUserOnline,
} from './realtime.js';

export function formatMessage(doc) {
  if (!doc) return null;
  const sender =
    doc.sender && typeof doc.sender === 'object' && doc.sender._id
      ? formatChatUser(doc.sender)
      : { id: doc.sender ? doc.sender.toString() : '' };

  const base = {
    id: doc._id.toString(),
    conversationId: doc.conversation ? doc.conversation.toString() : null,
    roomId: doc.room ? doc.room.toString() : null,
    sender,
    createdAt: doc.createdAt,
  };

  if (doc.deletedAt) {
    return {
      ...base,
      deleted: true,
      deletedAt: doc.deletedAt,
    };
  }

  return {
    ...base,
    deleted: false,
    text: doc.text,
    clientId: doc.clientId || null,
  };
}

function getReadEntry(reads = [], userIdStr) {
  return (reads || []).find((r) => r.user?.toString() === userIdStr) || null;
}

async function computeDmUnreadCount(conv, userId) {
  const userIdStr = userId.toString();
  const read = getReadEntry(conv.reads, userIdStr);
  const query = {
    conversation: conv._id,
    sender: { $ne: userId },
    deletedAt: null,
  };
  if (read?.lastReadMessageId) {
    query._id = { $gt: read.lastReadMessageId };
  } else if (read?.lastReadAt) {
    query.createdAt = { $gt: read.lastReadAt };
  }
  return Message.countDocuments(query);
}

export async function computeRoomUnreadCount(room, userId) {
  const userIdStr = userId.toString();
  const member = (room.members || []).find(
    (m) => m.user?.toString() === userIdStr,
  );
  if (!member) return 0;

  const query = {
    room: room._id,
    sender: { $ne: userId },
    deletedAt: null,
  };
  if (member.lastReadMessageId) {
    query._id = { $gt: member.lastReadMessageId };
  } else if (member.lastReadAt) {
    query.createdAt = { $gt: member.lastReadAt };
  } else if (member.joinedAt) {
    query.createdAt = { $gt: member.joinedAt };
  }
  return Message.countDocuments(query);
}

function formatConversationSummary(conv, viewerIdStr, unreadCount = 0) {
  const otherDoc = (conv.participants || []).find(
    (p) => (p._id ? p._id.toString() : p.toString()) !== viewerIdStr,
  );
  const otherIdStr = otherDoc?._id
    ? otherDoc._id.toString()
    : otherDoc?.toString() || '';
  const otherReadEntry = getReadEntry(conv.reads, otherIdStr);
  const myReadEntry = getReadEntry(conv.reads, viewerIdStr);

  return {
    id: conv._id.toString(),
    otherUser:
      otherDoc && typeof otherDoc === 'object' && otherDoc._id
        ? {
            ...formatChatUser(otherDoc),
            online: isUserOnline(otherIdStr),
          }
        : { id: otherIdStr, online: isUserOnline(otherIdStr) },
    lastMessage: conv.lastMessage?.createdAt
      ? {
          text: conv.lastMessage.text || '',
          senderId: conv.lastMessage.sender
            ? conv.lastMessage.sender.toString()
            : null,
          createdAt: conv.lastMessage.createdAt,
        }
      : null,
    lastMessageAt: conv.lastMessageAt || null,
    unreadCount,
    myRead: myReadEntry
      ? {
          lastReadAt: myReadEntry.lastReadAt || null,
          lastReadMessageId: myReadEntry.lastReadMessageId
            ? myReadEntry.lastReadMessageId.toString()
            : null,
        }
      : null,
    otherRead: otherReadEntry
      ? {
          lastReadAt: otherReadEntry.lastReadAt || null,
          lastReadMessageId: otherReadEntry.lastReadMessageId
            ? otherReadEntry.lastReadMessageId.toString()
            : null,
        }
      : null,
    createdAt: conv.createdAt,
    updatedAt: conv.updatedAt,
  };
}

export async function listConversations(viewerId) {
  const viewerIdStr = viewerId.toString();

  const [conversations, acceptedConnections, blocks] = await Promise.all([
    Conversation.find({ participants: viewerId })
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .populate('participants', CHAT_USER_PROJECTION)
      .lean(),
    Connection.find({
      $or: [{ requester: viewerId }, { recipient: viewerId }],
      status: 'accepted',
    })
      .select('requester recipient')
      .lean(),
    Block.find({
      $or: [{ blocker: viewerId }, { blocked: viewerId }],
    })
      .select('blocker blocked')
      .lean(),
  ]);

  const blockedSet = new Set();
  for (const b of blocks) {
    const a = b.blocker.toString();
    const c = b.blocked.toString();
    if (a !== viewerIdStr) blockedSet.add(a);
    if (c !== viewerIdStr) blockedSet.add(c);
  }

  const connectedSet = new Set();
  for (const conn of acceptedConnections) {
    const a = conn.requester.toString();
    const b = conn.recipient.toString();
    const other = a === viewerIdStr ? b : a;
    if (!blockedSet.has(other)) {
      connectedSet.add(other);
    }
  }

  const visible = conversations.filter((conv) => {
    const other = (conv.participants || []).find(
      (p) => (p._id ? p._id.toString() : p.toString()) !== viewerIdStr,
    );
    if (!other || !other._id) return false;
    if (other.isActive !== true || other.emailVerified !== true || other.role === 'admin') {
      return false;
    }
    return connectedSet.has(other._id.toString());
  });

  const unreadCounts = await Promise.all(
    visible.map((conv) => computeDmUnreadCount(conv, viewerId)),
  );

  return {
    conversations: visible.map((conv, idx) =>
      formatConversationSummary(conv, viewerIdStr, unreadCounts[idx]),
    ),
  };
}

async function findOrCreateConversationDoc(userAId, userBId) {
  const sorted = [userAId.toString(), userBId.toString()]
    .sort()
    .map((id) => new mongoose.Types.ObjectId(id));

  let conv = await Conversation.findOne({
    'participants.0': sorted[0],
    'participants.1': sorted[1],
  });

  if (!conv) {
    try {
      const now = new Date();
      conv = await Conversation.create({
        participants: sorted,
        reads: [
          { user: sorted[0], lastReadAt: now, lastReadMessageId: null },
          { user: sorted[1], lastReadAt: now, lastReadMessageId: null },
        ],
      });
    } catch (err) {
      if (err?.code === 11000) {
        conv = await Conversation.findOne({
          'participants.0': sorted[0],
          'participants.1': sorted[1],
        });
      } else {
        throw err;
      }
    }
  }

  return conv;
}

export async function getOrCreateConversation(viewerId, targetUserId) {
  await assertCanMessageUser(viewerId, targetUserId);
  const conv = await findOrCreateConversationDoc(viewerId, targetUserId);
  const populated = await Conversation.findById(conv._id)
    .populate('participants', CHAT_USER_PROJECTION)
    .lean();
  const unreadCount = await computeDmUnreadCount(populated, viewerId);

  return {
    conversation: formatConversationSummary(
      populated,
      viewerId.toString(),
      unreadCount,
    ),
  };
}

export async function getDmMessages(
  viewerId,
  targetUserId,
  { before, limit = CHAT_MESSAGES_DEFAULT_LIMIT } = {},
) {
  await assertCanMessageUser(viewerId, targetUserId);
  const safeLimit = Math.min(
    CHAT_MESSAGES_MAX_LIMIT,
    Math.max(1, Number(limit) || CHAT_MESSAGES_DEFAULT_LIMIT),
  );

  const sorted = [viewerId.toString(), targetUserId.toString()].sort();
  const conv = await Conversation.findOne({
    'participants.0': sorted[0],
    'participants.1': sorted[1],
  }).lean();

  if (!conv) {
    return {
      conversationId: null,
      messages: [],
      hasMore: false,
      nextCursor: null,
      otherRead: null,
    };
  }

  const filter = { conversation: conv._id };
  if (before) {
    filter._id = { $lt: new mongoose.Types.ObjectId(before) };
  }

  const docs = await Message.find(filter)
    .sort({ _id: -1 })
    .limit(safeLimit + 1)
    .populate('sender', CHAT_USER_PROJECTION)
    .lean();

  const hasMore = docs.length > safeLimit;
  const pageDocs = hasMore ? docs.slice(0, safeLimit) : docs;
  const nextCursor = hasMore
    ? pageDocs[pageDocs.length - 1]._id.toString()
    : null;

  const otherRead = getReadEntry(conv.reads, targetUserId.toString());

  return {
    conversationId: conv._id.toString(),
    messages: pageDocs.map(formatMessage),
    hasMore,
    nextCursor,
    otherRead: otherRead
      ? {
          lastReadAt: otherRead.lastReadAt || null,
          lastReadMessageId: otherRead.lastReadMessageId
            ? otherRead.lastReadMessageId.toString()
            : null,
        }
      : null,
  };
}

export async function getRoomMessages(
  user,
  roomId,
  { before, limit = CHAT_MESSAGES_DEFAULT_LIMIT } = {},
) {
  const room = await Room.findById(roomId).lean();
  assertCanAccessRoom(user, room);

  const safeLimit = Math.min(
    CHAT_MESSAGES_MAX_LIMIT,
    Math.max(1, Number(limit) || CHAT_MESSAGES_DEFAULT_LIMIT),
  );

  const filter = { room: room._id };
  if (before) {
    filter._id = { $lt: new mongoose.Types.ObjectId(before) };
  }

  const docs = await Message.find(filter)
    .sort({ _id: -1 })
    .limit(safeLimit + 1)
    .populate('sender', CHAT_USER_PROJECTION)
    .lean();

  const hasMore = docs.length > safeLimit;
  const pageDocs = hasMore ? docs.slice(0, safeLimit) : docs;
  const nextCursor = hasMore
    ? pageDocs[pageDocs.length - 1]._id.toString()
    : null;

  return {
    roomId: room._id.toString(),
    messages: pageDocs.map(formatMessage),
    hasMore,
    nextCursor,
  };
}

function advanceConversationReadPointer(conv, userId, lastReadAt, lastReadMessageId) {
  const userIdStr = userId.toString();
  const idx = (conv.reads || []).findIndex(
    (r) => r.user?.toString() === userIdStr,
  );
  const nextAt = lastReadAt || new Date();
  const nextMsgId = lastReadMessageId || null;

  if (idx === -1) {
    conv.reads.push({
      user: userId,
      lastReadAt: nextAt,
      lastReadMessageId: nextMsgId,
    });
    return;
  }

  const curr = conv.reads[idx];
  if (
    nextMsgId &&
    (!curr.lastReadMessageId ||
      nextMsgId.toString() > curr.lastReadMessageId.toString())
  ) {
    curr.lastReadMessageId = nextMsgId;
  }
  if (!curr.lastReadAt || nextAt > curr.lastReadAt) {
    curr.lastReadAt = nextAt;
  }
}

export async function sendDirectMessage(
  senderUser,
  { toUserId, text, clientId },
) {
  await assertCanMessageUser(senderUser._id, toUserId);

  const cleanText = sanitizePlainMessageText(text);
  if (!cleanText || cleanText.length < 1 || cleanText.length > 2000) {
    throw new AppError(
      'Message text must be between 1 and 2000 characters.',
      422,
      'VALIDATION_ERROR',
    );
  }

  const conv = await findOrCreateConversationDoc(senderUser._id, toUserId);

  const existing = await Message.findOne({
    sender: senderUser._id,
    clientId,
  })
    .populate('sender', CHAT_USER_PROJECTION)
    .lean();

  if (existing) {
    if (
      !existing.conversation ||
      existing.conversation.toString() !== conv._id.toString()
    ) {
      throw new AppError(
        'Duplicate client message identifier.',
        409,
        'DUPLICATE_CLIENT_ID',
      );
    }
    return {
      conversationId: conv._id.toString(),
      message: formatMessage(existing),
      duplicate: true,
    };
  }

  let created;
  try {
    created = await Message.create({
      conversation: conv._id,
      sender: senderUser._id,
      text: cleanText,
      clientId,
    });
  } catch (err) {
    if (err?.code === 11000) {
      const raced = await Message.findOne({
        sender: senderUser._id,
        clientId,
      })
        .populate('sender', CHAT_USER_PROJECTION)
        .lean();
      if (raced) {
        return {
          conversationId: conv._id.toString(),
          message: formatMessage(raced),
          duplicate: true,
        };
      }
    }
    throw err;
  }

  const preview = buildPlainMessagePreview(
    cleanText,
    CHAT_LAST_MESSAGE_PREVIEW_LENGTH,
  );
  conv.lastMessage = {
    text: preview,
    sender: senderUser._id,
    createdAt: created.createdAt,
  };
  conv.lastMessageAt = created.createdAt;
  advanceConversationReadPointer(
    conv,
    senderUser._id,
    created.createdAt,
    created._id,
  );
  await conv.save();

  const populated = await Message.findById(created._id)
    .populate('sender', CHAT_USER_PROJECTION)
    .lean();

  // TODO(Module 8): Emit new-message notification hook for direct message recipient

  return {
    conversationId: conv._id.toString(),
    message: formatMessage(populated),
    duplicate: false,
  };
}

export async function sendRoomMessage(senderUser, { roomId, text, clientId }) {
  const room = await Room.findById(roomId);
  assertCanAccessRoom(senderUser, room);

  const cleanText = sanitizePlainMessageText(text);
  if (!cleanText || cleanText.length < 1 || cleanText.length > 2000) {
    throw new AppError(
      'Message text must be between 1 and 2000 characters.',
      422,
      'VALIDATION_ERROR',
    );
  }

  const existing = await Message.findOne({
    sender: senderUser._id,
    clientId,
  })
    .populate('sender', CHAT_USER_PROJECTION)
    .lean();

  if (existing) {
    if (!existing.room || existing.room.toString() !== room._id.toString()) {
      throw new AppError(
        'Duplicate client message identifier.',
        409,
        'DUPLICATE_CLIENT_ID',
      );
    }
    return {
      roomId: room._id.toString(),
      message: formatMessage(existing),
      memberIds: room.members.map((m) => m.user.toString()),
      duplicate: true,
    };
  }

  let created;
  try {
    created = await Message.create({
      room: room._id,
      sender: senderUser._id,
      text: cleanText,
      clientId,
    });
  } catch (err) {
    if (err?.code === 11000) {
      const raced = await Message.findOne({
        sender: senderUser._id,
        clientId,
      })
        .populate('sender', CHAT_USER_PROJECTION)
        .lean();
      if (raced) {
        return {
          roomId: room._id.toString(),
          message: formatMessage(raced),
          memberIds: room.members.map((m) => m.user.toString()),
          duplicate: true,
        };
      }
    }
    throw err;
  }

  const senderIdStr = senderUser._id.toString();
  room.lastMessageAt = created.createdAt;
  const senderMember = room.members.find(
    (m) => m.user.toString() === senderIdStr,
  );
  if (senderMember) {
    senderMember.lastReadAt = created.createdAt;
    senderMember.lastReadMessageId = created._id;
  }
  await room.save();

  const populated = await Message.findById(created._id)
    .populate('sender', CHAT_USER_PROJECTION)
    .lean();

  // TODO(Module 8): Emit new-message notification hook for study room members

  return {
    roomId: room._id.toString(),
    message: formatMessage(populated),
    memberIds: room.members.map((m) => m.user.toString()),
    lastMessageAt: created.createdAt,
    previewText: buildPlainMessagePreview(
      cleanText,
      CHAT_LAST_MESSAGE_PREVIEW_LENGTH,
    ),
    duplicate: false,
  };
}

export async function markAsRead(userId, { scope, targetId, lastMessageId }) {
  const userIdStr = userId.toString();

  if (scope === 'dm') {
    const conv = await Conversation.findOne({
      $or: [
        { _id: targetId, participants: userId },
        {
          'participants.0': [userIdStr, targetId].sort()[0],
          'participants.1': [userIdStr, targetId].sort()[1],
        },
      ],
    });

    if (!conv) {
      await assertCanMessageUser(userId, targetId);
      return {
        scope: 'dm',
        conversationId: null,
        userId: userIdStr,
        otherUserId: targetId,
        lastReadAt: new Date(),
        lastReadMessageId: null,
      };
    }

    const otherId = conv.participants
      .find((p) => p.toString() !== userIdStr)
      ?.toString();
    await assertCanMessageUser(userId, otherId);

    let targetMsg;
    if (lastMessageId) {
      targetMsg = await Message.findOne({
        _id: lastMessageId,
        conversation: conv._id,
      })
        .select('_id createdAt')
        .lean();
    } else {
      targetMsg = await Message.findOne({ conversation: conv._id })
        .sort({ _id: -1 })
        .select('_id createdAt')
        .lean();
    }

    const readAt = targetMsg?.createdAt || new Date();
    const readMsgId = targetMsg?._id || null;
    advanceConversationReadPointer(conv, userId, readAt, readMsgId);
    await conv.save();

    const updated = getReadEntry(conv.reads, userIdStr);
    const payload = {
      scope: 'dm',
      conversationId: conv._id.toString(),
      userId: userIdStr,
      otherUserId: otherId,
      lastReadAt: updated?.lastReadAt || readAt,
      lastReadMessageId: updated?.lastReadMessageId
        ? updated.lastReadMessageId.toString()
        : null,
    };

    emitToUser(otherId, 'read:update', payload);
    emitToUser(userIdStr, 'read:update', payload);

    return payload;
  }

  const room = await Room.findById(targetId);
  assertCanAccessRoom(userId, room);

  let targetMsg;
  if (lastMessageId) {
    targetMsg = await Message.findOne({
      _id: lastMessageId,
      room: room._id,
    })
      .select('_id createdAt')
      .lean();
  } else {
    targetMsg = await Message.findOne({ room: room._id })
      .sort({ _id: -1 })
      .select('_id createdAt')
      .lean();
  }

  const readAt = targetMsg?.createdAt || new Date();
  const readMsgId = targetMsg?._id || null;
  const member = room.members.find((m) => m.user.toString() === userIdStr);
  if (member) {
    if (
      readMsgId &&
      (!member.lastReadMessageId ||
        readMsgId.toString() > member.lastReadMessageId.toString())
    ) {
      member.lastReadMessageId = readMsgId;
    }
    if (!member.lastReadAt || readAt > member.lastReadAt) {
      member.lastReadAt = readAt;
    }
    await room.save();
  }

  const payload = {
    scope: 'room',
    roomId: room._id.toString(),
    userId: userIdStr,
    lastReadAt: member?.lastReadAt || readAt,
    lastReadMessageId: member?.lastReadMessageId
      ? member.lastReadMessageId.toString()
      : null,
  };

  emitToUser(userIdStr, 'read:update', payload);
  return payload;
}

export async function deleteMessage(user, messageId) {
  const userIdStr = user._id.toString();
  const message = await Message.findById(messageId);

  if (!message) {
    throw new AppError('Message not found.', 404, 'MESSAGE_NOT_FOUND');
  }

  let channelType = 'dm';
  let conversation = null;
  let room = null;

  if (message.conversation) {
    conversation = await Conversation.findById(message.conversation);
    if (
      !conversation ||
      !conversation.participants.some((p) => p.toString() === userIdStr)
    ) {
      throw new AppError('Message not found.', 404, 'MESSAGE_NOT_FOUND');
    }
    if (message.sender.toString() !== userIdStr) {
      throw new AppError(
        'You can only delete your own messages.',
        403,
        'FORBIDDEN',
      );
    }
  } else if (message.room) {
    channelType = 'room';
    room = await Room.findById(message.room).lean();
    assertCanAccessRoom(user, room);

    const isSender = message.sender.toString() === userIdStr;
    const isRoomOwner = room.owner.toString() === userIdStr;
    if (!isSender && !isRoomOwner) {
      throw new AppError(
        'Only the message author or room owner can delete this message.',
        403,
        'FORBIDDEN',
      );
    }
  }

  if (!message.deletedAt) {
    message.text = '';
    message.deletedAt = new Date();
    await message.save();

    if (conversation?.lastMessage?.createdAt) {
      const latestMsg = await Message.findOne({ conversation: conversation._id })
        .sort({ _id: -1 })
        .select('text sender createdAt deletedAt')
        .lean();

      if (latestMsg && latestMsg._id.toString() === message._id.toString()) {
        conversation.lastMessage = {
          text: 'Message deleted',
          sender: latestMsg.sender,
          createdAt: latestMsg.createdAt,
        };
        await conversation.save();
      }
    }

    const deletePayload = {
      messageId: message._id.toString(),
      scope: channelType,
      conversationId: message.conversation
        ? message.conversation.toString()
        : null,
      roomId: message.room ? message.room.toString() : null,
      deletedAt: message.deletedAt,
    };

    if (channelType === 'dm' && conversation) {
      for (const participant of conversation.participants) {
        emitToUser(participant.toString(), 'message:deleted', deletePayload);
      }
    } else if (channelType === 'room' && room) {
      emitToRoom(room._id.toString(), 'message:deleted', deletePayload);
    }
  }

  return {
    id: message._id.toString(),
    deleted: true,
    deletedAt: message.deletedAt,
  };
}

export async function getUnreadSummary(viewerId) {
  const viewerIdStr = viewerId.toString();
  const [conversations, rooms] = await Promise.all([
    Conversation.find({ participants: viewerId }).select(
      '_id participants reads',
    ).lean(),
    Room.find({ 'members.user': viewerId, status: 'active' })
      .select('_id members')
      .lean(),
  ]);

  // Filter conversations by active/accepted/unblocked status
  const dmResults = await Promise.all(
    conversations.map(async (conv) => {
      const other = conv.participants.find(
        (p) => p.toString() !== viewerIdStr,
      );
      if (!other) return 0;
      const access = await canMessageUser(viewerIdStr, other.toString());
      if (!access.allowed) return 0;
      return computeDmUnreadCount(conv, viewerId);
    }),
  );

  const roomResults = await Promise.all(
    rooms.map((room) => computeRoomUnreadCount(room, viewerId)),
  );

  const dm = dmResults.reduce((acc, n) => acc + n, 0);
  const roomsTotal = roomResults.reduce((acc, n) => acc + n, 0);

  return {
    dm,
    rooms: roomsTotal,
    total: dm + roomsTotal,
  };
}

export async function getPresenceForUser(viewerId, ids = []) {
  const uniqueIds = Array.from(new Set(ids)).slice(0, PRESENCE_MAX_IDS);
  const allowedSet = await getAuthorizedPresencePeerIds(viewerId);
  const presence = {};

  for (const id of uniqueIds) {
    if (allowedSet.has(id)) {
      presence[id] = isUserOnline(id);
    }
  }

  return { presence };
}
