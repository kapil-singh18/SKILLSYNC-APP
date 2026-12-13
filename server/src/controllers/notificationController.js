import {
  deleteNotification,
  deleteReadNotifications,
  getPreferences,
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  unsubscribeByToken,
  updatePreferences,
} from '../services/notifications/notificationService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const getNotifications = asyncHandler(async (req, res) => {
  const { items, nextCursor, hasMore, meta } = await listNotifications(
    req.user._id,
    req.query,
  );
  return sendSuccess(res, { items, nextCursor, hasMore }, 200, meta);
});

export const getNotificationsUnreadCount = asyncHandler(async (req, res) => {
  const unreadCount = await getUnreadCount(req.user._id);
  return sendSuccess(res, { unreadCount });
});

export const markOneRead = asyncHandler(async (req, res) => {
  const data = await markNotificationRead(req.user._id, req.params.id);
  return sendSuccess(res, data);
});

export const markAllRead = asyncHandler(async (req, res) => {
  const data = await markAllNotificationsRead(req.user._id);
  return sendSuccess(res, data);
});

export const removeNotification = asyncHandler(async (req, res) => {
  const data = await deleteNotification(req.user._id, req.params.id);
  return sendSuccess(res, data);
});

export const clearReadNotifications = asyncHandler(async (req, res) => {
  const data = await deleteReadNotifications(req.user._id);
  return sendSuccess(res, data);
});

export const getNotificationPreferences = asyncHandler(async (req, res) => {
  const data = await getPreferences(req.user._id);
  return sendSuccess(res, data);
});

export const updateNotificationPreferences = asyncHandler(async (req, res) => {
  const data = await updatePreferences(req.user._id, req.body);
  return sendSuccess(res, data);
});

export const postUnsubscribe = asyncHandler(async (req, res) => {
  const result = await unsubscribeByToken(req.body.token);
  return sendSuccess(res, {
    unsubscribed: result.unsubscribed,
    message: 'You will no longer receive notification emails.',
  });
});
