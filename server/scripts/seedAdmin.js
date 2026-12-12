import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../src/config/db.js';
import config from '../src/config/env.js';
import logger from '../src/config/logger.js';
import User from '../src/models/User.js';
import { passwordPolicySchema } from '../src/validators/authValidator.js';

export async function upsertAdmin({ email, password }) {
  if (!email || !password) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must both be set.');
  }

  const passwordCheck = passwordPolicySchema.safeParse(password);
  if (!passwordCheck.success) {
    const reasons = passwordCheck.error.issues.map((i) => i.message).join('; ');
    throw new Error(
      `ADMIN_PASSWORD does not satisfy password policy (${reasons}).`,
    );
  }

  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await User.findOne({ email: normalizedEmail });

  if (existing) {
    existing.name = existing.name || 'SkillSync Admin';
    existing.role = 'admin';
    existing.emailVerified = true;
    existing.isActive = true;
    existing.passwordHash = passwordHash;
    existing.failedLoginAttempts = 0;
    existing.lockUntil = null;
    existing.tokenVersion += 1;
    await existing.save();
    return { action: 'updated', email: normalizedEmail, user: existing };
  }

  const created = await User.create({
    name: 'SkillSync Admin',
    email: normalizedEmail,
    passwordHash,
    role: 'admin',
    emailVerified: true,
    isActive: true,
  });
  return { action: 'created', email: normalizedEmail, user: created };
}

async function seedAdmin() {
  if (!config.ADMIN_EMAIL || !config.ADMIN_PASSWORD) {
    console.error(
      '[SkillSync Admin Seed] Refusing to run: ADMIN_EMAIL and ADMIN_PASSWORD must both be set.',
    );
    process.exit(1);
  }

  await connectDB();

  try {
    const result = await upsertAdmin({
      email: config.ADMIN_EMAIL,
      password: config.ADMIN_PASSWORD,
    });

    logger.info({ email: result.email, action: result.action }, 'Admin seed completed');
    console.log(`Admin account ${result.action} for ${result.email}`);
  } finally {
    await disconnectDB();
  }
}

const isCliEntry =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isCliEntry) {
  seedAdmin()
    .then(() => process.exit(0))
    .catch((err) => {
      logger.error({ errMessage: err?.message }, 'Admin seed failed');
      console.error(`[SkillSync Admin Seed] Failed: ${err.message}`);
      process.exit(1);
    });
}
