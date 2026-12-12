import pino from 'pino';
import config from './env.js';

const logger = pino({
  level: config.LOG_LEVEL,
  base: {
    service: 'skillsync-api',
    env: config.NODE_ENV,
  },
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
    ],
    censor: '[REDACTED]',
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

export default logger;
