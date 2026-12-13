import { Router } from 'express';
import {
  createBlock,
  listBlocks,
  removeBlock,
} from '../controllers/blockController.js';
import { protect, requireVerified } from '../middleware/auth.js';
import { createNetworkReadLimiter } from '../middleware/rateLimiter.js';
import validate from '../middleware/validate.js';
import { targetUserParamsSchema } from '../validators/matchingValidator.js';

export function createBlockRoutes() {
  const router = Router();
  const readLimiter = createNetworkReadLimiter(120);

  router.use(protect, requireVerified);

  router.get('/', readLimiter, listBlocks);
  router.post(
    '/:userId',
    readLimiter,
    validate(targetUserParamsSchema),
    createBlock,
  );
  router.delete(
    '/:userId',
    readLimiter,
    validate(targetUserParamsSchema),
    removeBlock,
  );

  return router;
}

export default createBlockRoutes;
