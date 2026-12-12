import { upsertSkillsSeed } from '../../scripts/seedSkills.js';
import logger from '../config/logger.js';
import Skill from '../models/Skill.js';

/**
 * Ensures the reference skills catalog is populated on server startup in all
 * environments without overwriting existing records or usage counts.
 */
export async function ensureSkillsBootstrapped() {
  const existingCount = await Skill.countDocuments();
  if (existingCount > 0) {
    logger.info(
      { existingCount },
      'Skills catalog bootstrap skipped (collection already populated)',
    );
    return { skipped: true, existingCount, inserted: 0 };
  }

  const summary = await upsertSkillsSeed();
  logger.info(
    { total: summary.total, inserted: summary.inserted },
    'Skills catalog bootstrapped from server/data/skills.json',
  );
  return { skipped: false, existingCount: 0, ...summary };
}
