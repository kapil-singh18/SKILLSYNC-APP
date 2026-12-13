import logger from '../../config/logger.js';
import {
  MESSAGE_REMINDER_COOLDOWN_MS,
  MESSAGE_REMINDER_UNREAD_THRESHOLD_MS,
  NOTIFICATION_EMAIL_MAX_ATTEMPTS,
  NOTIFICATION_EMAIL_MAX_PER_DAY,
  NOTIFICATION_EMAIL_RETRY_BACKOFF_MS,
  NOTIFICATION_SWEEP_BATCH_LIMIT,
  NOTIFICATION_SWEEP_INTERVAL_MS,
} from '../../config/notifications.js';
import Conversation from '../../models/Conversation.js';
import Message from '../../models/Message.js';
import Notification from '../../models/Notification.js';
import User from '../../models/User.js';
import { canMessageUser } from '../chat/access.js';
import { isUserOnline } from '../chat/realtime.js';
import defaultEmailService from '../email/emailService.js';
import { getOrCreatePreferences } from './notificationService.js';
import { buildNotificationContent, getNotificationDefinition } from './registry.js';

function extractFirstName(fullName) {
  const clean = String(fullName || '').trim();
  if (!clean) return 'a connection';
  return clean.split(/\s+/)[0] || 'a connection';
}

async function countEmailsSentLast24h(userId, now) {
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const [notifCount, dmReminderCount] = await Promise.all([
    Notification.countDocuments({
      user: userId,
      emailStatus: 'sent',
      emailSentAt: { $gte: dayAgo },
    }),
    Conversation.countDocuments({
      reads: {
        $elemMatch: {
          user: userId,
          lastEmailedAt: { $gte: dayAgo },
        },
      },
    }),
  ]);
  return notifCount + dmReminderCount;
}

/**
 * In-process background email sweeper (single Node.js instance).
 *
 * LIMITATION: Runs inside the API server process via setInterval. On multi-instance
 * deployments or Render free-tier instances that sleep during inactivity, delayed
 * notification emails and DM reminders run while the process is awake and execute on
 * a single active worker.
 */
export function createNotificationSweeper({
  emailServiceImpl = defaultEmailService,
  intervalMs = NOTIFICATION_SWEEP_INTERVAL_MS,
} = {}) {
  let timer = null;
  let running = false;

  async function processPendingNotifications(now) {
    let processed = 0;

    for (let i = 0; i < NOTIFICATION_SWEEP_BATCH_LIMIT; i += 1) {
      const claimed = await Notification.findOneAndUpdate(
        {
          emailStatus: 'pending',
          emailAfter: { $lte: now },
        },
        {
          $inc: { emailAttempts: 1 },
          $set: { emailAfter: new Date(now.getTime() + 60 * 1000) },
        },
        {
          sort: { emailAfter: 1 },
          returnDocument: 'after',
        },
      );

      if (!claimed) {
        break;
      }

      processed += 1;

      try {
        // If user already read the in-app notification before the 2m timer fired, skip email.
        if (claimed.inApp !== false && claimed.readAt !== null) {
          await Notification.updateOne(
            { _id: claimed._id },
            { $set: { emailStatus: 'skipped' } },
          );
          continue;
        }

        const user = await User.findById(claimed.user)
          .select('_id name email isActive emailVerified')
          .lean();
        if (!user || !user.isActive || !user.emailVerified || !user.email) {
          await Notification.updateOne(
            { _id: claimed._id },
            { $set: { emailStatus: 'skipped' } },
          );
          continue;
        }

        const def = getNotificationDefinition(claimed.type);
        const prefs = await getOrCreatePreferences(claimed.user);
        const catEmailEnabled = Boolean(prefs.categories?.[claimed.category]?.email);

        if (!def?.emailable || prefs.emailEnabled === false || !catEmailEnabled) {
          await Notification.updateOne(
            { _id: claimed._id },
            { $set: { emailStatus: 'skipped' } },
          );
          continue;
        }

        const sentLast24h = await countEmailsSentLast24h(claimed.user, now);
        if (sentLast24h >= NOTIFICATION_EMAIL_MAX_PER_DAY) {
          await Notification.updateOne(
            { _id: claimed._id },
            { $set: { emailStatus: 'skipped' } },
          );
          continue;
        }

        let subject = claimed.title;
        if (def) {
          const actorDoc = claimed.actor
            ? await User.findById(claimed.actor).select('_id name').lean()
            : null;
          try {
            const built = buildNotificationContent(def, {
              actorName: actorDoc?.name || '',
              actorId: claimed.actor ? claimed.actor.toString() : null,
              data: claimed.data || {},
              count: claimed.count || 1,
            });
            if (built.emailSubject) {
              subject = built.emailSubject;
            }
          } catch {
            // Fallback to stored notification title
          }
        }

        const result = await emailServiceImpl.sendNotificationEmail({
          user,
          notification: claimed,
          subject,
        });

        if (result?.sent) {
          await Notification.updateOne(
            { _id: claimed._id },
            { $set: { emailStatus: 'sent', emailSentAt: now } },
          );
        } else if (claimed.emailAttempts >= NOTIFICATION_EMAIL_MAX_ATTEMPTS) {
          await Notification.updateOne(
            { _id: claimed._id },
            { $set: { emailStatus: 'failed' } },
          );
        } else {
          const backoffIdx = Math.min(
            Math.max(0, claimed.emailAttempts - 1),
            NOTIFICATION_EMAIL_RETRY_BACKOFF_MS.length - 1,
          );
          const nextAttemptAt = new Date(
            now.getTime() + NOTIFICATION_EMAIL_RETRY_BACKOFF_MS[backoffIdx],
          );
          await Notification.updateOne(
            { _id: claimed._id },
            { $set: { emailAfter: nextAttemptAt } },
          );
        }
      } catch (err) {
        logger.error(
          { err, notificationId: claimed._id?.toString() },
          'Sweeper notification email processing failed',
        );
        if (claimed.emailAttempts >= NOTIFICATION_EMAIL_MAX_ATTEMPTS) {
          await Notification.updateOne(
            { _id: claimed._id },
            { $set: { emailStatus: 'failed' } },
          );
        } else {
          const backoffIdx = Math.min(
            Math.max(0, claimed.emailAttempts - 1),
            NOTIFICATION_EMAIL_RETRY_BACKOFF_MS.length - 1,
          );
          await Notification.updateOne(
            { _id: claimed._id },
            {
              $set: {
                emailAfter: new Date(
                  now.getTime() + NOTIFICATION_EMAIL_RETRY_BACKOFF_MS[backoffIdx],
                ),
              },
            },
          );
        }
      }
    }

    return processed;
  }

  async function processUnreadMessageReminders(now) {
    const unreadCutoff = new Date(
      now.getTime() - MESSAGE_REMINDER_UNREAD_THRESHOLD_MS,
    );
    const cooldownCutoff = new Date(
      now.getTime() - MESSAGE_REMINDER_COOLDOWN_MS,
    );

    const conversations = await Conversation.find({
      lastMessageAt: { $lte: unreadCutoff },
    })
      .sort({ lastMessageAt: -1 })
      .limit(NOTIFICATION_SWEEP_BATCH_LIMIT)
      .lean();

    let remindersSent = 0;

    for (const conv of conversations) {
      if (!Array.isArray(conv.participants) || conv.participants.length !== 2) {
        continue;
      }

      for (const participantId of conv.participants) {
        const recipientIdStr = participantId.toString();
        const senderIdObj = conv.participants.find(
          (p) => p.toString() !== recipientIdStr,
        );
        if (!senderIdObj) continue;
        const senderIdStr = senderIdObj.toString();

        // Do not email online users
        if (isUserOnline(recipientIdStr)) {
          continue;
        }

        const readEntry = (conv.reads || []).find(
          (r) => r.user?.toString() === recipientIdStr,
        );
        if (
          readEntry?.lastEmailedAt &&
          new Date(readEntry.lastEmailedAt) > cooldownCutoff
        ) {
          continue;
        }

        const unreadFilter = {
          conversation: conv._id,
          sender: senderIdObj,
          deletedAt: null,
        };
        if (readEntry?.lastReadMessageId) {
          unreadFilter._id = { $gt: readEntry.lastReadMessageId };
        } else if (readEntry?.lastReadAt) {
          unreadFilter.createdAt = { $gt: readEntry.lastReadAt };
        }

        const [oldestUnread, unreadCount] = await Promise.all([
          Message.findOne(unreadFilter)
            .sort({ createdAt: 1, _id: 1 })
            .select('_id createdAt')
            .lean(),
          Message.countDocuments(unreadFilter),
        ]);

        if (!oldestUnread || unreadCount < 1) {
          continue;
        }
        if (new Date(oldestUnread.createdAt) > unreadCutoff) {
          continue;
        }

        const access = await canMessageUser(recipientIdStr, senderIdStr);
        if (!access.allowed) {
          continue;
        }

        const [recipient, sender, prefs] = await Promise.all([
          User.findById(recipientIdStr)
            .select('_id name email isActive emailVerified')
            .lean(),
          User.findById(senderIdStr).select('_id name').lean(),
          getOrCreatePreferences(recipientIdStr),
        ]);

        if (
          !recipient ||
          !recipient.isActive ||
          !recipient.emailVerified ||
          !recipient.email
        ) {
          continue;
        }

        if (
          prefs.emailEnabled === false ||
          prefs.categories?.messages?.email === false
        ) {
          continue;
        }

        const sentLast24h = await countEmailsSentLast24h(recipientIdStr, now);
        if (sentLast24h >= NOTIFICATION_EMAIL_MAX_PER_DAY) {
          continue;
        }

        // Atomic cooldown claim so concurrent sweeps cannot send duplicates
        let claimedConv;
        if (readEntry) {
          claimedConv = await Conversation.findOneAndUpdate(
            {
              _id: conv._id,
              reads: {
                $elemMatch: {
                  user: participantId,
                  $or: [
                    { lastEmailedAt: null },
                    { lastEmailedAt: { $exists: false } },
                    { lastEmailedAt: { $lte: cooldownCutoff } },
                  ],
                },
              },
            },
            { $set: { 'reads.$.lastEmailedAt': now } },
            { returnDocument: 'after' },
          );
        } else {
          claimedConv = await Conversation.findOneAndUpdate(
            {
              _id: conv._id,
              'reads.user': { $ne: participantId },
            },
            {
              $push: {
                reads: {
                  user: participantId,
                  lastReadAt: new Date(0),
                  lastReadMessageId: null,
                  lastEmailedAt: now,
                },
              },
            },
            { returnDocument: 'after' },
          );
        }

        if (!claimedConv) {
          continue;
        }

        try {
          const result = await emailServiceImpl.sendUnreadMessagesReminderEmail({
            user: recipient,
            senderFirstName: extractFirstName(sender?.name),
            unreadCount,
            link: '/chat',
          });
          if (result?.sent) {
            remindersSent += 1;
          }
        } catch (err) {
          logger.error(
            { err, conversationId: conv._id.toString() },
            'Failed sending unread DM reminder email',
          );
        }
      }
    }

    return remindersSent;
  }

  async function runOnce(now = new Date()) {
    if (running) {
      return { skippedOverlap: true, notificationsProcessed: 0, remindersSent: 0 };
    }

    running = true;
    try {
      const notificationsProcessed = await processPendingNotifications(now);
      const remindersSent = await processUnreadMessageReminders(now);
      return {
        skippedOverlap: false,
        notificationsProcessed,
        remindersSent,
      };
    } catch (err) {
      logger.error({ err }, 'Notification sweeper tick failed');
      return {
        skippedOverlap: false,
        notificationsProcessed: 0,
        remindersSent: 0,
      };
    } finally {
      running = false;
    }
  }

  function start() {
    if (timer) return;
    timer = setInterval(() => {
      runOnce().catch((err) => {
        logger.error({ err }, 'Unhandled sweeper interval error');
      });
    }, intervalMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  return {
    runOnce,
    start,
    stop,
  };
}

export const defaultSweeper = createNotificationSweeper();

export default createNotificationSweeper;
