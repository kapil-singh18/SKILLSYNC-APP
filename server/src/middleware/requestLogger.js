import crypto from 'node:crypto';
import pinoHttp from 'pino-http';
import logger, { redactSecrets, serializeError } from '../config/logger.js';

export function extractPathWithoutQuery(req) {
  const rawUrl = req.originalUrl || req.url || '/';
  const queryIdx = rawUrl.indexOf('?');
  return queryIdx === -1 ? rawUrl : rawUrl.slice(0, queryIdx);
}

export function createRequestLogger({
  customLogger = logger,
  stream,
} = {}) {
  const options = {
    logger: customLogger,
    quietReqLogger: true,
    quietResLogger: true,
    customAttributeKeys: {
      reqId: 'requestId',
      responseTime: 'responseTime',
    },
    genReqId(req, res) {
      const existingId = req.headers['x-request-id'];
      const id =
        typeof existingId === 'string' && existingId.trim().length > 0
          ? existingId.trim()
          : crypto.randomUUID();
      res.setHeader('X-Request-Id', id);
      return id;
    },
    serializers: {
      req(req) {
        return {
          method: req.method,
          path: extractPathWithoutQuery(req),
        };
      },
      res(res) {
        return {
          status: res.statusCode,
        };
      },
      err: serializeError,
    },
    customLogLevel(_req, res, err) {
      if (err || res.statusCode >= 500) return 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
    customSuccessObject(req, res, val) {
      return {
        method: req.method,
        path: extractPathWithoutQuery(req),
        status: res.statusCode,
        responseTime: val.responseTime,
        ...(req.user?._id ? { userId: req.user._id.toString() } : {}),
      };
    },
    customErrorObject(req, res, _error, val) {
      return {
        method: req.method,
        path: extractPathWithoutQuery(req),
        status: res.statusCode,
        responseTime: val.responseTime,
        ...(req.user?._id ? { userId: req.user._id.toString() } : {}),
        err: serializeError(val.err),
      };
    },
    customSuccessMessage(req, res) {
      return `${req.method} ${extractPathWithoutQuery(req)} ${res.statusCode}`;
    },
    customErrorMessage(req, res, err) {
      return `${req.method} ${extractPathWithoutQuery(req)} ${res.statusCode} - ${redactSecrets(err?.message || '')}`;
    },
  };

  return stream ? pinoHttp(options, stream) : pinoHttp(options);
}

const requestLogger = createRequestLogger();

export default requestLogger;
