import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import express from 'express';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { authorize, protect, requireVerified } from '../src/middleware/auth.js';
import errorHandler from '../src/middleware/errorHandler.js';
import User from '../src/models/User.js';
import { createEmailService } from '../src/services/email/emailService.js';

const SECRET_FIELDS = [
  'passwordHash',
  'emailVerificationTokenHash',
  'emailVerificationExpires',
  'passwordResetTokenHash',
  'passwordResetExpires',
  'tokenVersion',
  'failedLoginAttempts',
  'lockUntil',
];

function expectNoSecretFields(obj) {
  for (const field of SECRET_FIELDS) {
    expect(obj).not.toHaveProperty(field);
  }
}

function extractTokenFromUrl(url) {
  const parsed = new URL(url);
  return parsed.searchParams.get('token');
}

describe('Module 2: Authentication & Transactional Email', () => {
  let mongoServer;
  let sentEmails;
  let shouldFailEmail;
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
    await User.deleteMany({});
    sentEmails = [];
    shouldFailEmail = false;

    const mockProvider = {
      name: 'mock-test',
      async send(payload) {
        if (shouldFailEmail) {
          throw new Error('Simulated provider outage');
        }
        sentEmails.push(payload);
        return { sent: true, messageId: `mock-${sentEmails.length}` };
      },
    };

    const emailService = createEmailService(mockProvider);
    app = createApp({ emailService, authRateLimitMax: 200 });
  });

  test('env.js fails fast in production when EMAIL_PROVIDER is console or Brevo keys are missing', () => {
    const fakeMongoUri = [
      'mongodb+srv://',
      'testuser',
      ':',
      'not-a-real-password',
      '@example.invalid/skillsync',
    ].join('');

    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        MONGO_URI: fakeMongoUri,
        CLIENT_URL: 'https://skillsync.app',
        JWT_SECRET: 'a-very-secure-secret-that-is-at-least-32-chars',
        EMAIL_PROVIDER: 'console',
      }),
    ).toThrow(/EMAIL_PROVIDER.*BREVO_API_KEY.*EMAIL_FROM_ADDRESS/s);

    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        MONGO_URI: fakeMongoUri,
        CLIENT_URL: 'https://skillsync.app',
        JWT_SECRET: 'a-very-secure-secret-that-is-at-least-32-chars',
        EMAIL_PROVIDER: 'brevo',
      }),
    ).toThrow(/BREVO_API_KEY.*EMAIL_FROM_ADDRESS/s);
  });

  test('register validates password rules, forces role=learner, hashes token, and rejects duplicates', async () => {
    const invalidRes = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'alex@example.com',
      password: 'alex@example.com',
    });
    expect(invalidRes.status).toBe(422);
    expect(invalidRes.body.error.code).toBe('VALIDATION_ERROR');

    const over72Bytes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Alex Rivera',
        email: 'alex@example.com',
        password: `${'a'.repeat(72)}1`,
      });
    expect(over72Bytes.status).toBe(422);

    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Alex Rivera',
      email: 'Alex@Example.com',
      password: 'Password123',
      role: 'admin',
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.success).toBe(true);
    expect(regRes.body.data.emailSent).toBe(true);
    expect(regRes.body.data.user.role).toBe('learner');
    expect(regRes.body.data.user.email).toBe('alex@example.com');
    expectNoSecretFields(regRes.body.data.user);

    const dbUser = await User.findOne({ email: 'alex@example.com' }).select(
      '+passwordHash +emailVerificationTokenHash',
    );
    expect(dbUser).toBeTruthy();
    expect(sentEmails).toHaveLength(1);
    const rawToken = extractTokenFromUrl(sentEmails[0].actionUrl);
    expect(rawToken).toBeTruthy();
    expect(dbUser.emailVerificationTokenHash).not.toBe(rawToken);
    expect(dbUser.emailVerificationTokenHash).toBe(
      crypto.createHash('sha256').update(rawToken).digest('hex'),
    );

    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'Other Person',
      email: 'alex@example.com',
      password: 'Password123',
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.success).toBe(false);
    expect(dupRes.body.error.details).toBeUndefined();
  });

  test('register surfaces emailSent=false when email provider fails', async () => {
    shouldFailEmail = true;
    const res = await request(app).post('/api/auth/register').send({
      name: 'Sam Lee',
      email: 'sam@example.com',
      password: 'Password123',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.emailSent).toBe(false);
    expect(res.body.data.emailErrorCode).toBe('EMAIL_SEND_FAILED');
  });

  test('verify-email handles valid token, rejects reused token, rejects expired token, and resend enforces 60s cooldown', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Jordan Kim',
      email: 'jordan@example.com',
      password: 'Password123',
    });

    const rawToken1 = extractTokenFromUrl(sentEmails[0].actionUrl);

    // Resend within 60s returns generic 200 without sending duplicate email
    const resendCooldownRes = await request(app)
      .post('/api/auth/resend-verification')
      .send({ email: 'jordan@example.com' });
    expect(resendCooldownRes.status).toBe(200);
    expect(sentEmails).toHaveLength(1);

    // Unknown email resend returns identical generic response
    const resendUnknownRes = await request(app)
      .post('/api/auth/resend-verification')
      .send({ email: 'nobody@example.com' });
    expect(resendUnknownRes.status).toBe(200);
    expect(resendUnknownRes.body).toEqual(resendCooldownRes.body);

    // Verify succeeds
    const verifyRes = await request(app)
      .post('/api/auth/verify-email')
      .send({ token: rawToken1 });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.alreadyVerified).toBe(false);

    // Reused token rejected
    const reuseRes = await request(app)
      .post('/api/auth/verify-email')
      .send({ token: rawToken1 });
    expect(reuseRes.status).toBe(400);
    expect(reuseRes.body.error.code).toBe('INVALID_OR_EXPIRED_TOKEN');

    // Expired token rejected
    await request(app).post('/api/auth/register').send({
      name: 'Expired User',
      email: 'expired@example.com',
      password: 'Password123',
    });
    const expiredRawToken = extractTokenFromUrl(sentEmails[1].actionUrl);
    await User.updateOne(
      { email: 'expired@example.com' },
      { emailVerificationExpires: new Date(Date.now() - 1000) },
    );

    const expiredRes = await request(app)
      .post('/api/auth/verify-email')
      .send({ token: expiredRawToken });
    expect(expiredRes.status).toBe(400);
    expect(expiredRes.body.error.code).toBe('INVALID_OR_EXPIRED_TOKEN');
  });

  test('login blocks unverified, equalizes unknown vs wrong password, locks after 5 failures, and succeeds when verified', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Maya Patel',
      email: 'maya@example.com',
      password: 'Password123',
    });

    // Unverified user blocked
    const unverifiedRes = await request(app).post('/api/auth/login').send({
      email: 'maya@example.com',
      password: 'Password123',
    });
    expect(unverifiedRes.status).toBe(403);
    expect(unverifiedRes.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    // Verify user
    const verifyToken = extractTokenFromUrl(sentEmails[0].actionUrl);
    await request(app)
      .post('/api/auth/verify-email')
      .send({ token: verifyToken });

    // Unknown email vs wrong password return identical status and error shape
    const unknownRes = await request(app).post('/api/auth/login').send({
      email: 'unknown@example.com',
      password: 'Password123',
    });
    const wrongRes = await request(app).post('/api/auth/login').send({
      email: 'maya@example.com',
      password: 'WrongPassword1',
    });
    expect(unknownRes.status).toBe(401);
    expect(wrongRes.status).toBe(401);
    expect(unknownRes.body).toEqual(wrongRes.body);

    // 4 more failed attempts -> total 5 failures triggers 15-min lockout
    for (let i = 0; i < 4; i += 1) {
      const failRes = await request(app).post('/api/auth/login').send({
        email: 'maya@example.com',
        password: 'WrongPassword1',
      });
      expect(failRes.status).toBe(401);
    }

    // 6th attempt even with right password returns 423 ACCOUNT_LOCKED
    const lockedRes = await request(app).post('/api/auth/login').send({
      email: 'maya@example.com',
      password: 'Password123',
    });
    expect(lockedRes.status).toBe(423);
    expect(lockedRes.body.error.code).toBe('ACCOUNT_LOCKED');
    expect(lockedRes.body.error.details.retryAfterSeconds).toBeGreaterThan(0);

    // Clear lock and test successful login
    await User.updateOne(
      { email: 'maya@example.com' },
      { failedLoginAttempts: 0, lockUntil: null },
    );

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'maya@example.com',
      password: 'Password123',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.token).toBeTruthy();
    expectNoSecretFields(loginRes.body.data.user);

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.data.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('maya@example.com');
    expectNoSecretFields(meRes.body.data.user);
  });

  test('forgot-password & reset-password revokes old JWTs and sends notice', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Taylor Chen',
      email: 'taylor@example.com',
      password: 'Password123',
    });
    await request(app)
      .post('/api/auth/verify-email')
      .send({ token: extractTokenFromUrl(sentEmails[0].actionUrl) });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'taylor@example.com',
      password: 'Password123',
    });
    const oldToken = loginRes.body.data.token;

    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'taylor@example.com' });
    expect(forgotRes.status).toBe(200);
    expect(sentEmails).toHaveLength(2);

    // 60s cooldown blocks duplicate forgot-password email
    await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'taylor@example.com' });
    expect(sentEmails).toHaveLength(2);

    const resetToken = extractTokenFromUrl(sentEmails[1].actionUrl);
    const resetRes = await request(app).post('/api/auth/reset-password').send({
      token: resetToken,
      password: 'NewPassword456',
    });
    expect(resetRes.status).toBe(200);
    expect(sentEmails).toHaveLength(3); // password changed notice

    // Old JWT is rejected immediately
    const oldMeRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${oldToken}`);
    expect(oldMeRes.status).toBe(401);
    expect(oldMeRes.body.error.code).toBe('TOKEN_REVOKED');

    // Login with new password succeeds
    const newLoginRes = await request(app).post('/api/auth/login').send({
      email: 'taylor@example.com',
      password: 'NewPassword456',
    });
    expect(newLoginRes.status).toBe(200);
  });

  test('change-password and logout-all revoke old tokens and issue fresh working token on change', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Devon Brooks',
      email: 'devon@example.com',
      password: 'Password123',
    });
    await request(app)
      .post('/api/auth/verify-email')
      .send({ token: extractTokenFromUrl(sentEmails[0].actionUrl) });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'devon@example.com',
      password: 'Password123',
    });
    const firstToken = loginRes.body.data.token;

    const changeRes = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${firstToken}`)
      .send({
        currentPassword: 'Password123',
        newPassword: 'UpdatedPass789',
      });

    expect(changeRes.status).toBe(200);
    expect(changeRes.body.data.token).toBeTruthy();
    expectNoSecretFields(changeRes.body.data.user);

    const secondToken = changeRes.body.data.token;

    // First token revoked
    const staleRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${firstToken}`);
    expect(staleRes.status).toBe(401);

    // Second token works
    const activeRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${secondToken}`);
    expect(activeRes.status).toBe(200);

    // logout-all revokes second token
    const logoutAllRes = await request(app)
      .post('/api/auth/logout-all')
      .set('Authorization', `Bearer ${secondToken}`);
    expect(logoutAllRes.status).toBe(200);

    const afterLogoutRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${secondToken}`);
    expect(afterLogoutRes.status).toBe(401);
  });

  test('protect, requireVerified, and authorize middleware enforce auth, verification, and roles', async () => {
    const testApp = express();
    testApp.use(express.json());
    testApp.get('/verified-only', protect, requireVerified, (_req, res) => {
      res.json({ success: true });
    });
    testApp.get('/admin-only', protect, authorize('admin'), (_req, res) => {
      res.json({ success: true });
    });
    testApp.use(errorHandler);

    const unauthRes = await request(testApp).get('/verified-only');
    expect(unauthRes.status).toBe(401);

    // Create unverified learner + login token manually to test requireVerified
    const passwordHash = await bcrypt.hash('Password123', 4);
    const learner = await User.create({
      name: 'Unverified Learner',
      email: 'unv@example.com',
      passwordHash,
      role: 'learner',
      emailVerified: false,
    });

    const { signAccessToken } = await import('../src/utils/tokens.js');
    const learnerToken = signAccessToken(learner);

    const notVerifiedRes = await request(testApp)
      .get('/verified-only')
      .set('Authorization', `Bearer ${learnerToken}`);
    expect(notVerifiedRes.status).toBe(403);
    expect(notVerifiedRes.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    const notAdminRes = await request(testApp)
      .get('/admin-only')
      .set('Authorization', `Bearer ${learnerToken}`);
    expect(notAdminRes.status).toBe(403);
    expect(notAdminRes.body.error.code).toBe('FORBIDDEN');

    const admin = await User.create({
      name: 'Admin User',
      email: 'admin@example.com',
      passwordHash,
      role: 'admin',
      emailVerified: true,
    });
    const adminToken = signAccessToken(admin);

    const adminOk = await request(testApp)
      .get('/admin-only')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminOk.status).toBe(200);
  });

  test('strict per-IP auth rate limiter enforces 10 requests per 15 minutes', async () => {
    const limitedApp = createApp({
      emailService: createEmailService({
        name: 'mock',
        async send() {
          return { sent: true, messageId: '1' };
        },
      }),
    });

    for (let i = 0; i < 10; i += 1) {
      const res = await request(limitedApp).post('/api/auth/login').send({
        email: 'nobody@example.com',
        password: 'Password123',
      });
      expect(res.status).toBe(401);
    }

    const blocked = await request(limitedApp).post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: 'Password123',
    });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
  });

  test('admin seed upsertAdmin is idempotent and enforces credentials', async () => {
    const { upsertAdmin } = await import('../scripts/seedAdmin.js');

    await expect(upsertAdmin({ email: '', password: '' })).rejects.toThrow(
      /ADMIN_EMAIL/,
    );

    const first = await upsertAdmin({
      email: 'admin-seed@example.com',
      password: 'AdminPassword123',
    });
    expect(first.action).toBe('created');
    expect(first.user.role).toBe('admin');
    expect(first.user.emailVerified).toBe(true);

    const second = await upsertAdmin({
      email: 'admin-seed@example.com',
      password: 'AdminPassword456',
    });
    expect(second.action).toBe('updated');

    const count = await User.countDocuments({ email: 'admin-seed@example.com' });
    expect(count).toBe(1);

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'admin-seed@example.com',
      password: 'AdminPassword456',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.role).toBe('admin');
  });
});
