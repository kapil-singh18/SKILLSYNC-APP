import { Router } from 'express';
import { UNSUBSCRIBE_RATE_LIMIT_MAX } from '../config/notifications.js';
import {
  clearReadNotifications,
  getNotificationPreferences,
  getNotifications,
  getNotificationsUnreadCount,
  markAllRead,
  markOneRead,
  postUnsubscribe,
  removeNotification,
  updateNotificationPreferences,
} from '../controllers/notificationController.js';
import { protect, requireVerified } from '../middleware/auth.js';
import {
  createCountPollLimiter,
  createNotificationReadLimiter,
  createUnsubscribeLimiter,
} from '../middleware/rateLimiter.js';
import validate from '../middleware/validate.js';
import {
  deleteReadNotificationsSchema,
  listNotificationsSchema,
  notificationIdParamsSchema,
  unsubscribeBodySchema,
  updatePreferencesSchema,
} from '../validators/notificationValidator.js';

export function createNotificationRoutes({
  unsubscribeRateLimitMax = UNSUBSCRIBE_RATE_LIMIT_MAX,
  countPollRateLimitMax = 120,
} = {}) {
  const router = Router();
  const readLimiter = createNotificationReadLimiter(120);
  const countPollLimiter = createCountPollLimiter(countPollRateLimitMax);
  const unsubscribeLimiter = createUnsubscribeLimiter(unsubscribeRateLimitMax);

  // Public one-click email unsubscribe endpoint (rate-limited, no auth required)
  router.post(
    '/unsubscribe',
    unsubscribeLimiter,
    validate(unsubscribeBodySchema),
    postUnsubscribe,
  );

  // All other notification routes require verified authenticated users
  router.use(protect, requireVerified);

  router.get(
    '/',
    readLimiter,
    validate(listNotificationsSchema),
    getNotifications,
  );
  router.get('/unread-count', countPollLimiter, getNotificationsUnreadCount);
  router.get('/preferences', readLimiter, getNotificationPreferences);
  router.put(
    '/preferences',
    readLimiter,
    validate(updatePreferencesSchema),
    updateNotificationPreferences,
  );
  router.post('/read-all', readLimiter, markAllRead);
  router.patch(
    '/:id/read',
    readLimiter,
    validate(notificationIdParamsSchema),
    markOneRead,
  );
  router.delete(
    '/',
    readLimiter,
    validate(deleteReadNotificationsSchema),
    clearReadNotifications,
  );
  router.delete(
    '/:id',
    readLimiter,
    validate(notificationIdParamsSchema),
    removeNotification,
  );

  return router;
}

export default createNotificationRoutes;
