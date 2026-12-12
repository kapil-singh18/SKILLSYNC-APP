import { Router } from 'express';
import { getPublicProfile } from '../controllers/userController.js';
import { protect, requireVerified } from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { userIdParamsSchema } from '../validators/profileValidator.js';

export function createUserRoutes() {
  const router = Router();

  router.get(
    '/:id',
    protect,
    requireVerified,
    validate(userIdParamsSchema),
    getPublicProfile,
  );

  return router;
}

export default createUserRoutes;
