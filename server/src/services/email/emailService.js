import config from '../../config/env.js';
import logger from '../../config/logger.js';
import createBrevoProvider from './brevoProvider.js';
import createConsoleProvider from './consoleProvider.js';
import {
  passwordChangedTemplate,
  passwordResetTemplate,
  verificationTemplate,
} from './templates.js';

function selectDefaultProvider() {
  if (config.EMAIL_PROVIDER === 'brevo') {
    return createBrevoProvider();
  }
  return createConsoleProvider();
}

export function createEmailService(provider = selectDefaultProvider()) {
  async function dispatch({ to, subject, htmlContent, textContent, actionUrl, emailType }) {
    try {
      const result = await provider.send({
        to,
        subject,
        htmlContent,
        textContent,
        actionUrl,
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
      const verifyUrl = `${config.CLIENT_URL.replace(/\/+$/, '')}/verify-email?token=${encodeURIComponent(rawToken)}`;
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
      const resetUrl = `${config.CLIENT_URL.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(rawToken)}`;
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
      const loginUrl = `${config.CLIENT_URL.replace(/\/+$/, '')}/login`;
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
  };
}

const emailService = createEmailService();

export default emailService;
