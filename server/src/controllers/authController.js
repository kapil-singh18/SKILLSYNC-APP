import defaultAuthService from '../services/authService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export function createAuthController(authService = defaultAuthService) {
  return {
    register: asyncHandler(async (req, res) => {
      const result = await authService.register(req.body);
      return sendSuccess(res, result, 201);
    }),

    verifyEmail: asyncHandler(async (req, res) => {
      const result = await authService.verifyEmail(req.body);
      return sendSuccess(res, result);
    }),

    resendVerification: asyncHandler(async (req, res) => {
      const result = await authService.resendVerification(req.body);
      return sendSuccess(res, result);
    }),

    login: asyncHandler(async (req, res) => {
      const result = await authService.login(req.body);
      return sendSuccess(res, result);
    }),

    forgotPassword: asyncHandler(async (req, res) => {
      const result = await authService.forgotPassword(req.body);
      return sendSuccess(res, result);
    }),

    resetPassword: asyncHandler(async (req, res) => {
      const result = await authService.resetPassword(req.body);
      return sendSuccess(res, result);
    }),

    changePassword: asyncHandler(async (req, res) => {
      const result = await authService.changePassword({
        userId: req.user._id,
        ...req.body,
      });
      return sendSuccess(res, result);
    }),

    logoutAll: asyncHandler(async (req, res) => {
      const result = await authService.logoutAll({
        userId: req.user._id,
      });
      return sendSuccess(res, result);
    }),

    getMe: asyncHandler(async (req, res) => {
      return sendSuccess(res, { user: req.user.toSafeJSON() });
    }),
  };
}

export default createAuthController;
