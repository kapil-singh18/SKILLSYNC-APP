import mongoose from 'mongoose';
import logger from '../../config/logger.js';
import {
  NOTIFICATION_DATA_MAX_BYTES,
  NOTIFICATION_EMAIL_DELAY_MS,
  NOTIFICATION_MAX_HOURLY_PER_TYPE,
} from '../../config/notifications.js';
import Block from '../../models/Block.js';
import Notification from '../../models/Notification.js';
import User from '../../models/User.js';
import { sanitizeText } from '../../utils/sanitize.js';
import { emitToUser } from '../chat/realtime.js';
import {
  formatActor,
  formatNotification,
  getOrCreatePreferences,
  getUnreadCount,
  SAFE_ACTOR_PROJECTION,
} from './notificationService.js';
import {
  buildNotificationContent,
  getNotificationDefinition,
} from './registry.js';

function toIdString(val) {
  if (!val) return '';
  if (typeof val === 'string') return val.trim();
  if (val._id) return val._id.toString();
  return String(val);
}

function sanitizeNotificationData(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const clean = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof k !== 'string' || !k.trim() || k.startsWith('$')) continue;
    const key = sanitizeText(k).slice(0, 40);
    if (!key) continue;

    if (typeof v === 'string') {
      clean[key] = sanitizeText(v).slice(0, 120);
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      clean[key] = v;
    } else if (typeof v === 'boolean') {
      clean[key] = v;
    } else if (v && typeof v === 'object' && typeof v.toString === 'function' && mongoose.Types.ObjectId.isValid(v)) {
      clean[key] = v.toString();
    }
  }

  if (Buffer.byteLength(JSON.stringify(clean), 'utf8') > NOTIFICATION_DATA_MAX_BYTES) {
    throw new Error('Notification data payload exceeds 1KB limit.');
  }

  return clean;
}

/**
 * Fire-and-forget notification dispatcher.
 * Never throws into caller flows; logs and returns null on suppression or errors.
 */
export async function notify(
  { type, userId, actor = null, data = {} },
  {
    now = new Date(),
    emailDelayMs = NOTIFICATION_EMAIL_DELAY_MS,
  } = {},
) {
  try {
    const def = getNotificationDefinition(type);
    if (!def) {
      logger.warn({ type }, 'Unknown notification type ignored');
      return null;
    }

    const recipientId = toIdString(userId);
    if (!recipientId || !mongoose.Types.ObjectId.isValid(recipientId)) {
      return null;
    }

    const rawActorId = toIdString(actor);
    const actorId =
      rawActorId && mongoose.Types.ObjectId.isValid(rawActorId)
        ? rawActorId
        : null;

    if (actorId && actorId === recipientId) {
      return null;
    }

    const recipient = await User.findById(recipientId)
      .select('_id isActive emailVerified')
      .lean();
    if (!recipient || !recipient.isActive || !recipient.emailVerified) {
      return null;
    }

    let actorDoc = null;
    if (actorId) {
      const [blocked, fetchedActor] = await Promise.all([
        Block.exists({
          $or: [
            { blocker: recipientId, blocked: actorId },
            { blocker: actorId, blocked: recipientId },
          ],
        }),
        User.findById(actorId).select(SAFE_ACTOR_PROJECTION).lean(),
      ]);

      if (blocked) {
        return null;
      }
      actorDoc = fetchedActor || null;
    }

    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    const recentCount = await Notification.countDocuments({
      user: recipientId,
      type,
      createdAt: { $gte: oneHourAgo },
    });
    if (recentCount >= NOTIFICATION_MAX_HOURLY_PER_TYPE) {
      logger.warn(
        { type, userId: recipientId, recentCount },
        'Notification suppressed due to hourly per-type spam cap',
      );
      return null;
    }

    const prefs = await getOrCreatePreferences(recipientId);
    const catPrefs = prefs.categories?.[def.category] || {
      inApp: true,
      email: false,
    };

    const inAppAllowed = catPrefs.inApp !== false;
    const emailAllowed = Boolean(
      def.emailable && prefs.emailEnabled !== false && catPrefs.email,
    );

    if (!inAppAllowed && !emailAllowed) {
      return null;
    }

    const safeData = sanitizeNotificationData(data);
    const actorName = actorDoc?.name || '';
    const initialContent = buildNotificationContent(def, {
      actorName,
      actorId,
      data: safeData,
      count: 1,
    });

    const targetEmailAfter = emailAllowed
      ? new Date(now.getTime() + emailDelayMs)
      : null;

    async function collapseIntoUnread(existing) {
      const nextCount = (existing.count || 1) + 1;
      const updatedContent = buildNotificationContent(def, {
        actorName,
        actorId,
        data: safeData,
        count: nextCount,
      });

      const nextSet = {
        title: updatedContent.title,
        body: updatedContent.body,
        link: updatedContent.link,
        actor: actorId || existing.actor || null,
        data: safeData,
        count: nextCount,
        createdAt: now,
      };

      if (emailAllowed && existing.emailStatus !== 'sent') {
        nextSet.emailStatus = 'pending';
        nextSet.emailAfter = existing.emailAfter || targetEmailAfter;
      } else if (!emailAllowed && existing.emailStatus === 'pending') {
        nextSet.emailStatus = 'skipped';
      }

      const updated = await Notification.findByIdAndUpdate(
        existing._id,
        { $set: nextSet },
        { returnDocument: 'after' },
      )
        .populate('actor', SAFE_ACTOR_PROJECTION)
        .lean();

      const formatted = formatNotification(updated);
      const unread = await getUnreadCount(recipientId);
      emitToUser(recipientId, 'notification:new', formatted);
      emitToUser(recipientId, 'notification:count', { unread });
      return formatted;
    }

    if (inAppAllowed && initialContent.collapseKey) {
      const existing = await Notification.findOne({
        user: recipientId,
        collapseKey: initialContent.collapseKey,
        inApp: { $ne: false },
        readAt: null,
      }).lean();

      if (existing) {
        return collapseIntoUnread(existing);
      }

      try {
        const created = await Notification.create({
          user: recipientId,
          type,
          category: def.category,
          title: initialContent.title,
          body: initialContent.body,
          link: initialContent.link,
          actor: actorId,
          data: safeData,
          inApp: true,
          collapseKey: initialContent.collapseKey,
          count: 1,
          emailStatus: emailAllowed ? 'pending' : 'none',
          emailAfter: targetEmailAfter,
          createdAt: now,
        });

        const formatted = formatNotification({
          ...created.toObject(),
          actor: actorDoc,
        });
        const unread = await getUnreadCount(recipientId);
        emitToUser(recipientId, 'notification:new', formatted);
        emitToUser(recipientId, 'notification:count', { unread });
        return formatted;
      } catch (err) {
        if (err?.code === 11000) {
          const raceExisting = await Notification.findOne({
            user: recipientId,
            collapseKey: initialContent.collapseKey,
            inApp: { $ne: false },
            readAt: null,
          }).lean();
          if (raceExisting) {
            return collapseIntoUnread(raceExisting);
          }
        }
        throw err;
      }
    }

    const created = await Notification.create({
      user: recipientId,
      type,
      category: def.category,
      title: initialContent.title,
      body: initialContent.body,
      link: initialContent.link,
      actor: actorId,
      data: safeData,
      inApp: inAppAllowed,
      collapseKey: undefined,
      count: 1,
      emailStatus: emailAllowed ? 'pending' : 'none',
      emailAfter: targetEmailAfter,
      createdAt: now,
    });

    if (!inAppAllowed) {
      return null;
    }

    const obj = created.toObject();
    const formatted = formatNotification({
      ...obj,
      actor: actorDoc ? { _id: actorDoc._id, name: actorDoc.name, profile: actorDoc.profile } : null,
    });
    if (actorDoc && !formatted.actor) {
      formatted.actor = formatActor(actorDoc);
    }

    const unread = await getUnreadCount(recipientId);
    emitToUser(recipientId, 'notification:new', formatted);
    emitToUser(recipientId, 'notification:count', { unread });
    return formatted;
  } catch (err) {
    logger.error({ err, type }, 'Notification dispatch failed');
    return null;
  }
}

export default notify;
