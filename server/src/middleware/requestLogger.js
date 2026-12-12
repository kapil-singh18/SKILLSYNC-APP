import crypto from 'node:crypto';
import pinoHttp from 'pino-http';
import logger from '../config/logger.js';

const requestLogger = pinoHttp({
  logger,
  genReqId(req, res) {
    const existingId = req.headers['x-request-id'];
    const id =
      typeof existingId === 'string' && existingId.trim().length > 0
        ? existingId.trim()
        : crypto.randomUUID();
    res.setHeader('X-Request-Id', id);
    return id;
  },
  customLogLevel(_req, res, err) {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
  customSuccessMessage(req, res) {
    return `${req.method} ${req.originalUrl} ${res.statusCode}`;
  },
  customErrorMessage(req, res, err) {
    return `${req.method} ${req.originalUrl} ${res.statusCode} - ${err.message}`;
  },
});

export default requestLogger;
