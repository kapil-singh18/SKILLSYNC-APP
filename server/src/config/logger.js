import pino from 'pino';
import config from './env.js';

export function redactSecrets(input) {
  if (typeof input !== 'string' || input.length === 0) return input;
  return input
    .replace(/(mongodb(?:\+srv)?:\/\/)[^\s"'`]+/gi, '$1[REDACTED]')
    .replace(/(cloudinary:\/\/)[^\s"'`]+/gi, '$1[REDACTED]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[REDACTED]')
    .replace(/\bxkeysib-[A-Za-z0-9-]+\b/g, '[REDACTED]')
    .replace(/\bAIza[0-9A-Za-z_-]{10,}\b/g, '[REDACTED]')
    .replace(
      /((?:api[_-]?key|x-goog-api-key|secret|jwt_secret|password|authorization|cookie|token)\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi,
      '$1[REDACTED]',
    );
}

export function serializeError(err) {
  if (!err || typeof err !== 'object') return err;
  return {
    type: err.constructor?.name || err.name || 'Error',
    name: err.name || 'Error',
    message: redactSecrets(typeof err.message === 'string' ? err.message : String(err.message || '')),
    ...(err.code !== undefined ? { code: err.code } : {}),
    ...(err.statusCode !== undefined ? { statusCode: err.statusCode } : {}),
    ...(typeof err.stack === 'string' ? { stack: redactSecrets(err.stack) } : {}),
  };
}

export function createLogger({
  level = config.LOG_LEVEL,
  env = config.NODE_ENV,
  destination,
} = {}) {
  const options = {
    level,
    base: {
      service: 'skillsync-api',
      env,
    },
    serializers: {
      err: serializeError,
    },
    redact: {
      paths: [
        'headers',
        '*.headers',
        'req.headers',
        'res.headers',
        'ip',
        '*.ip',
        'remoteAddress',
        '*.remoteAddress',
        'remotePort',
        '*.remotePort',
        'authorization',
        '*.authorization',
        'cookie',
        '*.cookie',
        'password',
        '*.password',
        'passwordHash',
        '*.passwordHash',
        'token',
        '*.token',
        'accessToken',
        '*.accessToken',
        'refreshToken',
        '*.refreshToken',
        'secret',
        '*.secret',
        'apiKey',
        '*.apiKey',
        'mongoUri',
        '*.mongoUri',
      ],
      censor: '[REDACTED]',
    },
    timestamp: pino.stdTimeFunctions.isoTime,
  };

  return destination ? pino(options, destination) : pino(options);
}

const logger = createLogger();

export default logger;
