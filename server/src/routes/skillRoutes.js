import { Router } from 'express';
import { getSkillSuggestions } from '../controllers/skillController.js';
import { protect, requireVerified } from '../middleware/auth.js';
import { createSkillSuggestLimiter } from '../middleware/rateLimiter.js';
import validate from '../middleware/validate.js';
import { suggestSkillsSchema } from '../validators/profileValidator.js';

export function createSkillRoutes() {
  const router = Router();
  const suggestLimiter = createSkillSuggestLimiter(120);

  router.get(
    '/suggest',
    protect,
    requireVerified,
    suggestLimiter,
    validate(suggestSkillsSchema),
    getSkillSuggestions,
  );

  return router;
}

export default createSkillRoutes;
