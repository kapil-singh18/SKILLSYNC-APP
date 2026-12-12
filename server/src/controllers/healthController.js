import { getDbState } from '../config/db.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendError, sendSuccess } from '../utils/response.js';

export const getLiveness = asyncHandler(async (_req, res) => {
  return sendSuccess(res, {
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

export const getReadiness = asyncHandler(async (_req, res) => {
  const dbState = getDbState();

  if (!dbState.isConnected) {
    return sendError(res, {
      statusCode: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'Database is not connected',
      details: {
        database: dbState.status,
      },
    });
  }

  return sendSuccess(res, {
    status: 'ready',
    database: dbState.status,
    timestamp: new Date().toISOString(),
  });
});
