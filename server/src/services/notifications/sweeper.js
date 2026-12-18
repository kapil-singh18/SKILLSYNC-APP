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
import {
  REMINDER_1H_MS,
  REMINDER_24H_MS,
  REMINDER_STALE_THRESHOLD_MS,
  SESSION_COMPLETION_WINDOW_DAYS,
  SESSION_REQUEST_EXPIRY_HOURS,
} from '../../config/sessions.js';
import Conversation from '../../models/Conversation.js';
import Message from '../../models/Message.js';
import Notification from '../../models/Notification.js';
import Session from '../../models/Session.js';
import User from '../../models/User.js';
import { formatInstantInTimezone } from '../../utils/sessionTime.js';
import { canMessageUser } from '../chat/access.js';
import { emitToUser, isUserOnline } from '../chat/realtime.js';
import defaultEmailService from '../email/emailService.js';
import {
  formatNotification,
  getOrCreatePreferences,
  getUnreadCount,
} from './notificationService.js';
import { notify } from './notify.js';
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
 * In-process background email & session sweeper (single Node.js instance).
 *
 * LIMITATION: Runs inside the API server process via setInterval. On multi-instance
 * deployments or Render free-tier instances that sleep during inactivity, delayed
 * notification emails, DM reminders, and session reminders/expirations run while
 * the process is awake and execute on a single active worker. A catch-up sweep
 * also runs once on server boot.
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
          .select('_id name email isActive emailVerified profile.timezone')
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

        let extraLines;
        if (claimed.type?.startsWith('session_') && claimed.data?.sessionId) {
          const session = await Session.findById(claimed.data.sessionId)
            .select('status startsAt mentorTimezone learnerTimezone topic meetingLink')
            .lean();

          // Do not send a stale confirmation email if the session is no longer confirmed
          if (claimed.type === 'session_confirmed' && session?.status !== 'confirmed') {
            await Notification.updateOne(
              { _id: claimed._id },
              { $set: { emailStatus: 'skipped' } },
            );
            continue;
          }

          if (session) {
            const recipientTz =
              user.profile?.timezone ||
              session.learnerTimezone ||
              session.mentorTimezone ||
              'UTC';
            extraLines = [
              `Topic: ${session.topic}`,
              `Time: ${formatInstantInTimezone(session.startsAt, recipientTz)}`,
            ];
            if (session.status === 'confirmed' && session.meetingLink) {
              extraLines.push(`Meeting link: ${session.meetingLink}`);
            }
          }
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
          extraLines,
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

  async function processSessionExpiries(now) {
    const expiryCutoff = new Date(
      now.getTime() - SESSION_REQUEST_EXPIRY_HOURS * 60 * 60 * 1000,
    );

    const candidates = await Session.find({
      status: 'requested',
      $or: [{ createdAt: { $lte: expiryCutoff } }, { startsAt: { $lte: now } }],
    })
      .select('_id learner mentor topic version')
      .limit(NOTIFICATION_SWEEP_BATCH_LIMIT)
      .lean();

    let expiredCount = 0;

    for (const candidate of candidates) {
      const updated = await Session.findOneAndUpdate(
        {
          _id: candidate._id,
          status: 'requested',
          version: candidate.version,
        },
        {
          $set: {
            status: 'declined',
            cancelReason: 'expired',
            meetingLink: '',
          },
          $inc: { version: 1 },
          $push: {
            statusHistory: {
              status: 'declined',
              at: now,
              by: null,
              note: 'expired',
            },
          },
        },
        { returnDocument: 'after' },
      ).lean();

      if (!updated) continue;
      expiredCount += 1;

      await notify(
        {
          type: 'session_declined',
          userId: updated.learner,
          actor: null,
          data: {
            sessionId: updated._id.toString(),
            topic: updated.topic,
            reason: 'expired',
          },
        },
        { now },
      );
    }

    return expiredCount;
  }

  async function dispatchSessionReminderForUser({
    recipientId,
    session,
    type,
    fallbackTimezone,
    now,
  }) {
    const def = getNotificationDefinition(type);
    if (!def) return false;

    const recipient = await User.findById(recipientId)
      .select('_id name email isActive emailVerified profile.timezone')
      .lean();

    if (
      !recipient ||
      !recipient.isActive ||
      !recipient.emailVerified ||
      !recipient.email
    ) {
      return false;
    }

    const prefs = await getOrCreatePreferences(recipient._id);
    const catPrefs = prefs.categories?.sessions || { inApp: true, email: true };
    const inAppAllowed = catPrefs.inApp !== false;
    const emailAllowed = Boolean(
      def.emailable && prefs.emailEnabled !== false && catPrefs.email,
    );

    if (!inAppAllowed && !emailAllowed) {
      return false;
    }

    const recipientTz = recipient.profile?.timezone || fallbackTimezone || 'UTC';
    const formattedTime = formatInstantInTimezone(session.startsAt, recipientTz);
    const data = {
      sessionId: session._id.toString(),
      topic: session.topic,
      startsAt: new Date(session.startsAt).toISOString(),
      formattedTime,
    };

    const content = buildNotificationContent(def, {
      data,
      count: 1,
    });

    let emailStatus = 'none';
    let emailSentAt = null;
    let emailSent = false;

    if (emailAllowed) {
      const sentLast24h = await countEmailsSentLast24h(recipient._id, now);
      if (sentLast24h >= NOTIFICATION_EMAIL_MAX_PER_DAY) {
        emailStatus = 'skipped';
      } else {
        const extraLines = [
          `Topic: ${session.topic}`,
          `Time: ${formattedTime}`,
        ];
        if (session.status === 'confirmed' && session.meetingLink) {
          extraLines.push(`Meeting link: ${session.meetingLink}`);
        }

        const result = await emailServiceImpl.sendNotificationEmail({
          user: recipient,
          notification: {
            type,
            title: content.title,
            body: content.body,
            link: content.link,
          },
          subject: content.emailSubject,
          extraLines,
        });

        if (result?.sent) {
          emailStatus = 'sent';
          emailSentAt = now;
          emailSent = true;
        } else {
          emailStatus = 'failed';
        }
      }
    }

    const created = await Notification.create({
      user: recipient._id,
      type,
      category: def.category,
      title: content.title,
      body: content.body,
      link: content.link,
      actor: null,
      data,
      inApp: inAppAllowed,
      count: 1,
      emailStatus,
      emailAfter: null,
      emailAttempts: emailAllowed ? 1 : 0,
      emailSentAt,
      createdAt: now,
    });

    if (inAppAllowed) {
      const recipientIdStr = recipient._id.toString();
      const formatted = formatNotification(created.toObject());
      const unread = await getUnreadCount(recipientIdStr);
      emitToUser(recipientIdStr, 'notification:new', formatted);
      emitToUser(recipientIdStr, 'notification:count', { unread });
    }

    return emailSent;
  }

  async function processSessionReminders(now) {
    const nowMs = now.getTime();
    let remindersSent = 0;

    // 24h reminders: window [now + 23.5h, now + 24h] (skip >30m late)
    // Also skipped if confirmed less than 24h before start.
    const r24WindowStart = new Date(
      nowMs + REMINDER_24H_MS - REMINDER_STALE_THRESHOLD_MS,
    );
    const r24WindowEnd = new Date(nowMs + REMINDER_24H_MS);

    const r24Candidates = await Session.find({
      status: 'confirmed',
      'reminders.r24hSentAt': null,
      startsAt: { $gte: r24WindowStart, $lte: r24WindowEnd },
    })
      .limit(NOTIFICATION_SWEEP_BATCH_LIMIT)
      .lean();

    for (const candidate of r24Candidates) {
      const confirmedAtMs = candidate.confirmedAt
        ? new Date(candidate.confirmedAt).getTime()
        : 0;
      const startsAtMs = new Date(candidate.startsAt).getTime();

      if (confirmedAtMs > startsAtMs - REMINDER_24H_MS) {
        continue;
      }

      const claimed = await Session.findOneAndUpdate(
        {
          _id: candidate._id,
          status: 'confirmed',
          'reminders.r24hSentAt': null,
        },
        { $set: { 'reminders.r24hSentAt': now } },
        { returnDocument: 'after' },
      ).lean();

      if (!claimed) continue;

      const [mSent, lSent] = await Promise.all([
        dispatchSessionReminderForUser({
          recipientId: claimed.mentor,
          session: claimed,
          type: 'session_reminder_24h',
          fallbackTimezone: claimed.mentorTimezone,
          now,
        }),
        dispatchSessionReminderForUser({
          recipientId: claimed.learner,
          session: claimed,
          type: 'session_reminder_24h',
          fallbackTimezone: claimed.learnerTimezone,
          now,
        }),
      ]);

      if (mSent) remindersSent += 1;
      if (lSent) remindersSent += 1;
    }

    // 1h reminders: window [now + 30m, now + 60m] (skip >30m late)
    const r1WindowStart = new Date(
      nowMs + REMINDER_1H_MS - REMINDER_STALE_THRESHOLD_MS,
    );
    const r1WindowEnd = new Date(nowMs + REMINDER_1H_MS);

    const r1Candidates = await Session.find({
      status: 'confirmed',
      'reminders.r1hSentAt': null,
      startsAt: { $gte: r1WindowStart, $lte: r1WindowEnd },
    })
      .limit(NOTIFICATION_SWEEP_BATCH_LIMIT)
      .lean();

    for (const candidate of r1Candidates) {
      const claimed = await Session.findOneAndUpdate(
        {
          _id: candidate._id,
          status: 'confirmed',
          'reminders.r1hSentAt': null,
        },
        { $set: { 'reminders.r1hSentAt': now } },
        { returnDocument: 'after' },
      ).lean();

      if (!claimed) continue;

      const [mSent, lSent] = await Promise.all([
        dispatchSessionReminderForUser({
          recipientId: claimed.mentor,
          session: claimed,
          type: 'session_reminder_1h',
          fallbackTimezone: claimed.mentorTimezone,
          now,
        }),
        dispatchSessionReminderForUser({
          recipientId: claimed.learner,
          session: claimed,
          type: 'session_reminder_1h',
          fallbackTimezone: claimed.learnerTimezone,
          now,
        }),
      ]);

      if (mSent) remindersSent += 1;
      if (lSent) remindersSent += 1;
    }

    return remindersSent;
  }

  async function processSessionAutoComplete(now) {
    const autoCompleteCutoff = new Date(
      now.getTime() - SESSION_COMPLETION_WINDOW_DAYS * 24 * 60 * 60 * 1000,
    );

    const candidates = await Session.find({
      status: 'confirmed',
      endsAt: { $lte: autoCompleteCutoff },
    })
      .select('_id learner topic version')
      .limit(NOTIFICATION_SWEEP_BATCH_LIMIT)
      .lean();

    let completedCount = 0;

    for (const candidate of candidates) {
      const updated = await Session.findOneAndUpdate(
        {
          _id: candidate._id,
          status: 'confirmed',
          version: candidate.version,
        },
        {
          $set: {
            status: 'completed',
            completedAt: now,
            meetingLink: '',
          },
          $inc: { version: 1 },
          $push: {
            statusHistory: {
              status: 'completed',
              at: now,
              by: null,
              note: 'auto-completed',
            },
          },
        },
        { returnDocument: 'after' },
      ).lean();

      if (!updated) continue;
      completedCount += 1;

      await notify(
        {
          type: 'session_completed',
          userId: updated.learner,
          actor: null,
          data: {
            sessionId: updated._id.toString(),
            topic: updated.topic,
          },
        },
        { now },
      );
    }

    return completedCount;
  }

  async function runOnce(now = new Date()) {
    if (running) {
      return {
        skippedOverlap: true,
        notificationsProcessed: 0,
        remindersSent: 0,
        sessionsExpired: 0,
        sessionRemindersSent: 0,
        sessionsAutoCompleted: 0,
      };
    }

    running = true;
    try {
      const sessionsExpired = await processSessionExpiries(now);
      const sessionsAutoCompleted = await processSessionAutoComplete(now);
      const sessionRemindersSent = await processSessionReminders(now);
      const notificationsProcessed = await processPendingNotifications(now);
      const remindersSent = await processUnreadMessageReminders(now);
      return {
        skippedOverlap: false,
        notificationsProcessed,
        remindersSent,
        sessionsExpired,
        sessionRemindersSent,
        sessionsAutoCompleted,
      };
    } catch (err) {
      logger.error({ err }, 'Notification sweeper tick failed');
      return {
        skippedOverlap: false,
        notificationsProcessed: 0,
        remindersSent: 0,
        sessionsExpired: 0,
        sessionRemindersSent: 0,
        sessionsAutoCompleted: 0,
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
