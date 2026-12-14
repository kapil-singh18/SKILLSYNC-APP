import { jest } from '@jest/globals';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import JobListing from '../src/models/JobListing.js';
import Resume from '../src/models/Resume.js';
import ResumeAnalysis from '../src/models/ResumeAnalysis.js';
import SavedJob from '../src/models/SavedJob.js';
import Skill from '../src/models/Skill.js';
import User from '../src/models/User.js';
import { createAdzunaClient } from '../src/services/jobs/adzunaClient.js';
import { signAccessToken } from '../src/utils/tokens.js';

function makeAdzunaApiResponse(items = [], count) {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      results: items,
      count: typeof count === 'number' ? count : items.length,
    }),
  };
}

function makeAdzunaJob(id, overrides = {}) {
  return {
    id: String(id),
    title: overrides.title || `Backend Node.js Engineer ${id}`,
    description:
      overrides.description ||
      '<strong>Node.js</strong> &amp; TypeScript backend engineering role using MongoDB and Docker.',
    created: overrides.created || '2026-12-01T10:00:00Z',
    redirect_url:
      overrides.redirect_url || `https://www.adzuna.in/jobs/details/${id}`,
    salary_min: overrides.salary_min ?? 900000,
    salary_max: overrides.salary_max ?? 1500000,
    salary_is_predicted: overrides.salary_is_predicted ?? '0',
    contract_type: overrides.contract_type || 'permanent',
    contract_time: overrides.contract_time || 'full_time',
    company: { display_name: overrides.company || 'Horizon Tech' },
    location: { display_name: overrides.location || 'Bengaluru, India' },
    category: { label: overrides.category || 'IT Jobs' },
  };
}

function makeFakeGeminiClient({ configured = true, fail = false } = {}) {
  const calls = [];
  return {
    calls,
    model: 'gemini-2.5-flash',
    isConfigured: () => configured,
    ensureConfigured: () => {
      if (!configured) {
        const err = new Error('AI not configured');
        err.statusCode = 503;
        err.code = 'SERVICE_NOT_CONFIGURED';
        throw err;
      }
    },
    generateJson: async (args) => {
      calls.push(args);
      if (fail) {
        const err = new Error('Simulated Gemini failure');
        err.statusCode = 503;
        err.code = 'AI_UNAVAILABLE';
        throw err;
      }
      return {
        summary:
          'Strong alignment on Node.js and TypeScript backend development; Docker adds quick upside.',
        whyItFits: [
          'Your verified Node.js and TypeScript background matches core requirements.',
          'Experience tier aligns with the role description.',
        ],
        gapAdvice: ['Review container orchestration basics in Docker.'],
        suggestedGoal: 'Learn Docker for Backend Node.js Roles',
      };
    },
  };
}

describe('Module 11 Jobs Discovery API Integration', () => {
  let mongoServer;
  let passwordHash;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    passwordHash = await bcrypt.hash('ValidPass123!', 10);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await mongoose.connection.dropDatabase();
    await Skill.insertMany([
      { name: 'Node.js', key: 'nodejs', usageCount: 25 },
      { name: 'TypeScript', key: 'typescript', usageCount: 22 },
      { name: 'MongoDB', key: 'mongodb', usageCount: 18 },
      { name: 'Docker', key: 'docker', usageCount: 15 },
      { name: 'React', key: 'react', usageCount: 30 },
    ]);
  });

  async function createVerifiedUser({
    email = 'learner@example.com',
    name = 'Priya Learner',
    skills = [
      { name: 'Node.js', key: 'nodejs', level: 'intermediate', verified: true },
      { name: 'TypeScript', key: 'typescript', level: 'intermediate', verified: false },
    ],
    headline = 'Backend Node.js Developer',
    emailVerified = true,
  } = {}) {
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: 'learner',
      emailVerified,
      profile: {
        headline,
        skills,
      },
    });
    const token = signAccessToken(user);
    return { user, token };
  }

  test('requires authentication and verified email on jobs endpoints', async () => {
    const fetchMock = jest.fn(async () => makeAdzunaApiResponse([]));
    const adzunaClient = createAdzunaClient({
      appId: 'test-app-id',
      appKey: 'test-app-key',
      fetchImpl: fetchMock,
      retryBaseDelayMs: 5,
    });
    const app = createApp({ adzunaClient });

    const unauth = await request(app).get('/api/jobs/search?q=react');
    expect(unauth.status).toBe(401);

    const { token: unverifiedToken } = await createVerifiedUser({
      email: 'unverified@example.com',
      emailVerified: false,
    });
    const unverifiedRes = await request(app)
      .get('/api/jobs/search?q=react')
      .set('Authorization', `Bearer ${unverifiedToken}`);
    expect(unverifiedRes.status).toBe(403);
    expect(unverifiedRes.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });

  test('returns 503 SERVICE_NOT_CONFIGURED when Adzuna keys are missing', async () => {
    const { token } = await createVerifiedUser();
    const adzunaClient = createAdzunaClient({
      appId: '',
      appKey: '',
    });
    const app = createApp({ adzunaClient });

    const res = await request(app)
      .get('/api/jobs/search?q=nodejs')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('SERVICE_NOT_CONFIGURED');
  });

  test('searches Adzuna, filters invalid/http URLs, persists cache, and serves cache hits without extra Adzuna calls', async () => {
    const { token } = await createVerifiedUser();
    const fetchMock = jest.fn(async () =>
      makeAdzunaApiResponse(
        [
          makeAdzunaJob('101'),
          makeAdzunaJob('bad-http', {
            redirect_url: 'http://insecure.adzuna.in/job/bad',
          }),
          makeAdzunaJob('bad-xss', {
            redirect_url: 'javascript:alert(1)',
          }),
          { id: '', title: 'Missing ID', redirect_url: 'https://www.adzuna.in/jobs/1' },
        ],
        42,
      ),
    );

    const adzunaClient = createAdzunaClient({
      appId: 'secret-id-123',
      appKey: 'secret-key-xyz',
      fetchImpl: fetchMock,
      retryBaseDelayMs: 5,
    });
    const app = createApp({ adzunaClient, jobDailyQuotaLimit: 1 });

    // First search hits Adzuna and consumes the 1 quota slot
    const first = await request(app)
      .get('/api/jobs/search?q=Node.js&country=in')
      .set('Authorization', `Bearer ${token}`);

    expect(first.status).toBe(200);
    expect(first.body.data.cached).toBe(false);
    expect(first.body.data.items).toHaveLength(1);
    expect(first.body.data.items[0].externalId).toBe('101');
    expect(first.body.data.items[0].snippet).toBe(
      'Node.js & TypeScript backend engineering role using MongoDB and Docker.',
    );
    expect(first.body.data.items[0].fit.score).toBeGreaterThan(0);
    expect(first.body.data.attribution.label).toBe('Jobs by Adzuna');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Identical search hits JobSearchCache even though daily quota (1) is now full!
    const second = await request(app)
      .get('/api/jobs/search?q=Node.js&country=in')
      .set('Authorization', `Bearer ${token}`);

    expect(second.status).toBe(200);
    expect(second.body.data.cached).toBe(true);
    expect(second.body.data.items).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Uncached new query fails with 503 JOBS_QUOTA because daily quota limit = 1 is reached
    const third = await request(app)
      .get('/api/jobs/search?q=Python&country=in')
      .set('Authorization', `Bearer ${token}`);
    expect(third.status).toBe(503);
    expect(third.body.error.code).toBe('JOBS_QUOTA');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('enforces hourly search rate limit and never leaks Adzuna secrets on error responses', async () => {
    const { token } = await createVerifiedUser();
    const fetchMock = jest.fn(async () => ({
      ok: false,
      status: 429,
      json: async () => ({ error: 'Too many requests' }),
    }));

    const adzunaClient = createAdzunaClient({
      appId: 'my-secret-id',
      appKey: 'my-secret-key',
      fetchImpl: fetchMock,
      retryBaseDelayMs: 5,
    });
    const app = createApp({ adzunaClient, jobSearchRateLimitMax: 2 });

    const r1 = await request(app)
      .get('/api/jobs/search?q=React&country=us')
      .set('Authorization', `Bearer ${token}`);
    expect(r1.status).toBe(429);
    expect(r1.body.error.code).toBe('JOBS_RATE_LIMITED');
    expect(JSON.stringify(r1.body)).not.toContain('my-secret-key');

    const r2 = await request(app)
      .get('/api/jobs/search?q=Go&country=us')
      .set('Authorization', `Bearer ${token}`);
    expect(r2.status).toBe(429);

    // 3rd call hits route search limiter (max=2)
    const r3 = await request(app)
      .get('/api/jobs/search?q=Rust&country=us')
      .set('Authorization', `Bearer ${token}`);
    expect(r3.status).toBe(429);
    expect(r3.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
  });

  test('GET /api/jobs/suggested handles needsProfile, primary resume roles, preferences, and cacheOnly', async () => {
    const fetchMock = jest.fn(async () =>
      makeAdzunaApiResponse([makeAdzunaJob('201'), makeAdzunaJob('202')]),
    );
    const adzunaClient = createAdzunaClient({
      appId: 'id',
      appKey: 'key',
      fetchImpl: fetchMock,
      retryBaseDelayMs: 5,
    });
    const app = createApp({ adzunaClient });

    // User with no skills and no resume analysis -> needsProfile: true, 0 Adzuna calls
    const { token: emptyToken } = await createVerifiedUser({
      email: 'empty@example.com',
      skills: [],
      headline: '',
    });
    const emptySuggested = await request(app)
      .get('/api/jobs/suggested')
      .set('Authorization', `Bearer ${emptyToken}`);
    expect(emptySuggested.status).toBe(200);
    expect(emptySuggested.body.data.needsProfile).toBe(true);
    expect(emptySuggested.body.data.items).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(0);

    // Skilled user with resume analysis & saved preference
    const { user, token } = await createVerifiedUser();
    const resume = await Resume.create({
      user: user._id,
      label: 'Backend Resume',
      file: {
        publicId: 'skillsync/resumes/test123.pdf',
        originalName: 'resume.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 12000,
      },
      textHash: 'a'.repeat(64),
      textLength: 1000,
      isPrimary: true,
      status: 'analyzed',
    });
    await ResumeAnalysis.create({
      resume: resume._id,
      user: user._id,
      model: 'gemini-2.5-flash',
      promptVersion: '1.0',
      summary: 'Strong Node.js engineer',
      experienceLevel: 'mid',
      detectedSkills: [
        {
          name: 'Node.js',
          key: 'nodejs',
          category: 'technical',
          evidence: 'Built Node.js APIs',
          confidence: 'high',
        },
      ],
      suggestedRoles: [
        { title: 'Backend Engineer', fitReason: 'Node.js experience' },
      ],
      atsChecks: {
        hasContactInfo: true,
        hasSkillsSection: true,
        hasEducation: true,
        hasExperienceOrProjects: true,
        lengthAssessment: 'good',
        hasQuantifiedAchievements: true,
      },
    });

    await request(app)
      .put('/api/jobs/preferences')
      .set('Authorization', `Bearer ${token}`)
      .send({ country: 'gb', location: 'London', roles: ['Backend Engineer'] })
      .expect(200);

    // cacheOnly=1 before search -> returns empty without calling Adzuna
    const dashRes = await request(app)
      .get('/api/jobs/suggested?cacheOnly=1')
      .set('Authorization', `Bearer ${token}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.items).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(0);

    // Live /suggested uses JobPreference country/location & suggestedRoles
    const liveSuggested = await request(app)
      .get('/api/jobs/suggested')
      .set('Authorization', `Bearer ${token}`);
    expect(liveSuggested.status).toBe(200);
    expect(liveSuggested.body.data.needsProfile).toBe(false);
    expect(liveSuggested.body.data.country).toBe('gb');
    expect(liveSuggested.body.data.queries).toHaveLength(2);
    expect(liveSuggested.body.data.items.length).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Subsequent cacheOnly=1 now serves cached results without touching Adzuna!
    const dashCached = await request(app)
      .get('/api/jobs/suggested?cacheOnly=1')
      .set('Authorization', `Bearer ${token}`);
    expect(dashCached.status).toBe(200);
    expect(dashCached.body.data.items.length).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test('job detail, AI fit explanation privacy/caching/10-per-day cap, and AI fallback', async () => {
    const { user, token } = await createVerifiedUser({
      email: 'private-email@example.com',
      name: 'Secret Candidate Name',
    });

    const adzunaJobs = Array.from({ length: 12 }, (_, idx) =>
      makeAdzunaJob(String(300 + idx), { title: `Node Engineer ${idx}` }),
    );
    const adzunaClient = createAdzunaClient({
      appId: 'id',
      appKey: 'key',
      fetchImpl: jest.fn(async () => makeAdzunaApiResponse(adzunaJobs)),
      retryBaseDelayMs: 5,
    });
    const geminiMock = makeFakeGeminiClient();
    const app = createApp({ adzunaClient, geminiClient: geminiMock });

    const searchRes = await request(app)
      .get('/api/jobs/search?q=Node&country=in')
      .set('Authorization', `Bearer ${token}`);
    const listings = searchRes.body.data.items;
    expect(listings).toHaveLength(12);

    const firstId = listings[0].id;

    // Detail endpoint
    const detail = await request(app)
      .get(`/api/jobs/${firstId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.job.id).toBe(firstId);

    // Explain triggers Gemini once and masks PII
    const explain1 = await request(app)
      .post(`/api/jobs/${firstId}/explain`)
      .set('Authorization', `Bearer ${token}`);
    expect(explain1.status).toBe(200);
    expect(explain1.body.data.insightSource).toBe('ai');
    expect(explain1.body.data.cached).toBe(false);
    expect(geminiMock.calls).toHaveLength(1);

    const serializedPrompt = JSON.stringify(geminiMock.calls[0]);
    expect(serializedPrompt).not.toContain('private-email@example.com');
    expect(serializedPrompt).not.toContain('Secret Candidate Name');
    expect(serializedPrompt).not.toContain(user._id.toString());
    expect(serializedPrompt).toContain('<job_text>');

    // Second explain on same job hits JobFitInsight cache (no extra Gemini call)
    const explain2 = await request(app)
      .post(`/api/jobs/${firstId}/explain`)
      .set('Authorization', `Bearer ${token}`);
    expect(explain2.status).toBe(200);
    expect(explain2.body.data.cached).toBe(true);
    expect(geminiMock.calls).toHaveLength(1);

    // Exhaust 10/day quota across distinct jobs 1..9
    for (let i = 1; i <= 9; i += 1) {
      const r = await request(app)
        .post(`/api/jobs/${listings[i].id}/explain`)
        .set('Authorization', `Bearer ${token}`);
      expect(r.status).toBe(200);
    }
    expect(geminiMock.calls).toHaveLength(10);

    // 11th distinct uncached explanation triggers 429 daily cap
    const overCap = await request(app)
      .post(`/api/jobs/${listings[10].id}/explain`)
      .set('Authorization', `Bearer ${token}`);
    expect(overCap.status).toBe(429);

    // AI failure gracefully falls back to template for a fresh user without failing request
    const { token: user2Token } = await createVerifiedUser({
      email: 'user2@example.com',
    });
    const failingApp = createApp({
      adzunaClient,
      geminiClient: makeFakeGeminiClient({ fail: true }),
    });
    const fallbackRes = await request(failingApp)
      .post(`/api/jobs/${firstId}/explain`)
      .set('Authorization', `Bearer ${user2Token}`);
    expect(fallbackRes.status).toBe(200);
    expect(fallbackRes.body.data.insightSource).toBe('template');

    // Expired JobListing returns 404 JOB_EXPIRED
    await JobListing.updateOne(
      { _id: firstId },
      { $set: { expiresAt: new Date(Date.now() - 1000) } },
    );
    const expiredRes = await request(app)
      .get(`/api/jobs/${firstId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(expiredRes.status).toBe(404);
    expect(expiredRes.body.error.code).toBe('JOB_EXPIRED');
  });

  test('saved jobs persist snapshots past listing expiry, enforce 100-item cap, and isolate ownership', async () => {
    const { user: owner, token: ownerToken } = await createVerifiedUser({
      email: 'owner@example.com',
    });
    const { token: otherToken } = await createVerifiedUser({
      email: 'other@example.com',
    });

    const adzunaClient = createAdzunaClient({
      appId: 'id',
      appKey: 'key',
      fetchImpl: jest.fn(async () =>
        makeAdzunaApiResponse([makeAdzunaJob('501'), makeAdzunaJob('502')]),
      ),
      retryBaseDelayMs: 5,
    });
    const app = createApp({ adzunaClient });

    const searchRes = await request(app)
      .get('/api/jobs/search?q=Node&country=in')
      .set('Authorization', `Bearer ${ownerToken}`);
    const [job1, job2] = searchRes.body.data.items;

    const saveRes = await request(app)
      .post('/api/jobs/saved')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ jobId: job1.id });
    expect(saveRes.status).toBe(201);
    const savedId = saveRes.body.data.savedJob.id;

    // Duplicate save is idempotent
    const dupeRes = await request(app)
      .post('/api/jobs/saved')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ jobId: job1.id });
    expect(dupeRes.status).toBe(200);
    expect(dupeRes.body.data.alreadySaved).toBe(true);

    // Simulate JobListing 3-day expiry -> SavedJob snapshot still lists and scores cleanly!
    await JobListing.deleteOne({ _id: job1.id });
    const listRes = await request(app)
      .get('/api/jobs/saved')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items).toHaveLength(1);
    expect(listRes.body.data.items[0].title).toBe(job1.title);
    expect(listRes.body.data.items[0].fit.score).toBeGreaterThan(0);

    // Other user cannot delete owner's saved job (404)
    const otherDel = await request(app)
      .delete(`/api/jobs/saved/${savedId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(otherDel.status).toBe(404);

    // Owner delete succeeds
    const ownerDel = await request(app)
      .delete(`/api/jobs/saved/${savedId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerDel.status).toBe(200);

    // Enforce 100 saved jobs limit
    const bulkSaved = Array.from({ length: 100 }, (_, i) => ({
      user: owner._id,
      source: 'adzuna',
      country: 'in',
      externalId: `bulk-${i}`,
      snapshot: {
        source: 'adzuna',
        country: 'in',
        externalId: `bulk-${i}`,
        title: `Role ${i}`,
        redirectUrl: `https://www.adzuna.in/jobs/${i}`,
      },
    }));
    await SavedJob.insertMany(bulkSaved);

    const overSaved = await request(app)
      .post('/api/jobs/saved')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ jobId: job2.id });
    expect(overSaved.status).toBe(409);
    expect(overSaved.body.error.code).toBe('SAVED_LIMIT_REACHED');
  });
});
