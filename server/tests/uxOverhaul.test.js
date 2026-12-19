import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import User from '../src/models/User.js';
import { createEmailService } from '../src/services/email/emailService.js';
import { signAccessToken } from '../src/utils/tokens.js';

async function createUser({
  name = 'Test User',
  email = 'user@example.com',
  role = 'learner',
  emailVerified = true,
  onboarding,
} = {}) {
  const passwordHash = await bcrypt.hash('Password123', 4);
  const doc = {
    name,
    email,
    passwordHash,
    role,
    emailVerified,
    isActive: true,
  };
  if (onboarding !== undefined) {
    doc.onboarding = onboarding;
  }
  const user = await User.create(doc);
  return { user, token: signAccessToken(user) };
}

describe('UX Overhaul — Onboarding, Dashboard Summary & Email Settings Link', () => {
  let mongoServer;
  let sentEmails;
  let emailService;
  let app;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  beforeEach(async () => {
    await User.deleteMany({});
    sentEmails = [];
    emailService = createEmailService({
      name: 'mock',
      async send(payload) {
        sentEmails.push(payload);
        return { sent: true, messageId: 'mock-1' };
      },
    });
    app = createApp({ emailService });
  });

  it('sets onboarding status to pending on new registration and treats legacy users without field as completed', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      name: 'New Learner',
      email: 'newlearner@example.com',
      password: 'Password123',
      role: 'learner',
    });
    expect(regRes.status).toBe(201);
    const created = await User.findOne({ email: 'newlearner@example.com' }).lean();
    expect(created.onboarding).toEqual({ status: 'pending', step: 0 });

    // Simulate legacy Mongo document with no onboarding field
    const legacy = await User.collection.insertOne({
      name: 'Legacy User',
      email: 'legacy@example.com',
      passwordHash: await bcrypt.hash('Password123', 4),
      role: 'learner',
      emailVerified: true,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const legacyDoc = await User.findById(legacy.insertedId);
    const legacyToken = signAccessToken(legacyDoc);
    const profileRes = await request(app)
      .get('/api/profile')
      .set('Authorization', `Bearer ${legacyToken}`);
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.onboarding.status).toBe('completed');
  });

  it('validates and updates onboarding via PATCH /api/profile/onboarding', async () => {
    const { token } = await createUser({
      email: 'onboard@example.com',
      onboarding: { status: 'pending', step: 0 },
    });

    const emptyRes = await request(app)
      .patch('/api/profile/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(emptyRes.status).toBe(422);

    const badRes = await request(app)
      .patch('/api/profile/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'pending', extra: true });
    expect(badRes.status).toBe(422);

    const stepRes = await request(app)
      .patch('/api/profile/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .send({ step: 2 });
    expect(stepRes.status).toBe(200);
    expect(stepRes.body.data.onboarding).toEqual({ status: 'pending', step: 2 });

    const doneRes = await request(app)
      .patch('/api/profile/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'completed', step: 4 });
    expect(doneRes.status).toBe(200);
    expect(doneRes.body.data.onboarding).toEqual({ status: 'completed', step: 4 });
  });

  it('returns role-scoped sections from GET /api/dashboard/summary and enforces auth/verification', async () => {
    const unauthRes = await request(app).get('/api/dashboard/summary');
    expect(unauthRes.status).toBe(401);

    const unverified = await createUser({
      email: 'unver@example.com',
      emailVerified: false,
    });
    const unverifiedRes = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${unverified.token}`);
    expect(unverifiedRes.status).toBe(403);

    const learner = await createUser({ email: 'learner@example.com', role: 'learner' });
    const learnerRes = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${learner.token}`);
    expect(learnerRes.status).toBe(200);
    const learnerData = learnerRes.body.data;
    for (const key of [
      'profile',
      'stats',
      'learning',
      'matches',
      'jobs',
      'session',
      'tasks',
      'applications',
      'activity',
    ]) {
      expect(learnerData[key]?.ok).toBe(true);
    }
    expect(learnerData.mentorDesk).toBeUndefined();
    expect(learnerData.admin).toBeUndefined();
    expect(JSON.stringify(learnerData)).not.toContain('learner@example.com');

    const mentor = await createUser({ email: 'mentor@example.com', role: 'mentor' });
    const mentorRes = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${mentor.token}`);
    expect(mentorRes.status).toBe(200);
    expect(mentorRes.body.data.mentorDesk?.ok).toBe(true);
    expect(mentorRes.body.data.admin).toBeUndefined();

    const admin = await createUser({ email: 'admin@example.com', role: 'admin' });
    const adminRes = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.admin?.ok).toBe(true);
  });

  it('isolates section errors and timeouts in dashboard summary', async () => {
    const isolatedApp = createApp({
      emailService,
      dashboardSectionTimeoutMs: 50,
      dashboardSectionRunners: {
        learning: async () => {
          throw new Error('DB blip');
        },
        jobs: async () =>
          new Promise((resolve) => {
            setTimeout(() => resolve({ savedCount: 0, recentCached: [] }), 200);
          }),
      },
    });

    const { token } = await createUser({ email: 'iso@example.com', role: 'learner' });
    const res = await request(isolatedApp)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.profile.ok).toBe(true);
    expect(res.body.data.learning).toEqual({
      ok: false,
      error: { code: 'SECTION_ERROR' },
    });
    expect(res.body.data.jobs).toEqual({
      ok: false,
      error: { code: 'SECTION_TIMEOUT' },
    });
  });

  it('links notification emails to /settings/notifications', async () => {
    const result = await emailService.sendNotificationEmail({
      user: { _id: new mongoose.Types.ObjectId(), name: 'Alex', email: 'alex@example.com' },
      notification: {
        title: 'New request',
        body: 'You have a new mentorship request.',
        link: '/network?tab=requests',
      },
      subject: 'SkillSync notification',
    });

    expect(result.sent).toBe(true);
    expect(sentEmails.length).toBe(1);
    expect(sentEmails[0].htmlContent).toContain('/settings/notifications');
    expect(sentEmails[0].textContent).toContain('/settings/notifications');
  });
});
