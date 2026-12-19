import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { verifyAccessToken } from '../utils/tokens.js';

/**
 * Strict admin gate: returns 404 NOT_FOUND for any unauthenticated, invalid,
 * unverified, suspended, or non-admin caller so admin routes stay hidden.
 */
export const requireAdminOrNotFound = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Not found', 404, 'NOT_FOUND');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError('Not found', 404, 'NOT_FOUND');
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw new AppError('Not found', 404, 'NOT_FOUND');
  }

  if (!payload?.sub || typeof payload.tv !== 'number') {
    throw new AppError('Not found', 404, 'NOT_FOUND');
  }

  const user = await User.findById(payload.sub);
  if (
    !user ||
    !user.isActive ||
    !user.emailVerified ||
    user.tokenVersion !== payload.tv ||
    user.role !== 'admin'
  ) {
    throw new AppError('Not found', 404, 'NOT_FOUND');
  }

  req.user = user;
  next();
});
