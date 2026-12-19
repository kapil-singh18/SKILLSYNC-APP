import { sendError } from '../utils/response.js';

const DEFAULT_TIMEOUT_MS = 30000;

/**
 * Enforces a bounded response timeout on non-upload API requests so hung upstream
 * calls cannot hold HTTP sockets open indefinitely. Multipart file uploads bypass
 * this short limit and rely on multer size/timeout controls.
 */
export function createRequestTimeout(timeoutMs = DEFAULT_TIMEOUT_MS) {
  return function requestTimeoutMiddleware(req, res, next) {
    const contentType = String(req.headers?.['content-type'] || '').toLowerCase();
    if (contentType.startsWith('multipart/form-data')) {
      return next();
    }

    const timer = setTimeout(() => {
      if (!res.headersSent) {
        sendError(res, {
          statusCode: 504,
          code: 'REQUEST_TIMEOUT',
          message: 'The request timed out. Please try again.',
        });
      }
    }, timeoutMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }

    const clear = () => clearTimeout(timer);
    res.on('finish', clear);
    res.on('close', clear);

    return next();
  };
}

export default createRequestTimeout;
