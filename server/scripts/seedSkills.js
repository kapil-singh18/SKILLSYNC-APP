import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { connectDB, disconnectDB } from '../src/config/db.js';
import logger from '../src/config/logger.js';
import Skill from '../src/models/Skill.js';
import { sanitizeText, slugifySkill } from '../src/utils/sanitize.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_SKILLS_PATH = path.resolve(__dirname, '../data/skills.json');

export async function upsertSkillsSeed(skillsList) {
  let rawSkills = skillsList;
  if (!rawSkills) {
    const fileContents = await fs.readFile(DEFAULT_SKILLS_PATH, 'utf8');
    rawSkills = JSON.parse(fileContents);
  }

  if (!Array.isArray(rawSkills)) {
    throw new Error('Skills seed file must export a JSON array of skill names.');
  }

  const ops = [];
  const seenKeys = new Set();

  for (const item of rawSkills) {
    const name = sanitizeText(item);
    const key = slugifySkill(name);
    if (!name || !key || seenKeys.has(key)) continue;
    seenKeys.add(key);

    ops.push({
      updateOne: {
        filter: { key },
        update: {
          $setOnInsert: {
            name: name.slice(0, 40),
            key,
            usageCount: 0,
          },
        },
        upsert: true,
      },
    });
  }

  if (ops.length === 0) {
    return { total: 0, inserted: 0, matched: 0 };
  }

  const result = await Skill.bulkWrite(ops, { ordered: false });

  return {
    total: ops.length,
    inserted: result.upsertedCount || 0,
    matched: result.matchedCount || 0,
  };
}

async function seedSkills() {
  await connectDB();

  try {
    const summary = await upsertSkillsSeed();
    logger.info(summary, 'Skills catalog seed completed');
    console.log(
      `Skills catalog seed complete: ${summary.total} skills processed (${summary.inserted} inserted, ${summary.matched} already present).`,
    );
  } finally {
    await disconnectDB();
  }
}

const isCliEntry =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isCliEntry) {
  seedSkills()
    .then(() => process.exit(0))
    .catch((err) => {
      logger.error({ errMessage: err?.message }, 'Skills catalog seed failed');
      console.error(`[SkillSync Skills Seed] Failed: ${err.message}`);
      process.exit(1);
    });
}
