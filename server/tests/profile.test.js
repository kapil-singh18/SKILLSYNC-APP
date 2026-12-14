import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { upsertSkillsSeed } from '../scripts/seedSkills.js';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import Skill from '../src/models/Skill.js';
import User from '../src/models/User.js';
import { createEmailService } from '../src/services/email/emailService.js';
import { createUploadService } from '../src/services/uploadService.js';
import { signAccessToken } from '../src/utils/tokens.js';

function makePngBuffer(size = 64) {
  const buf = Buffer.alloc(size, 0);
  // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  return buf;
}

function makeJpegBuffer(size = 64) {
  const buf = Buffer.alloc(size, 0);
  // JPEG magic bytes: FF D8 FF E0
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]).copy(buf, 0);
  return buf;
}

function makeWebpBuffer(size = 64) {
  const buf = Buffer.alloc(size, 0);
  Buffer.from('RIFF', 'ascii').copy(buf, 0);
  Buffer.from('WEBP', 'ascii').copy(buf, 8);
  return buf;
}

async function createVerifiedUser({
  name = 'Alex Rivera',
  email = 'alex@example.com',
  role = 'learner',
  emailVerified = true,
  isActive = true,
  profile = {},
} = {}) {
  const passwordHash = await bcrypt.hash('Password123', 4);
  const user = await User.create({
    name,
    email,
    passwordHash,
    role,
    emailVerified,
    isActive,
    profile,
  });
  const token = signAccessToken(user);
  return { user, token };
}

describe('Module 3: Profiles, Role Switching, Avatar Upload & Skills Catalog', () => {
  let mongoServer;
  let emailService;
  let uploadedCalls;
  let destroyedCalls;
  let mockCloudinary;
  let app;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Skill.deleteMany({})]);
    uploadedCalls = [];
    destroyedCalls = [];

    emailService = createEmailService({
      name: 'mock',
      async send() {
        return { sent: true, messageId: 'mock-1' };
      },
    });

    mockCloudinary = {
      uploader: {
        upload_stream(options, callback) {
          const chunks = [];
          return {
            end(buffer) {
              chunks.push(buffer);
              uploadedCalls.push({ options, size: buffer.length });
              callback(null, {
                secure_url: `https://res.cloudinary.com/demo/image/upload/v1/${options.folder}/${options.public_id}.webp`,
                public_id: `${options.folder}/${options.public_id}`,
              });
            },
          };
        },
        async destroy(publicId, options) {
          destroyedCalls.push({ publicId, options });
          return { result: 'ok' };
        },
      },
    };

    app = createApp({
      emailService,
      uploadService: createUploadService(mockCloudinary),
      authRateLimitMax: 200,
      avatarRateLimitMax: 10,
    });
  });

  test('env.js requires Cloudinary credentials in production and treats them as optional in non-production', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        MONGO_URI: [
          'mongodb+srv://',
          'testuser',
          ':',
          'not-a-real-password',
          '@example.invalid/skillsync',
        ].join(''),
        CLIENT_URL: 'https://skillsync.app',
        JWT_SECRET: 'a-very-secure-secret-that-is-at-least-32-chars',
        EMAIL_PROVIDER: 'brevo',
        BREVO_API_KEY: 'test-key',
        EMAIL_FROM_ADDRESS: 'noreply@skillsync.app',
      }),
    ).toThrow(/CLOUDINARY_CLOUD_NAME.*CLOUDINARY_API_KEY.*CLOUDINARY_API_SECRET/s);

    const devConfig = parseEnv({
      NODE_ENV: 'development',
      MONGO_URI: 'mongodb://localhost:27017/skillsync',
      CLIENT_URL: 'http://localhost:3000',
      JWT_SECRET: 'a-very-secure-secret-that-is-at-least-32-chars',
      EMAIL_PROVIDER: 'console',
    });
    expect(devConfig.isCloudinaryConfigured).toBe(false);
  });

  test('avatar endpoints return 503 SERVICE_NOT_CONFIGURED when Cloudinary env vars are missing in non-production', async () => {
    const unconfiguredApp = createApp({
      emailService,
      uploadService: createUploadService(null),
      authRateLimitMax: 200,
    });

    const { token } = await createVerifiedUser({ email: 'noconfig@example.com' });

    const uploadRes = await request(unconfiguredApp)
      .post('/api/profile/avatar')
      .set('Authorization', `Bearer ${token}`)
      .attach('avatar', makePngBuffer(), {
        filename: 'avatar.png',
        contentType: 'image/png',
      });

    expect(uploadRes.status).toBe(503);
    expect(uploadRes.body.error.code).toBe('SERVICE_NOT_CONFIGURED');

    const deleteRes = await request(unconfiguredApp)
      .delete('/api/profile/avatar')
      .set('Authorization', `Bearer ${token}`);

    expect(deleteRes.status).toBe(503);
    expect(deleteRes.body.error.code).toBe('SERVICE_NOT_CONFIGURED');
  });

  test('GET /api/profile returns own profile and completeness, and PUT /api/profile validates strictly and sanitizes inputs', async () => {
    const { user, token } = await createVerifiedUser({
      profile: {
        skills: [
          {
            name: 'TypeScript',
            key: 'typescript',
            level: 'advanced',
            verified: true,
            verifiedAt: new Date('2026-01-01T00:00:00Z'),
          },
        ],
      },
    });

    const initialRes = await request(app)
      .get('/api/profile')
      .set('Authorization', `Bearer ${token}`);
    expect(initialRes.status).toBe(200);
    expect(initialRes.body.data.completeness.percent).toBe(0);
    expect(initialRes.body.data.completeness.missing.length).toBe(10);

    // Reject mass assignment of forbidden keys
    const massAssignRes = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ role: 'admin', headline: 'Hacker' });
    expect(massAssignRes.status).toBe(422);
    expect(massAssignRes.body.error.code).toBe('VALIDATION_ERROR');

    // Reject client setting skill.verified
    const verifiedAttemptRes = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        skills: [{ name: 'React', level: 'advanced', verified: true }],
      });
    expect(verifiedAttemptRes.status).toBe(422);

    // Reject invalid timezone and links
    const invalidFieldsRes = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        timezone: 'Mars/Olympus',
        links: {
          github: 'http://github.com/alex',
          linkedin: 'https://linkedin.com/company/acme',
          portfolio: 'ftp://alex.dev',
        },
      });
    expect(invalidFieldsRes.status).toBe(422);
    expect(invalidFieldsRes.body.error.details.length).toBeGreaterThanOrEqual(4);

    // Reject learner editing mentor block directly via PUT /api/profile
    const learnerMentorEditRes = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        mentor: { expertise: ['React'], yearsOfExperience: 2, statement: 'x'.repeat(35) },
      });
    expect(learnerMentorEditRes.status).toBe(403);

    // Valid update preserves existing server-verified status on TypeScript and strips HTML
    const updateRes = await request(app)
      .put('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: '<b>Alex Rivera</b>',
        headline: 'Full-stack engineer <script>alert(1)</script>',
        bio: 'Building collaborative learning tools and scalable APIs.',
        location: 'Toronto, Canada',
        timezone: 'America/Toronto',
        education: {
          institution: 'University of Toronto',
          fieldOfStudy: 'Computer Science',
          graduationYear: 2024,
        },
        skills: [
          { name: 'TypeScript', level: 'advanced' },
          { name: 'Node.js', level: 'advanced' },
          { name: 'MongoDB', level: 'intermediate' },
        ],
        interests: ['Distributed Systems', 'Open Source'],
        learningGoals: ['Master Kubernetes scheduling'],
        availability: [
          { day: 'mon', slot: 'evening' },
          { day: 'mon', slot: 'evening' },
          { day: 'wed', slot: 'evening' },
          { day: 'sat', slot: 'morning' },
        ],
        links: {
          github: 'https://github.com/alexrivera',
          linkedin: 'https://www.linkedin.com/in/alexrivera',
          portfolio: 'https://alexrivera.dev',
        },
        isDiscoverable: true,
      });

    expect(updateRes.status).toBe(200);
    const { profile, completeness, user: safeUser } = updateRes.body.data;
    expect(safeUser.name).toBe('Alex Rivera');
    expect(profile.headline).toBe('Full-stack engineer alert(1)');
    expect(profile.availability).toHaveLength(3); // deduplicated
    const tsSkill = profile.skills.find((s) => s.key === 'typescript');
    const nodeSkill = profile.skills.find((s) => s.key === 'nodejs');
    expect(tsSkill.verified).toBe(true);
    expect(tsSkill.verifiedAt).toBeTruthy();
    expect(nodeSkill.verified).toBe(false);
    expect(nodeSkill.verifiedAt).toBeNull();
    // All items complete except avatar (10 pts) -> 90%
    expect(completeness.percent).toBe(90);
    expect(completeness.missing.map((m) => m.key)).toEqual(['avatar']);

    // Newly added skills upserted into Skill catalog
    const catalogNode = await Skill.findOne({ key: 'nodejs' });
    expect(catalogNode).toBeTruthy();
    expect(catalogNode.usageCount).toBe(1);

    const dbUser = await User.findById(user._id);
    expect(dbUser.profile.skills).toHaveLength(3);
  });

  test('PUT /api/profile/role enforces mentor requirements, preserves mentor data on learner switchback, and blocks admins', async () => {
    const { user, token } = await createVerifiedUser({
      email: 'mentorflow@example.com',
    });

    // Missing mentor fields rejected with 422 listing missing fields
    const failRes = await request(app)
      .put('/api/profile/role')
      .set('Authorization', `Bearer ${token}`)
      .send({
        role: 'mentor',
        mentor: {
          expertise: [],
          statement: 'Too short',
        },
      });
    expect(failRes.status).toBe(422);
    const failedFields = failRes.body.error.details.map((d) => d.field);
    expect(failedFields).toEqual(
      expect.arrayContaining([
        'mentor.expertise',
        'mentor.yearsOfExperience',
        'mentor.statement',
      ]),
    );

    // Valid switch to mentor succeeds
    const mentorRes = await request(app)
      .put('/api/profile/role')
      .set('Authorization', `Bearer ${token}`)
      .send({
        role: 'mentor',
        mentor: {
          expertise: ['System Design', 'TypeScript'],
          yearsOfExperience: 6,
          statement:
            'I help mid-level engineers level up in backend architecture and distributed systems.',
          acceptingMentees: true,
        },
      });
    expect(mentorRes.status).toBe(200);
    expect(mentorRes.body.data.user.role).toBe('mentor');

    // Public profile includes mentor block while role is mentor
    const publicAsMentor = await request(app)
      .get(`/api/users/${user._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(publicAsMentor.status).toBe(200);
    expect(publicAsMentor.body.data.user.profile.mentor).toBeDefined();
    expect(publicAsMentor.body.data.user.profile.mentor.yearsOfExperience).toBe(6);

    // Switch back to learner preserves mentor data in DB while hiding it publicly
    const backToLearnerRes = await request(app)
      .put('/api/profile/role')
      .set('Authorization', `Bearer ${token}`)
      .send({ role: 'learner' });
    expect(backToLearnerRes.status).toBe(200);
    expect(backToLearnerRes.body.data.user.role).toBe('learner');

    const dbUser = await User.findById(user._id);
    expect(dbUser.profile.mentor.expertise).toEqual(['System Design', 'TypeScript']);

    const publicAsLearner = await request(app)
      .get(`/api/users/${user._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(publicAsLearner.status).toBe(200);
    expect(publicAsLearner.body.data.user.profile.mentor).toBeUndefined();

    // Admin cannot switch role
    const { token: adminToken } = await createVerifiedUser({
      email: 'admin-role@example.com',
      role: 'admin',
    });
    const adminSwitchRes = await request(app)
      .put('/api/profile/role')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'learner' });
    expect(adminSwitchRes.status).toBe(403);
  });

  test('avatar upload verifies magic bytes, size limit, deletes old/current avatar, and enforces rate limit', async () => {
    const { user, token } = await createVerifiedUser({
      email: 'avatar@example.com',
    });

    // Spoofed text file labeled as image/png rejected by magic-byte check
    const spoofedRes = await request(app)
      .post('/api/profile/avatar')
      .set('Authorization', `Bearer ${token}`)
      .attach('avatar', Buffer.from('not really a png file payload!'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });
    expect(spoofedRes.status).toBe(422);
    expect(spoofedRes.body.error.code).toBe('INVALID_IMAGE_FILE');

    // Oversized file > 2MB rejected
    const oversizedRes = await request(app)
      .post('/api/profile/avatar')
      .set('Authorization', `Bearer ${token}`)
      .attach('avatar', makePngBuffer(2 * 1024 * 1024 + 64), {
        filename: 'big.png',
        contentType: 'image/png',
      });
    expect(oversizedRes.status).toBe(422);
    expect(oversizedRes.body.error.code).toBe('FILE_TOO_LARGE');

    // Valid PNG, JPEG, and WebP succeed
    const pngRes = await request(app)
      .post('/api/profile/avatar')
      .set('Authorization', `Bearer ${token}`)
      .attach('avatar', makePngBuffer(), {
        filename: 'ok.png',
        contentType: 'image/png',
      });
    expect(pngRes.status).toBe(200);
    expect(pngRes.body.data.user.avatarUrl).toContain(user._id.toString());
    expect(uploadedCalls).toHaveLength(1);

    const jpgRes = await request(app)
      .post('/api/profile/avatar')
      .set('Authorization', `Bearer ${token}`)
      .attach('avatar', makeJpegBuffer(), {
        filename: 'ok.jpg',
        contentType: 'image/jpeg',
      });
    expect(jpgRes.status).toBe(200);

    const webpRes = await request(app)
      .post('/api/profile/avatar')
      .set('Authorization', `Bearer ${token}`)
      .attach('avatar', makeWebpBuffer(), {
        filename: 'ok.webp',
        contentType: 'image/webp',
      });
    expect(webpRes.status).toBe(200);

    // Delete avatar calls Cloudinary destroy and clears URL
    const delRes = await request(app)
      .delete('/api/profile/avatar')
      .set('Authorization', `Bearer ${token}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.user.avatarUrl).toBe('');
    expect(destroyedCalls).toHaveLength(1);
    expect(destroyedCalls[0].publicId).toBe(`skillsync/avatars/${user._id}`);

    // Remaining uploads up to 10/hr then 11th returns 429
    // We already performed 3 valid uploads above (spoofed/oversized were after rate limiter? Yes, 5 hit limiter!)
    for (let i = 0; i < 5; i += 1) {
      const ok = await request(app)
        .post('/api/profile/avatar')
        .set('Authorization', `Bearer ${token}`)
        .attach('avatar', makePngBuffer(), {
          filename: 'ok.png',
          contentType: 'image/png',
        });
      expect(ok.status).toBe(200);
    }

    const rateLimited = await request(app)
      .post('/api/profile/avatar')
      .set('Authorization', `Bearer ${token}`)
      .attach('avatar', makePngBuffer(), {
        filename: 'ok.png',
        contentType: 'image/png',
      });
    expect(rateLimited.status).toBe(429);
    expect(rateLimited.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
  });

  test('skills seed is idempotent and /api/skills/suggest searches by prefix sorted by popularity', async () => {
    const firstSeed = await upsertSkillsSeed();
    expect(firstSeed.total).toBeGreaterThanOrEqual(150);
    expect(firstSeed.inserted).toBe(firstSeed.total);

    const secondSeed = await upsertSkillsSeed();
    expect(secondSeed.inserted).toBe(0);
    expect(secondSeed.matched).toBe(firstSeed.total);

    await Skill.updateOne({ key: 'typescript' }, { $set: { usageCount: 42 } });
    await Skill.updateOne({ key: 'tailwind-css' }, { $set: { usageCount: 15 } });

    const { token } = await createVerifiedUser({ email: 'skills@example.com' });

    const shortRes = await request(app)
      .get('/api/skills/suggest?q=t')
      .set('Authorization', `Bearer ${token}`);
    expect(shortRes.status).toBe(422);

    const suggestRes = await request(app)
      .get('/api/skills/suggest?q=ty')
      .set('Authorization', `Bearer ${token}`);
    expect(suggestRes.status).toBe(200);
    expect(suggestRes.body.data.skills.length).toBeGreaterThanOrEqual(1);
    expect(suggestRes.body.data.skills[0].key).toBe('typescript');
  });

  test('GET /api/users/:id enforces visibility, 404 handling, and strict toPublicJSON whitelist', async () => {
    const { token: viewerToken } = await createVerifiedUser({
      email: 'viewer@example.com',
    });
    const { user: hiddenUser, token: ownerToken } = await createVerifiedUser({
      name: 'Private User',
      email: 'private@example.com',
      profile: {
        headline: 'Hidden bio',
        isDiscoverable: false,
        avatar: {
          url: 'https://res.cloudinary.com/demo/avatar.webp',
          publicId: 'skillsync/avatars/secret-public-id',
        },
      },
    });
    const { user: unverifiedUser } = await createVerifiedUser({
      email: 'unverified@example.com',
      emailVerified: false,
    });
    const { user: inactiveUser } = await createVerifiedUser({
      email: 'inactive@example.com',
      isActive: false,
    });

    // Viewer gets 404 for non-discoverable, unverified, inactive, and nonexistent IDs
    const hiddenForViewer = await request(app)
      .get(`/api/users/${hiddenUser._id}`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(hiddenForViewer.status).toBe(404);

    const unverifiedRes = await request(app)
      .get(`/api/users/${unverifiedUser._id}`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(unverifiedRes.status).toBe(404);

    const inactiveRes = await request(app)
      .get(`/api/users/${inactiveUser._id}`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(inactiveRes.status).toBe(404);

    const nonexistentRes = await request(app)
      .get(`/api/users/${new mongoose.Types.ObjectId()}`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(nonexistentRes.status).toBe(404);

    // Owner can view their own non-discoverable public profile, strictly whitelisted
    const ownerViewRes = await request(app)
      .get(`/api/users/${hiddenUser._id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerViewRes.status).toBe(200);
    const pub = ownerViewRes.body.data.user;
    expect(Object.keys(pub).sort()).toEqual([
      'createdAt',
      'id',
      'name',
      'profile',
      'role',
    ]);
    expect(pub).not.toHaveProperty('email');
    expect(pub).not.toHaveProperty('passwordHash');
    expect(pub).not.toHaveProperty('tokenVersion');
    expect(pub).not.toHaveProperty('isActive');
    expect(pub).not.toHaveProperty('emailVerified');
    expect(pub.profile).not.toHaveProperty('isDiscoverable');
    expect(pub.profile.avatar).toEqual({
      url: 'https://res.cloudinary.com/demo/avatar.webp',
    });
    expect(pub.profile.avatar).not.toHaveProperty('publicId');
  });
});
