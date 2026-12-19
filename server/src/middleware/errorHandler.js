import config from '../config/env.js';
import logger, { redactSecrets } from '../config/logger.js';
import AppError from '../utils/AppError.js';
import { sendError } from '../utils/response.js';
import { formatZodIssues } from './validate.js';

export default function errorHandler(err, req, res, _next) {
  const reqLogger = req.log || logger;
  const userId = req.user?._id ? req.user._id.toString() : undefined;
  const safeMessage = redactSecrets(
    typeof err?.message === 'string' ? err.message : '',
  );

  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      reqLogger.error(
        {
          err,
          code: err.code,
          statusCode: err.statusCode,
          requestId: req.id,
          ...(userId ? { userId } : {}),
        },
        safeMessage,
      );
    } else {
      reqLogger.warn(
        {
          code: err.code,
          statusCode: err.statusCode,
          requestId: req.id,
          ...(userId ? { userId } : {}),
        },
        safeMessage,
      );
    }
    return sendError(res, {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      details: err.details,
    });
  }

  if (err?.name === 'ZodError') {
    const details = formatZodIssues(err.issues || []);
    return sendError(res, {
      statusCode: 422,
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details,
    });
  }

  if (err?.name === 'ValidationError' && err?.errors) {
    const details = Object.values(err.errors).map((fieldErr) => ({
      location: 'body',
      field: fieldErr.path,
      message: fieldErr.message,
    }));
    return sendError(res, {
      statusCode: 422,
      code: 'VALIDATION_ERROR',
      message: 'Database validation failed',
      details,
    });
  }

  if (err?.name === 'CastError') {
    return sendError(res, {
      statusCode: 400,
      code: 'INVALID_ID',
      message: `Invalid value for ${err.path || 'identifier'}`,
    });
  }

  if (err?.code === 11000) {
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    return sendError(res, {
      statusCode: 409,
      code: 'DUPLICATE_RESOURCE',
      message:
        fields.length > 0
          ? `A record with this ${fields.join(', ')} already exists`
          : 'Duplicate resource conflict',
      details: fields.map((field) => ({
        location: 'body',
        field,
        message: 'Must be unique',
      })),
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return sendError(res, {
      statusCode: 400,
      code: 'INVALID_JSON',
      message: 'Malformed JSON request payload',
    });
  }

  if (err?.type === 'entity.too.large' || err?.status === 413) {
    return sendError(res, {
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request payload exceeds the maximum allowed size.',
    });
  }

  reqLogger.error(
    {
      err,
      ...(err?.code !== undefined ? { code: err.code } : {}),
      requestId: req.id,
      ...(userId ? { userId } : {}),
    },
    'Unhandled server error',
  );

  return sendError(res, {
    statusCode: 500,
    code: 'INTERNAL_ERROR',
    message: config.isProduction
      ? 'An unexpected error occurred'
      : err?.message || 'An unexpected error occurred',
  });
}
