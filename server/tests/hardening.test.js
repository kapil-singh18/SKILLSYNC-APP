import { Writable } from 'node:stream';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import express from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import errorHandler from '../src/middleware/errorHandler.js';
import {
  createLogger,
  redactSecrets,
  serializeError,
} from '../src/config/logger.js';
import { createRequestLogger } from '../src/middleware/requestLogger.js';
import User from '../src/models/User.js';
import { signAccessToken } from '../src/utils/tokens.js';

let seq = 0;

async function createVerifiedUser() {
  seq += 1;
  const passwordHash = await bcrypt.hash('Password123', 4);
  const user = await User.create({
    name: `Hardening User ${seq}`,
    email: `hardening${seq}@example.com`,
    passwordHash,
    role: 'learner',
    emailVerified: true,
    isActive: true,
  });
  const token = signAccessToken(user);
  return { user, token };
}

function createMemoryLogSink() {
  const lines = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      const text = chunk.toString('utf8');
      for (const raw of text.split('\n')) {
        const trimmed = raw.trim();
        if (trimmed) {
          lines.push(JSON.parse(trimmed));
        }
      }
      callback();
    },
  });
  return { lines, stream };
}

describe('Production Hardening: Proxy Trust, Rate Limits & Safe Logging', () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await User.syncIndexes();
  });

  afterEach(async () => {
    await User.deleteMany({});
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it('configures trust proxy 1 so generalLimiter keys on real client IP and skips lightweight count endpoints', async () => {
    const app = createApp({
      generalRateLimitMax: 2,
      countPollRateLimitMax: 3,
    });

    expect(app.get('trust proxy')).toBe(1);

    const { token } = await createVerifiedUser();

    // Lightweight count endpoints do NOT consume generalLimiter quota
    for (let i = 0; i < 3; i += 1) {
      const nRes = await request(app)
        .get('/api/notifications/unread-count')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Forwarded-For', '203.0.113.10');
      expect(nRes.status).toBe(200);

      const cRes = await request(app)
        .get('/api/connections/counts')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Forwarded-For', '203.0.113.10');
      expect(cRes.status).toBe(200);

      const mRes = await request(app)
        .get('/api/chat/unread-summary')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Forwarded-For', '203.0.113.10');
      expect(mRes.status).toBe(200);
    }

    // Dedicated countPollLimiter enforces its own per-user cap on the 4th call
    const overCountRes = await request(app)
      .get('/api/notifications/unread-count')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Forwarded-For', '203.0.113.10');
    expect(overCountRes.status).toBe(429);
    expect(overCountRes.body.error.code).toBe('RATE_LIMIT_EXCEEDED');

    // Non-exempt endpoint still gets full generalLimiter quota (2 requests for IP 203.0.113.10)
    const h1 = await request(app)
      .get('/api/health')
      .set('X-Forwarded-For', '203.0.113.10');
    const h2 = await request(app)
      .get('/api/health')
      .set('X-Forwarded-For', '203.0.113.10');
    const h3 = await request(app)
      .get('/api/health')
      .set('X-Forwarded-For', '203.0.113.10');
    expect(h1.status).toBe(200);
    expect(h2.status).toBe(200);
    expect(h3.status).toBe(429);

    // Different real client IP behind proxy is NOT rate-limited by 203.0.113.10
    const otherIp = await request(app)
      .get('/api/health')
      .set('X-Forwarded-For', '198.51.100.42');
    expect(otherIp.status).toBe(200);
  });

  it('logs only method, query-free path, status, responseTime, requestId, and userId without headers or IPs', async () => {
    const { lines, stream } = createMemoryLogSink();
    const prodLogger = createLogger({
      level: 'info',
      env: 'production',
      destination: stream,
    });
    const prodRequestLogger = createRequestLogger({
      customLogger: prodLogger,
      stream,
    });

    const app = createApp({ requestLoggerMiddleware: prodRequestLogger });
    const { user, token } = await createVerifiedUser();

    // Unauthenticated request with sensitive query values, cookies, auth header, and proxy IP
    const healthRes = await request(app)
      .get('/api/health?token=secret-query-token&search=private')
      .set('Authorization', 'Bearer should-never-log')
      .set('Cookie', 'sid=secret-cookie')
      .set('X-Forwarded-For', '203.0.113.99');
    expect(healthRes.status).toBe(200);

    // Authenticated request
    const countRes = await request(app)
      .get('/api/notifications/unread-count?foo=bar-secret')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Forwarded-For', '203.0.113.99');
    expect(countRes.status).toBe(200);

    expect(lines.length).toBe(2);

    const [anonEntry, authEntry] = lines;
    for (const entry of [anonEntry, authEntry]) {
      const serialized = JSON.stringify(entry);
      expect(serialized).not.toContain('headers');
      expect(serialized).not.toContain('remoteAddress');
      expect(serialized).not.toContain('203.0.113.99');
      expect(serialized).not.toContain('secret-query-token');
      expect(serialized).not.toContain('bar-secret');
      expect(serialized).not.toContain('should-never-log');
      expect(serialized).not.toContain('secret-cookie');
      expect(entry.method).toBe('GET');
      expect(typeof entry.status).toBe('number');
      expect(typeof entry.responseTime).toBe('number');
      expect(typeof entry.requestId).toBe('string');
      expect(entry.req).toBeUndefined();
      expect(entry.res).toBeUndefined();
    }

    expect(anonEntry.path).toBe('/api/health');
    expect(anonEntry.userId).toBeUndefined();

    expect(authEntry.path).toBe('/api/notifications/unread-count');
    expect(authEntry.userId).toBe(user._id.toString());
  });

  it('keeps stack and code in error logs while redacting secrets and stripping HTTP client blobs', () => {
    const fakeMongoUri = [
      'mongodb+srv://',
      'testuser',
      ':',
      'SuperSecret',
      '@example.invalid/test',
    ].join('');
    const fakeApiToken = ['AIza', 'SySecretKey123456'].join('');
    const err = new Error(
      `Failed connecting to ${fakeMongoUri} with Bearer jwt.abc.xyz and ${fakeApiToken}`,
    );
    err.code = 'E_EXTERNAL_FAIL';
    err.statusCode = 502;
    err.config = { headers: { Authorization: 'Bearer topsecret' } };
    err.response = { headers: { 'set-cookie': 'session=secret' } };

    const safe = serializeError(err);
    expect(safe.code).toBe('E_EXTERNAL_FAIL');
    expect(safe.statusCode).toBe(502);
    expect(typeof safe.stack).toBe('string');
    expect(safe.stack.length).toBeGreaterThan(0);
    expect(safe.config).toBeUndefined();
    expect(safe.response).toBeUndefined();
    expect(safe.message).not.toContain('SuperSecret');
    expect(safe.message).not.toContain('jwt.abc.xyz');
    expect(safe.message).not.toContain(fakeApiToken);
    expect(safe.stack).not.toContain('SuperSecret');

    const fakeBrevoKey = ['xkeysib', 'abcdef'].join('-');
    expect(redactSecrets(`x-goog-api-key: my-key-123 ${fakeBrevoKey}`)).toBe(
      'x-goog-api-key: [REDACTED] [REDACTED]',
    );
  });

  it('logs detailed 5xx errors end-to-end with stack and code while redacting secrets and omitting headers/IPs', async () => {
    const { lines, stream } = createMemoryLogSink();
    const prodLogger = createLogger({
      level: 'info',
      env: 'production',
      destination: stream,
    });
    const prodRequestLogger = createRequestLogger({
      customLogger: prodLogger,
      stream,
    });

    const testApp = express();
    testApp.set('trust proxy', 1);
    testApp.use(prodRequestLogger);
    testApp.get('/boom', (req, _res, next) => {
      req.user = { _id: new mongoose.Types.ObjectId('507f1f77bcf86cd799439011') };
      const fakeMongoUri = [
        'mongodb+srv://',
        'testuser',
        ':',
        'TopSecretPass',
        '@example.invalid/app',
      ].join('');
      const err = new Error(`DB failed at ${fakeMongoUri}`);
      err.code = 'E_DB_FAIL';
      next(err);
    });
    testApp.use(errorHandler);

    const res = await request(testApp)
      .get('/boom?secretParam=do-not-log')
      .set('Authorization', 'Bearer never-log-this')
      .set('X-Forwarded-For', '198.51.100.77');

    expect(res.status).toBe(500);
    expect(lines.length).toBeGreaterThanOrEqual(2);

    const errorLog = lines.find((entry) => entry.err && entry.err.code === 'E_DB_FAIL');
    expect(errorLog).toBeDefined();
    expect(typeof errorLog.err.stack).toBe('string');
    expect(errorLog.err.stack.length).toBeGreaterThan(0);
    expect(errorLog.userId).toBe('507f1f77bcf86cd799439011');
    expect(typeof errorLog.requestId).toBe('string');

    for (const entry of lines) {
      const serialized = JSON.stringify(entry);
      expect(serialized).not.toContain('TopSecretPass');
      expect(serialized).not.toContain('never-log-this');
      expect(serialized).not.toContain('do-not-log');
      expect(serialized).not.toContain('198.51.100.77');
      expect(serialized).not.toContain('headers');
      expect(serialized).not.toContain('remoteAddress');
      expect(entry.ip).toBeUndefined();
      expect(entry.query).toBeUndefined();
    }
  });
});
