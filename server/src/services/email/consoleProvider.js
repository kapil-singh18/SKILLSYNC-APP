import config from '../../config/env.js';
import logger from '../../config/logger.js';

export function createConsoleProvider() {
  if (config.isProduction) {
    throw new Error('Console email provider is forbidden in production');
  }

  return {
    name: 'console',

    async send({ to, subject, actionUrl, headers }) {
      const messageId = `console-${Date.now()}`;

      logger.info(
        {
          provider: 'console',
          messageId,
          to: to.email,
          subject,
          actionUrl: actionUrl || undefined,
          headers: headers || undefined,
        },
        `EMAIL NOT SENT (console provider)${actionUrl ? ` — Action link: ${actionUrl}` : ''}`,
      );

      return {
        sent: true,
        messageId,
      };
    },
  };
}

export default createConsoleProvider;
