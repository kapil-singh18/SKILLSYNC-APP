import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { verifyAccessToken } from '../utils/tokens.js';

export const protect = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    if (err?.name === 'TokenExpiredError') {
      throw new AppError('Your session has expired', 401, 'TOKEN_EXPIRED');
    }
    throw new AppError('Invalid authentication token', 401, 'INVALID_TOKEN');
  }

  if (!payload?.sub || typeof payload.tv !== 'number') {
    throw new AppError('Invalid authentication token', 401, 'INVALID_TOKEN');
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  if (!user.isActive) {
    throw new AppError('This account has been disabled', 403, 'ACCOUNT_DISABLED');
  }

  if (user.tokenVersion !== payload.tv) {
    throw new AppError('Your session has been revoked', 401, 'TOKEN_REVOKED');
  }

  req.user = user;
  next();
});

export function requireVerified(req, _res, next) {
  if (!req.user) {
    return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
  }

  if (!req.user.emailVerified) {
    return next(
      new AppError(
        'Please verify your email address before continuing',
        403,
        'EMAIL_NOT_VERIFIED',
      ),
    );
  }

  return next();
}

export function authorize(...roles) {
  return function authorizeMiddleware(req, _res, next) {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    if (!roles.includes(req.user.role)) {
      return next(
        new AppError(
          'You do not have permission to access this resource',
          403,
          'FORBIDDEN',
        ),
      );
    }

    return next();
  };
}
