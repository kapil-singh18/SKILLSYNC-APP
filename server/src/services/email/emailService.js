import config from '../../config/env.js';
import logger from '../../config/logger.js';
import { createUnsubscribeToken } from '../../utils/unsubscribeToken.js';
import createBrevoProvider from './brevoProvider.js';
import createConsoleProvider from './consoleProvider.js';
import {
  accountSuspendedTemplate,
  notificationEmailTemplate,
  passwordChangedTemplate,
  passwordResetTemplate,
  unreadMessagesReminderTemplate,
  verificationTemplate,
} from './templates.js';

function selectDefaultProvider() {
  if (config.EMAIL_PROVIDER === 'brevo') {
    return createBrevoProvider();
  }
  return createConsoleProvider();
}

export function createEmailService(provider = selectDefaultProvider()) {
  const baseClientUrl = config.CLIENT_URL.replace(/\/+$/, '');

  function buildNotificationUrls(userId) {
    const token = createUnsubscribeToken(userId);
    const unsubscribeUrl = `${baseClientUrl}/unsubscribe?token=${encodeURIComponent(token)}`;
    const manageSettingsUrl = `${baseClientUrl}/profile?tab=notifications`;
    return { unsubscribeUrl, manageSettingsUrl };
  }

  async function dispatch({
    to,
    subject,
    htmlContent,
    textContent,
    actionUrl,
    headers,
    emailType,
  }) {
    try {
      const result = await provider.send({
        to,
        subject,
        htmlContent,
        textContent,
        actionUrl,
        headers,
      });

      if (!result?.sent) {
        logger.error(
          { emailType, provider: provider.name },
          'Transactional email delivery returned sent=false',
        );
        return { sent: false };
      }

      logger.info(
        {
          emailType,
          provider: provider.name,
          messageId: result.messageId || undefined,
        },
        'Transactional email dispatched',
      );

      return {
        sent: true,
        messageId: result.messageId || null,
      };
    } catch (err) {
      logger.error(
        {
          emailType,
          provider: provider.name,
          errMessage: err?.message,
        },
        'Transactional email delivery failed',
      );
      return { sent: false };
    }
  }

  return {
    async sendVerificationEmail({ user, rawToken }) {
      const verifyUrl = `${baseClientUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;
      const template = verificationTemplate({
        name: user.name,
        verifyUrl,
      });
      return dispatch({
        to: { email: user.email, name: user.name },
        ...template,
        actionUrl: verifyUrl,
        emailType: 'verification',
      });
    },

    async sendPasswordResetEmail({ user, rawToken }) {
      const resetUrl = `${baseClientUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
      const template = passwordResetTemplate({
        name: user.name,
        resetUrl,
      });
      return dispatch({
        to: { email: user.email, name: user.name },
        ...template,
        actionUrl: resetUrl,
        emailType: 'password_reset',
      });
    },

    async sendPasswordChangedNotice({ user }) {
      const loginUrl = `${baseClientUrl}/login`;
      const template = passwordChangedTemplate({
        name: user.name,
        loginUrl,
      });
      return dispatch({
        to: { email: user.email, name: user.name },
        ...template,
        actionUrl: loginUrl,
        emailType: 'password_changed',
      });
    },

    async sendNotificationEmail({ user, notification, subject, extraLines }) {
      const { unsubscribeUrl, manageSettingsUrl } = buildNotificationUrls(user._id);
      const internalPath = notification.link?.startsWith('/')
        ? notification.link
        : '/notifications';
      const ctaUrl = `${baseClientUrl}${internalPath}`;
      const template = notificationEmailTemplate({
        name: user.name,
        title: notification.title,
        body: notification.body,
        extraLines,
        subject: subject || notification.title,
        ctaUrl,
        manageSettingsUrl,
        unsubscribeUrl,
      });
      return dispatch({
        to: { email: user.email, name: user.name },
        ...template,
        actionUrl: ctaUrl,
        headers: {
          'List-Unsubscribe': `<${unsubscribeUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
        emailType: `notification:${notification.type}`,
      });
    },

    async sendUnreadMessagesReminderEmail({
      user,
      senderFirstName,
      unreadCount,
      link = '/chat',
    }) {
      const { unsubscribeUrl, manageSettingsUrl } = buildNotificationUrls(user._id);
      const internalPath = link?.startsWith('/') ? link : '/chat';
      const ctaUrl = `${baseClientUrl}${internalPath}`;
      const template = unreadMessagesReminderTemplate({
        name: user.name,
        senderFirstName,
        unreadCount,
        ctaUrl,
        manageSettingsUrl,
        unsubscribeUrl,
      });
      return dispatch({
        to: { email: user.email, name: user.name },
        ...template,
        actionUrl: ctaUrl,
        headers: {
          'List-Unsubscribe': `<${unsubscribeUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
        emailType: 'unread_messages_reminder',
      });
    },

    async sendAccountSuspendedNotice({ user }) {
      const template = accountSuspendedTemplate({
        name: user.name,
      });
      return dispatch({
        to: { email: user.email, name: user.name },
        ...template,
        emailType: 'account_suspended',
      });
    },
  };
}

const emailService = createEmailService();

export default emailService;
