import { Router } from 'express';
import { CONNECTION_CREATE_RATE_LIMIT_HOUR } from '../config/matching.js';
import {
  acceptRequest,
  cancelRequest,
  createConnection,
  declineRequest,
  getCounts,
  getStatus,
  listConnections,
  listIncoming,
  listOutgoing,
  removeConnection,
} from '../controllers/connectionController.js';
import { protect, requireVerified } from '../middleware/auth.js';
import {
  createConnectionCreateLimiter,
  createCountPollLimiter,
  createNetworkReadLimiter,
} from '../middleware/rateLimiter.js';
import validate from '../middleware/validate.js';
import {
  connectionIdParamsSchema,
  createConnectionSchema,
  listConnectionsSchema,
  listRequestsSchema,
  targetUserParamsSchema,
} from '../validators/matchingValidator.js';

export function createConnectionRoutes({
  connectionCreateRateLimitMax = CONNECTION_CREATE_RATE_LIMIT_HOUR,
  countPollRateLimitMax = 120,
} = {}) {
  const router = Router();
  const createLimiter = createConnectionCreateLimiter(
    connectionCreateRateLimitMax,
  );
  const readLimiter = createNetworkReadLimiter(120);
  const countPollLimiter = createCountPollLimiter(countPollRateLimitMax);

  router.use(protect, requireVerified);

  router.post(
    '/',
    createLimiter,
    validate(createConnectionSchema),
    createConnection,
  );
  router.get(
    '/',
    readLimiter,
    validate(listConnectionsSchema),
    listConnections,
  );
  router.get(
    '/requests/incoming',
    readLimiter,
    validate(listRequestsSchema),
    listIncoming,
  );
  router.get(
    '/requests/outgoing',
    readLimiter,
    validate(listRequestsSchema),
    listOutgoing,
  );
  router.get('/counts', countPollLimiter, getCounts);
  router.get(
    '/status/:userId',
    readLimiter,
    validate(targetUserParamsSchema),
    getStatus,
  );
  router.put(
    '/:id/accept',
    readLimiter,
    validate(connectionIdParamsSchema),
    acceptRequest,
  );
  router.put(
    '/:id/decline',
    readLimiter,
    validate(connectionIdParamsSchema),
    declineRequest,
  );
  router.put(
    '/:id/cancel',
    readLimiter,
    validate(connectionIdParamsSchema),
    cancelRequest,
  );
  router.delete(
    '/:id',
    readLimiter,
    validate(connectionIdParamsSchema),
    removeConnection,
  );

  return router;
}

export default createConnectionRoutes;
