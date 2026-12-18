import mongoose from 'mongoose';
import {
  NOTIFICATION_DEFAULT_LIMIT,
  NOTIFICATION_MAX_LIMIT,
} from '../../config/notifications.js';
import Notification from '../../models/Notification.js';
import NotificationPreference from '../../models/NotificationPreference.js';
import User from '../../models/User.js';
import AppError from '../../utils/AppError.js';
import { verifyUnsubscribeToken } from '../../utils/unsubscribeToken.js';
import { emitToUser } from '../chat/realtime.js';

export const SAFE_ACTOR_PROJECTION = '_id name profile.avatar.url';

export function formatActor(actorDoc) {
  if (!actorDoc) return null;
  if (typeof actorDoc !== 'object' || !actorDoc._id) {
    return null;
  }
  return {
    id: actorDoc._id.toString(),
    name: actorDoc.name || 'Member',
    avatar: {
      url: actorDoc.profile?.avatar?.url || '',
    },
  };
}

export function formatNotification(doc) {
  if (!doc) return null;
  return {
    id: doc._id.toString(),
    type: doc.type,
    category: doc.category,
    title: doc.title,
    body: doc.body,
    link: doc.link,
    actor: formatActor(doc.actor),
    data: doc.data && typeof doc.data === 'object' ? doc.data : {},
    count: doc.count || 1,
    readAt: doc.readAt || null,
    createdAt: doc.createdAt,
  };
}

export function formatPreferences(doc) {
  const cats = doc?.categories || {};
  return {
    emailEnabled: doc?.emailEnabled !== false,
    categories: {
      connections: {
        inApp: cats.connections?.inApp !== false,
        email: cats.connections?.email !== false,
      },
      learning: {
        inApp: cats.learning?.inApp !== false,
        email: Boolean(cats.learning?.email),
      },
      applications: {
        inApp: cats.applications?.inApp !== false,
        email: cats.applications?.email !== false,
      },
      sessions: {
        inApp: cats.sessions?.inApp !== false,
        email: cats.sessions?.email !== false,
      },
      messages: {
        email: cats.messages?.email !== false,
      },
      system: {
        inApp: cats.system?.inApp !== false,
        email: Boolean(cats.system?.email),
      },
    },
  };
}

export async function getOrCreatePreferences(userId) {
  const existing = await NotificationPreference.findOne({ user: userId }).lean();
  if (existing) {
    return existing;
  }

  return NotificationPreference.findOneAndUpdate(
    { user: userId },
    { $setOnInsert: { user: userId } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  ).lean();
}

export async function getUnreadCount(userId) {
  return Notification.countDocuments({
    user: userId,
    inApp: { $ne: false },
    readAt: null,
  });
}

export async function emitUnreadCount(userId) {
  const unread = await getUnreadCount(userId);
  emitToUser(userId, 'notification:count', { unread });
  return unread;
}

export async function listNotifications(
  userId,
  { cursor, limit = NOTIFICATION_DEFAULT_LIMIT, unread = false } = {},
) {
  const safeLimit = Math.min(
    Math.max(1, Number(limit) || NOTIFICATION_DEFAULT_LIMIT),
    NOTIFICATION_MAX_LIMIT,
  );

  const filter = {
    user: userId,
    inApp: { $ne: false },
  };
  if (unread) {
    filter.readAt = null;
  }
  if (cursor) {
    if (!mongoose.Types.ObjectId.isValid(cursor)) {
      throw new AppError('Invalid pagination cursor.', 422, 'INVALID_CURSOR');
    }
    filter._id = { $lt: new mongoose.Types.ObjectId(cursor) };
  }

  const [rows, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ _id: -1 })
      .limit(safeLimit + 1)
      .populate('actor', SAFE_ACTOR_PROJECTION)
      .lean(),
    getUnreadCount(userId),
  ]);

  const hasMore = rows.length > safeLimit;
  const pageItems = hasMore ? rows.slice(0, safeLimit) : rows;
  const nextCursor = hasMore
    ? pageItems[pageItems.length - 1]._id.toString()
    : null;

  return {
    items: pageItems.map(formatNotification),
    nextCursor,
    hasMore,
    meta: {
      unreadCount,
    },
  };
}

export async function markNotificationRead(userId, notificationId) {
  if (!mongoose.Types.ObjectId.isValid(notificationId)) {
    throw new AppError('Notification not found.', 404, 'NOTIFICATION_NOT_FOUND');
  }

  const existing = await Notification.findOne({
    _id: notificationId,
    user: userId,
    inApp: { $ne: false },
  })
    .populate('actor', SAFE_ACTOR_PROJECTION)
    .lean();

  if (!existing) {
    throw new AppError('Notification not found.', 404, 'NOTIFICATION_NOT_FOUND');
  }

  if (existing.readAt && existing.emailStatus !== 'pending') {
    const unreadCount = await getUnreadCount(userId);
    return {
      notification: formatNotification(existing),
      unreadCount,
    };
  }

  const updates = {};
  if (!existing.readAt) {
    updates.readAt = new Date();
  }
  if (existing.emailStatus === 'pending') {
    updates.emailStatus = 'skipped';
  }

  const updated = await Notification.findOneAndUpdate(
    { _id: notificationId, user: userId, inApp: { $ne: false } },
    { $set: updates },
    { returnDocument: 'after' },
  )
    .populate('actor', SAFE_ACTOR_PROJECTION)
    .lean();

  const unreadCount = await emitUnreadCount(userId);

  return {
    notification: formatNotification(updated || existing),
    unreadCount,
  };
}

export async function markAllNotificationsRead(userId) {
  const now = new Date();

  const [readResult] = await Promise.all([
    Notification.updateMany(
      { user: userId, inApp: { $ne: false }, readAt: null },
      { $set: { readAt: now } },
    ),
    Notification.updateMany(
      { user: userId, inApp: { $ne: false }, emailStatus: 'pending' },
      { $set: { emailStatus: 'skipped' } },
    ),
  ]);

  const unreadCount = await emitUnreadCount(userId);

  return {
    markedCount: readResult.modifiedCount || 0,
    unreadCount,
  };
}

export async function deleteNotification(userId, notificationId) {
  if (!mongoose.Types.ObjectId.isValid(notificationId)) {
    throw new AppError('Notification not found.', 404, 'NOTIFICATION_NOT_FOUND');
  }

  const deleted = await Notification.findOneAndDelete({
    _id: notificationId,
    user: userId,
    inApp: { $ne: false },
  }).lean();

  if (!deleted) {
    throw new AppError('Notification not found.', 404, 'NOTIFICATION_NOT_FOUND');
  }

  const unreadCount = await emitUnreadCount(userId);

  return {
    deleted: true,
    id: notificationId,
    unreadCount,
  };
}

export async function deleteReadNotifications(userId) {
  const result = await Notification.deleteMany({
    user: userId,
    inApp: { $ne: false },
    readAt: { $ne: null },
  });

  const unreadCount = await getUnreadCount(userId);

  return {
    deletedCount: result.deletedCount || 0,
    unreadCount,
  };
}

export async function getPreferences(userId) {
  const doc = await getOrCreatePreferences(userId);
  return {
    preferences: formatPreferences(doc),
  };
}

export async function updatePreferences(userId, payload) {
  const setFields = {};

  if (typeof payload.emailEnabled === 'boolean') {
    setFields.emailEnabled = payload.emailEnabled;
  }

  if (payload.categories && typeof payload.categories === 'object') {
    const {
      connections,
      learning,
      applications,
      sessions,
      messages,
      system,
    } = payload.categories;
    if (connections && typeof connections === 'object') {
      if (typeof connections.inApp === 'boolean') {
        setFields['categories.connections.inApp'] = connections.inApp;
      }
      if (typeof connections.email === 'boolean') {
        setFields['categories.connections.email'] = connections.email;
      }
    }
    if (learning && typeof learning === 'object') {
      if (typeof learning.inApp === 'boolean') {
        setFields['categories.learning.inApp'] = learning.inApp;
      }
      if (typeof learning.email === 'boolean') {
        setFields['categories.learning.email'] = learning.email;
      }
    }
    if (applications && typeof applications === 'object') {
      if (typeof applications.inApp === 'boolean') {
        setFields['categories.applications.inApp'] = applications.inApp;
      }
      if (typeof applications.email === 'boolean') {
        setFields['categories.applications.email'] = applications.email;
      }
    }
    if (sessions && typeof sessions === 'object') {
      if (typeof sessions.inApp === 'boolean') {
        setFields['categories.sessions.inApp'] = sessions.inApp;
      }
      if (typeof sessions.email === 'boolean') {
        setFields['categories.sessions.email'] = sessions.email;
      }
    }
    if (messages && typeof messages === 'object') {
      if (typeof messages.email === 'boolean') {
        setFields['categories.messages.email'] = messages.email;
      }
    }
    if (system && typeof system === 'object') {
      if (typeof system.inApp === 'boolean') {
        setFields['categories.system.inApp'] = system.inApp;
      }
      if (typeof system.email === 'boolean') {
        setFields['categories.system.email'] = system.email;
      }
    }
  }

  const updated = await NotificationPreference.findOneAndUpdate(
    { user: userId },
    {
      $set: setFields,
      $setOnInsert: { user: userId },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  ).lean();

  return {
    preferences: formatPreferences(updated),
  };
}

export async function unsubscribeByToken(rawToken) {
  const verified = verifyUnsubscribeToken(rawToken);
  if (!verified.valid) {
    throw new AppError(
      'This unsubscribe link is invalid or has expired.',
      400,
      'INVALID_UNSUBSCRIBE_TOKEN',
    );
  }

  const userExists = await User.exists({ _id: verified.userId });
  if (!userExists) {
    throw new AppError(
      'This unsubscribe link is invalid or has expired.',
      400,
      'INVALID_UNSUBSCRIBE_TOKEN',
    );
  }

  await NotificationPreference.findOneAndUpdate(
    { user: verified.userId },
    {
      $set: { emailEnabled: false },
      $setOnInsert: { user: verified.userId },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );

  return {
    unsubscribed: true,
  };
}
