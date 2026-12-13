import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import {
  CONNECTION_DECLINE_COOLDOWN_DAYS,
  CONNECTION_MAX_DAILY_NEW,
  CONNECTION_MAX_OUTGOING_PENDING,
  CONNECTION_MENTOR_MAX_INCOMING_PENDING,
  INSIGHTS_TOP_N,
} from '../src/config/matching.js';
import Block from '../src/models/Block.js';
import Connection from '../src/models/Connection.js';
import Dismissal from '../src/models/Dismissal.js';
import MatchInsight from '../src/models/MatchInsight.js';
import User from '../src/models/User.js';
import { createEmailService } from '../src/services/email/emailService.js';
import {
  computeTimezoneAdjustment,
  goalMatchesSkill,
  scoreMentor,
  scorePeer,
} from '../src/services/matching/score.js';
import { signAccessToken } from '../src/utils/tokens.js';

let userSeq = 0;

function makeSkill(name, level = 'intermediate', verified = false) {
  const key = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return { name, key, level, verified };
}

function makeRichProfile(overrides = {}) {
  return {
    headline: 'Fullstack TypeScript Builder',
    bio: 'Private bio should never leak in discover responses or AI prompts.',
    location: 'Austin, TX',
    timezone: 'America/Chicago',
    skills: [
      makeSkill('React', 'intermediate', true),
      makeSkill('Node.js', 'intermediate', false),
      makeSkill('TypeScript', 'advanced', false),
    ],
    interests: ['Web Performance', 'Distributed Systems', 'Testing'],
    learningGoals: ['Learn GraphQL APIs', 'Master React performance'],
    availability: [
      { day: 'mon', slot: 'evening' },
      { day: 'wed', slot: 'evening' },
      { day: 'sat', slot: 'morning' },
      { day: 'sat', slot: 'afternoon' },
      { day: 'sun', slot: 'evening' },
    ],
    links: {
      github: 'https://github.com/private-user',
      linkedin: 'https://linkedin.com/in/private-user',
      portfolio: 'https://private-user.example.com',
    },
    avatar: {
      url: 'https://res.cloudinary.com/demo/image/upload/v1/avatar.png',
      publicId: 'skillsync/avatars/secret-public-id',
    },
    isDiscoverable: true,
    ...overrides,
  };
}

async function createUser({
  name,
  email,
  role = 'learner',
  emailVerified = true,
  isActive = true,
  profile = {},
  lastLoginAt = new Date(),
} = {}) {
  userSeq += 1;
  const passwordHash = await bcrypt.hash('Password123', 4);
  const user = await User.create({
    name: name || `Test User ${userSeq}`,
    email: email || `user${userSeq}@example.com`,
    passwordHash,
    role,
    emailVerified,
    isActive,
    lastLoginAt,
    profile,
  });
  const token = signAccessToken(user);
  return { user, token };
}

describe('Module 6: Deterministic Matching, AI Insights, Connections & Blocking', () => {
  let mongoServer;
  let emailService;
  let geminiCalls;
  let geminiGenerator;
  let mockGeminiClient;
  let app;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([
      User.init(),
      Connection.init(),
      Dismissal.init(),
      Block.init(),
      MatchInsight.init(),
    ]);
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    userSeq = 0;
    await Promise.all([
      User.deleteMany({}),
      Connection.deleteMany({}),
      Dismissal.deleteMany({}),
      Block.deleteMany({}),
      MatchInsight.deleteMany({}),
    ]);

    geminiCalls = [];
    geminiGenerator = async ({ prompt }) => {
      const match = prompt.match(/<match_data>\n([\s\S]*?)\n<\/match_data>/);
      const parsed = JSON.parse(match[1]);
      return parsed.candidates.map((c, idx) => ({
        candidateId: c.candidateId,
        text: `You both focus on ${c.skills[0]?.name || 'shared topics'} with overlapping study slots (${idx + 1}).`,
      }));
    };

    emailService = createEmailService({
      name: 'mock',
      async send() {
        return { sent: true, messageId: 'mock-1' };
      },
    });

    mockGeminiClient = {
      model: 'gemini-2.5-flash',
      isConfigured: () => true,
      ensureConfigured: () => {},
      async generateJson(args) {
        geminiCalls.push(args);
        return geminiGenerator(args);
      },
    };

    app = createApp({
      emailService,
      geminiClient: mockGeminiClient,
      connectionCreateRateLimitMax: 200,
    });
  });

  describe('Pure deterministic scoring unit tests', () => {
    test('identical complete profiles score high and completely disjoint profiles score 0', () => {
      const a = {
        profile: makeRichProfile({
          skills: [
            makeSkill('React', 'advanced', true),
            makeSkill('GraphQL', 'advanced', true),
          ],
          learningGoals: ['Master React architecture', 'Learn GraphQL'],
        }),
      };
      const identical = scorePeer(a, a);
      expect(identical.score).toBeGreaterThanOrEqual(90);
      expect(identical.score).toBeLessThanOrEqual(100);

      const disjoint = scorePeer(a, {
        profile: {
          timezone: 'America/Chicago',
          skills: [makeSkill('Rust', 'advanced', false)],
          interests: ['Embedded Systems'],
          learningGoals: ['Learn Kernel Drivers'],
          availability: [{ day: 'tue', slot: 'morning' }],
        },
      });
      expect(disjoint.score).toBe(0);
    });

    test('empty or partial profiles never throw or produce NaN', () => {
      const emptyResult = scorePeer({}, {});
      expect(emptyResult.score).toBe(0);
      expect(Number.isNaN(emptyResult.score)).toBe(false);

      const mentorEmpty = scoreMentor(null, undefined);
      expect(mentorEmpty.score).toBe(0);
      expect(Number.isNaN(mentorEmpty.score)).toBe(false);
    });

    test('verified skills receive 1.5x complementary weight compared to unverified skills', () => {
      const viewer = {
        profile: {
          skills: [makeSkill('Python', 'beginner', false)],
          learningGoals: ['Learn TypeScript'],
          interests: [],
          availability: [],
        },
      };
      const candidateUnverified = {
        profile: {
          skills: [makeSkill('TypeScript', 'advanced', false)],
          learningGoals: [],
          interests: [],
          availability: [],
        },
      };
      const candidateVerified = {
        profile: {
          skills: [makeSkill('TypeScript', 'advanced', true)],
          learningGoals: [],
          interests: [],
          availability: [],
        },
      };

      const resUnverified = scorePeer(viewer, candidateUnverified);
      const resVerified = scorePeer(viewer, candidateVerified);
      expect(resVerified.breakdown.complementaryFit).toBeGreaterThan(
        resUnverified.breakdown.complementaryFit,
      );
      expect(resVerified.score).toBeGreaterThan(resUnverified.score);

      const mentorUnverified = scoreMentor(viewer, {
        profile: {
          ...candidateUnverified.profile,
          mentor: { expertise: [], yearsOfExperience: 5 },
        },
      });
      const mentorVerified = scoreMentor(viewer, {
        profile: {
          ...candidateVerified.profile,
          mentor: { expertise: [], yearsOfExperience: 5 },
        },
      });
      expect(mentorVerified.breakdown.expertiseMatch).toBeGreaterThan(
        mentorUnverified.breakdown.expertiseMatch,
      );
    });

    test('goalMatchesSkill enforces whole-word/phrase boundaries', () => {
      expect(goalMatchesSkill('Learn React Hooks', 'React')).toBe(true);
      expect(goalMatchesSkill('Learn C++ templates', 'C++')).toBe(true);
      expect(goalMatchesSkill('Build .NET microservices', '.NET')).toBe(true);
      expect(goalMatchesSkill('Learn JavaScript', 'Java')).toBe(false);
      expect(goalMatchesSkill('Learn MongoDB', 'Go')).toBe(false);
    });

    test('timezone boundary: <= 4h has no penalty, > 4h scales down to 0.25x floor, missing timezone has no penalty', () => {
      expect(computeTimezoneAdjustment('UTC', 'Etc/GMT-4')).toEqual({
        timezoneOffsetDiffHours: 4,
        scale: 1,
      });

      const fiveHour = computeTimezoneAdjustment(
        'America/New_York',
        'Europe/London',
      );
      expect(fiveHour.timezoneOffsetDiffHours).toBe(5);
      expect(fiveHour.scale).toBeLessThan(1);
      expect(fiveHour.scale).toBeGreaterThan(0.25);

      const extreme = computeTimezoneAdjustment(
        'America/Los_Angeles',
        'Asia/Tokyo',
      );
      expect(extreme.timezoneOffsetDiffHours).toBeGreaterThanOrEqual(12);
      expect(extreme.scale).toBe(0.25);

      expect(computeTimezoneAdjustment('', 'America/New_York')).toEqual({
        timezoneOffsetDiffHours: null,
        scale: 1,
      });
      expect(
        computeTimezoneAdjustment('Invalid/Zone', 'America/New_York'),
      ).toEqual({
        timezoneOffsetDiffHours: null,
        scale: 1,
      });
    });

    test('scoring functions are strictly deterministic', () => {
      const viewer = { profile: makeRichProfile() };
      const mentor = {
        profile: makeRichProfile({
          skills: [
            makeSkill('GraphQL', 'advanced', true),
            makeSkill('React', 'advanced', true),
          ],
          mentor: {
            expertise: ['System Design', 'GraphQL'],
            yearsOfExperience: 8,
            acceptingMentees: true,
          },
        }),
      };

      const peer1 = scorePeer(viewer, mentor);
      const peer2 = scorePeer(viewer, mentor);
      expect(peer1).toEqual(peer2);

      const m1 = scoreMentor(viewer, mentor);
      const m2 = scoreMentor(viewer, mentor);
      expect(m1).toEqual(m2);
    });
  });

  describe('Discovery API, exclusions, strict projection, AI insights, and cache', () => {
    test('returns needsProfile: true when viewer lacks skills and interests', async () => {
      const { token } = await createUser({
        profile: { headline: 'No skills yet' },
      });

      const res = await request(app)
        .get('/api/matches/discover?type=peer')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.needsProfile).toBe(true);
      expect(res.body.data.items).toEqual([]);
      expect(geminiCalls).toHaveLength(0);
    });

    test('filters out self, admin, inactive, unverified, hidden, blocked, dismissed, and connected users; enforces score threshold & strict projection', async () => {
      const { user: viewer, token: viewerToken } = await createUser({
        name: 'Viewer One',
        email: 'viewer.private@example.com',
        profile: makeRichProfile({ isDiscoverable: false }),
      });

      // Valid match
      const { user: validPeer } = await createUser({
        name: 'Elena Brooks',
        email: 'elena.secret@example.com',
        profile: makeRichProfile({
          headline: 'React & Node Partner',
          bio: 'ULTRA SECRET BIO TEXT',
          location: 'Secret City, Mars',
          links: {
            github: 'https://github.com/secret-elena',
            linkedin: 'https://linkedin.com/in/secret-elena',
            portfolio: 'https://secret-elena.dev',
          },
        }),
      });

      // Valid mentor
      const { user: validMentor } = await createUser({
        name: 'Marcus Chen',
        role: 'mentor',
        profile: makeRichProfile({
          skills: [
            makeSkill('GraphQL', 'advanced', true),
            makeSkill('React', 'advanced', true),
          ],
          mentor: {
            expertise: ['GraphQL Architecture', 'React Performance'],
            yearsOfExperience: 9,
            statement: 'Happy to mentor learners building fullstack React apps.',
            acceptingMentees: true,
          },
        }),
      });

      // Exclusions
      await createUser({ role: 'admin', profile: makeRichProfile() });
      await createUser({ isActive: false, profile: makeRichProfile() });
      await createUser({ emailVerified: false, profile: makeRichProfile() });
      await createUser({
        profile: makeRichProfile({ isDiscoverable: false }),
      });
      const { user: nonAcceptingMentor } = await createUser({
        role: 'mentor',
        profile: makeRichProfile({
          mentor: {
            expertise: ['GraphQL'],
            yearsOfExperience: 10,
            statement: 'Not taking mentees right now.',
            acceptingMentees: false,
          },
        }),
      });
      await createUser({
        name: 'Low Score User',
        profile: {
          timezone: 'America/Chicago',
          skills: [makeSkill('Cobol', 'advanced', false)],
          interests: ['Mainframes'],
          learningGoals: ['Learn JCL'],
          availability: [{ day: 'tue', slot: 'morning' }],
          isDiscoverable: true,
        },
      });

      const { user: blockedUser } = await createUser({
        profile: makeRichProfile(),
      });
      await Block.create({ blocker: blockedUser._id, blocked: viewer._id });

      const { user: dismissedUser } = await createUser({
        profile: makeRichProfile(),
      });
      await Dismissal.create({ user: viewer._id, dismissedUser: dismissedUser._id });

      const { user: alreadyMentorshipConnected } = await createUser({
        profile: makeRichProfile(),
      });
      await Connection.create({
        requester: viewer._id,
        recipient: alreadyMentorshipConnected._id,
        type: 'mentorship',
        status: 'pending',
      });

      const res = await request(app)
        .get('/api/matches/discover?type=peer')
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.meta.hiddenFromMatching).toBe(true);
      expect(res.body.data.needsProfile).toBe(false);

      const ids = res.body.data.items.map((item) => item.id);
      expect(ids).toContain(validPeer._id.toString());
      expect(ids).toContain(validMentor._id.toString());
      expect(ids).toContain(nonAcceptingMentor._id.toString());
      expect(ids).toHaveLength(3);

      // Strict public projection verification on peer item
      const peerItem = res.body.data.items.find(
        (i) => i.id === validPeer._id.toString(),
      );
      expect(peerItem).toBeDefined();
      expect(peerItem.email).toBeUndefined();
      expect(peerItem.bio).toBeUndefined();
      expect(peerItem.location).toBeUndefined();
      expect(peerItem.links).toBeUndefined();
      expect(peerItem.isDiscoverable).toBeUndefined();
      expect(peerItem.passwordHash).toBeUndefined();
      expect(peerItem.tokenVersion).toBeUndefined();
      expect(peerItem.avatar).toEqual({
        url: 'https://res.cloudinary.com/demo/image/upload/v1/avatar.png',
      });
      expect(peerItem.avatar.publicId).toBeUndefined();
      expect(peerItem.mentor).toBeUndefined();

      // Privacy verification on AI prompt: ZERO PII sent to Gemini
      expect(geminiCalls).toHaveLength(1);
      const { system, prompt } = geminiCalls[0];
      expect(prompt).toContain('<match_data>');
      expect(prompt).toContain('</match_data>');
      expect(system).toContain('<match_data>');
      const combined = `${system}\n${prompt}`;
      expect(combined).not.toContain('Viewer One');
      expect(combined).not.toContain('viewer.private@example.com');
      expect(combined).not.toContain('Elena Brooks');
      expect(combined).not.toContain('elena.secret@example.com');
      expect(combined).not.toContain('ULTRA SECRET BIO TEXT');
      expect(combined).not.toContain('Secret City');
      expect(combined).not.toContain('secret-elena');
      expect(combined).not.toContain(validPeer._id.toString());
      expect(combined).not.toContain(viewer._id.toString());
      expect(combined).not.toContain('secret-public-id');

      // Mentor mode only includes accepting mentors
      const mentorRes = await request(app)
        .get('/api/matches/discover?type=mentor')
        .set('Authorization', `Bearer ${viewerToken}`);
      expect(mentorRes.status).toBe(200);
      expect(mentorRes.body.data.items).toHaveLength(1);
      expect(mentorRes.body.data.items[0].id).toBe(validMentor._id.toString());
      expect(mentorRes.body.data.items[0].mentor).toEqual({
        expertise: ['GraphQL Architecture', 'React Performance'],
        yearsOfExperience: 9,
        acceptingMentees: true,
      });
    });

    test('supports skill filter and pagination, limits AI insights to top 8, caches & invalidates on profile update, and falls back gracefully', async () => {
      const { user: viewer, token: viewerToken } = await createUser({
        name: 'Viewer Cache',
        profile: makeRichProfile(),
      });

      // Create 10 rich peers so page 1 with limit 10 has 10 items (> INSIGHTS_TOP_N = 8)
      const peers = [];
      for (let i = 0; i < 10; i += 1) {
        const created = await createUser({
          name: `Peer ${i}`,
          profile: makeRichProfile({
            skills: [
              makeSkill('React', 'intermediate', i % 2 === 0),
              makeSkill(i === 0 ? 'Rust' : 'Node.js', 'intermediate', false),
            ],
          }),
        });
        peers.push(created.user);
      }

      // First request: 1 batched Gemini call for top 8; items 9-10 use template
      const firstRes = await request(app)
        .get('/api/matches/discover?type=peer&limit=10')
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(firstRes.status).toBe(200);
      expect(firstRes.body.data.items).toHaveLength(10);
      expect(geminiCalls).toHaveLength(1);

      const parsedFirstPrompt = JSON.parse(
        geminiCalls[0].prompt.match(/<match_data>\n([\s\S]*?)\n<\/match_data>/)[1],
      );
      expect(parsedFirstPrompt.candidates).toHaveLength(INSIGHTS_TOP_N);

      const aiItems = firstRes.body.data.items.filter(
        (item) => item.insightSource === 'ai',
      );
      const templateItems = firstRes.body.data.items.filter(
        (item) => item.insightSource === 'template',
      );
      expect(aiItems).toHaveLength(INSIGHTS_TOP_N);
      expect(templateItems).toHaveLength(2);

      // Second request: served entirely from MatchInsight cache -> 0 new Gemini calls
      const secondRes = await request(app)
        .get('/api/matches/discover?type=peer&limit=10')
        .set('Authorization', `Bearer ${viewerToken}`);
      expect(secondRes.status).toBe(200);
      expect(geminiCalls).toHaveLength(1);
      expect(
        secondRes.body.data.items.filter((i) => i.insightSource === 'ai'),
      ).toHaveLength(INSIGHTS_TOP_N);

      // ?insights=false skips AI entirely even if uncached
      await MatchInsight.deleteMany({});
      const skipRes = await request(app)
        .get('/api/matches/discover?type=peer&insights=false')
        .set('Authorization', `Bearer ${viewerToken}`);
      expect(skipRes.status).toBe(200);
      expect(geminiCalls).toHaveLength(1);
      expect(
        skipRes.body.data.items.every((i) => i.insightSource === 'template'),
      ).toBe(true);

      // Populate cache then invalidate when viewer's skills change (inputHash changes)
      await request(app)
        .get('/api/matches/discover?type=peer&limit=10')
        .set('Authorization', `Bearer ${viewerToken}`);
      expect(geminiCalls).toHaveLength(2);

      await User.updateOne(
        { _id: viewer._id },
        {
          $set: {
            'profile.skills': [
              makeSkill('React', 'advanced', true),
              makeSkill('Kubernetes', 'intermediate', false),
            ],
          },
        },
      );

      await request(app)
        .get('/api/matches/discover?type=peer&limit=10')
        .set('Authorization', `Bearer ${viewerToken}`);
      expect(geminiCalls).toHaveLength(3);

      // Fallback on Gemini failure/bad shape still returns 200 with template insights
      await MatchInsight.deleteMany({});
      geminiGenerator = async () => {
        throw new Error('Upstream Gemini 503');
      };
      const fallbackRes = await request(app)
        .get('/api/matches/discover?type=peer&limit=10')
        .set('Authorization', `Bearer ${viewerToken}`);
      expect(fallbackRes.status).toBe(200);
      expect(fallbackRes.body.data.items).toHaveLength(10);
      expect(
        fallbackRes.body.data.items.every(
          (i) => i.insightSource === 'template' && i.insight.length > 10,
        ),
      ).toBe(true);

      // Skill filter + pagination
      const filteredRes = await request(app)
        .get('/api/matches/discover?type=peer&skill=Rust&insights=false')
        .set('Authorization', `Bearer ${viewerToken}`);
      expect(filteredRes.status).toBe(200);
      expect(filteredRes.body.data.items).toHaveLength(1);
      expect(filteredRes.body.data.items[0].id).toBe(peers[0]._id.toString());

      const page2Res = await request(app)
        .get('/api/matches/discover?type=peer&page=2&limit=6&insights=false')
        .set('Authorization', `Bearer ${viewerToken}`);
      expect(page2Res.status).toBe(200);
      expect(page2Res.body.data.pagination).toEqual({
        page: 2,
        limit: 6,
        total: 10,
        totalPages: 2,
      });
      expect(page2Res.body.data.items).toHaveLength(4);
    });

    test('dismiss hides a candidate and reset restores dismissed candidates', async () => {
      const { token: viewerToken } = await createUser({
        profile: makeRichProfile(),
      });
      const { user: peer } = await createUser({
        profile: makeRichProfile(),
      });

      const dismissRes = await request(app)
        .post(`/api/matches/${peer._id}/dismiss`)
        .set('Authorization', `Bearer ${viewerToken}`);
      expect(dismissRes.status).toBe(200);
      expect(dismissRes.body.data.dismissed).toBe(true);

      const afterDismiss = await request(app)
        .get('/api/matches/discover?type=peer&insights=false')
        .set('Authorization', `Bearer ${viewerToken}`);
      expect(afterDismiss.body.data.items).toHaveLength(0);

      const resetRes = await request(app)
        .delete('/api/matches/dismissed')
        .set('Authorization', `Bearer ${viewerToken}`);
      expect(resetRes.status).toBe(200);
      expect(resetRes.body.data.cleared).toBe(1);

      const afterReset = await request(app)
        .get('/api/matches/discover?type=peer&insights=false')
        .set('Authorization', `Bearer ${viewerToken}`);
      expect(afterReset.body.data.items).toHaveLength(1);
    });
  });

  describe('Connections, transitions, validation, cooldowns, caps, rate limits, and blocks', () => {
    test('enforces target validation: self, admin, inactive/unverified, blocked, and mentor eligibility', async () => {
      const { user: alice, token: aliceToken } = await createUser({
        profile: makeRichProfile(),
      });
      const { user: admin } = await createUser({ role: 'admin' });
      const { user: unverified } = await createUser({ emailVerified: false });
      const { user: learnerTarget } = await createUser({ role: 'learner' });
      const { user: nonAcceptingMentor } = await createUser({
        role: 'mentor',
        profile: {
          mentor: {
            expertise: ['React'],
            yearsOfExperience: 5,
            statement: 'Paused mentoring',
            acceptingMentees: false,
          },
        },
      });
      const { user: blockedTarget } = await createUser({
        profile: makeRichProfile(),
      });
      await Block.create({ blocker: blockedTarget._id, blocked: alice._id });

      const selfRes = await request(app)
        .post('/api/connections')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ userId: alice._id.toString(), type: 'peer' });
      expect(selfRes.status).toBe(422);
      expect(selfRes.body.error.code).toBe('CANNOT_CONNECT_SELF');

      const adminRes = await request(app)
        .post('/api/connections')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ userId: admin._id.toString(), type: 'peer' });
      expect(adminRes.status).toBe(403);

      const unverifiedRes = await request(app)
        .post('/api/connections')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ userId: unverified._id.toString(), type: 'peer' });
      expect(unverifiedRes.status).toBe(404);

      const blockedRes = await request(app)
        .post('/api/connections')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ userId: blockedTarget._id.toString(), type: 'peer' });
      expect(blockedRes.status).toBe(403);
      expect(blockedRes.body.error.code).toBe('USER_BLOCKED');

      const learnerMentorRes = await request(app)
        .post('/api/connections')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ userId: learnerTarget._id.toString(), type: 'mentorship' });
      expect(learnerMentorRes.status).toBe(422);
      expect(learnerMentorRes.body.error.code).toBe('MENTOR_NOT_ACCEPTING');

      const pausedMentorRes = await request(app)
        .post('/api/connections')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({
          userId: nonAcceptingMentor._id.toString(),
          type: 'mentorship',
        });
      expect(pausedMentorRes.status).toBe(422);
      expect(pausedMentorRes.body.error.code).toBe('MENTOR_NOT_ACCEPTING');
    });

    test('handles reverse pending conflict, duplicate prevention, full transition lifecycle, ownership, and status endpoint', async () => {
      const { user: alice, token: aliceToken } = await createUser({
        name: 'Alice',
        profile: makeRichProfile(),
      });
      const { user: bob, token: bobToken } = await createUser({
        name: 'Bob',
        profile: makeRichProfile(),
      });

      // Initially none
      const initStatus = await request(app)
        .get(`/api/connections/status/${bob._id}`)
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(initStatus.status).toBe(200);
      expect(initStatus.body.data).toEqual({
        status: 'none',
        connectionId: null,
        type: null,
      });

      // Alice sends peer request to Bob
      const createRes = await request(app)
        .post('/api/connections')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({
          userId: bob._id.toString(),
          type: 'peer',
          message: '<b>Let us study TypeScript together</b>',
        });
      expect(createRes.status).toBe(201);
      const connectionId = createRes.body.data.connection.id;
      expect(createRes.body.data.connection.message).toBe(
        'Let us study TypeScript together',
      );

      // Duplicate request rejected 409
      const dupRes = await request(app)
        .post('/api/connections')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ userId: bob._id.toString(), type: 'peer' });
      expect(dupRes.status).toBe(409);
      expect(dupRes.body.error.code).toBe('DUPLICATE_REQUEST');

      // Reverse request returns 409 INCOMING_REQUEST_EXISTS with connectionId
      const reverseRes = await request(app)
        .post('/api/connections')
        .set('Authorization', `Bearer ${bobToken}`)
        .send({ userId: alice._id.toString(), type: 'peer' });
      expect(reverseRes.status).toBe(409);
      expect(reverseRes.body.error.code).toBe('INCOMING_REQUEST_EXISTS');
      expect(reverseRes.body.error.details.connectionId).toBe(connectionId);

      // Status endpoints for sender and recipient
      const aliceStatus = await request(app)
        .get(`/api/connections/status/${bob._id}`)
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(aliceStatus.body.data).toEqual({
        status: 'pending_sent',
        connectionId,
        type: 'peer',
      });

      const bobStatus = await request(app)
        .get(`/api/connections/status/${alice._id}`)
        .set('Authorization', `Bearer ${bobToken}`);
      expect(bobStatus.body.data).toEqual({
        status: 'pending_received',
        connectionId,
        type: 'peer',
      });

      // Counts & incoming/outgoing lists
      const bobCounts = await request(app)
        .get('/api/connections/counts')
        .set('Authorization', `Bearer ${bobToken}`);
      expect(bobCounts.body.data).toEqual({
        incomingPending: 1,
        outgoingPending: 0,
        accepted: 0,
      });

      const bobIncoming = await request(app)
        .get('/api/connections/requests/incoming')
        .set('Authorization', `Bearer ${bobToken}`);
      expect(bobIncoming.status).toBe(200);
      expect(bobIncoming.body.data.requests).toHaveLength(1);
      expect(bobIncoming.body.data.requests[0].id).toBe(connectionId);

      const aliceOutgoing = await request(app)
        .get('/api/connections/requests/outgoing')
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(aliceOutgoing.status).toBe(200);
      expect(aliceOutgoing.body.data.requests).toHaveLength(1);

      // Ownership: Alice (requester) cannot accept/decline; Bob (recipient) cannot cancel
      const aliceAccept = await request(app)
        .put(`/api/connections/${connectionId}/accept`)
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(aliceAccept.status).toBe(404);

      const bobCancel = await request(app)
        .put(`/api/connections/${connectionId}/cancel`)
        .set('Authorization', `Bearer ${bobToken}`);
      expect(bobCancel.status).toBe(404);

      // Bob accepts
      const bobAccept = await request(app)
        .put(`/api/connections/${connectionId}/accept`)
        .set('Authorization', `Bearer ${bobToken}`);
      expect(bobAccept.status).toBe(200);
      expect(bobAccept.body.data.connection.status).toBe('accepted');

      // Status is now connected
      const connectedStatus = await request(app)
        .get(`/api/connections/status/${bob._id}`)
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(connectedStatus.body.data).toEqual({
        status: 'connected',
        connectionId,
        type: 'peer',
      });

      // Either party can list and remove accepted connection
      const listRes = await request(app)
        .get('/api/connections')
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.data.connections).toHaveLength(1);
      expect(listRes.body.data.connections[0].user.id).toBe(bob._id.toString());

      const delRes = await request(app)
        .delete(`/api/connections/${connectionId}`)
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(delRes.status).toBe(200);
      expect(delRes.body.data.removed).toBe(true);

      // Requester can cancel a pending request
      const secondReq = await request(app)
        .post('/api/connections')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ userId: bob._id.toString(), type: 'peer' });
      expect(secondReq.status).toBe(201);
      const secondId = secondReq.body.data.connection.id;

      const cancelRes = await request(app)
        .put(`/api/connections/${secondId}/cancel`)
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.data.connection.status).toBe('cancelled');
    });

    test('enforces 7-day decline cooldown, outgoing cap (20), daily cap (15), mentor incoming cap (25), and route rate limit', async () => {
      const { user: alice, token: aliceToken } = await createUser({
        profile: makeRichProfile(),
      });
      const { user: mentor, token: mentorToken } = await createUser({
        role: 'mentor',
        profile: makeRichProfile({
          mentor: {
            expertise: ['System Design'],
            yearsOfExperience: 8,
            statement: 'Mentor profile',
            acceptingMentees: true,
          },
        }),
      });

      // Decline triggers 7-day cooldown
      const reqRes = await request(app)
        .post('/api/connections')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ userId: mentor._id.toString(), type: 'mentorship' });
      expect(reqRes.status).toBe(201);

      const declineRes = await request(app)
        .put(`/api/connections/${reqRes.body.data.connection.id}/decline`)
        .set('Authorization', `Bearer ${mentorToken}`);
      expect(declineRes.status).toBe(200);
      expect(declineRes.body.data.connection.status).toBe('declined');

      const retryDuringCooldown = await request(app)
        .post('/api/connections')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ userId: mentor._id.toString(), type: 'mentorship' });
      expect(retryDuringCooldown.status).toBe(429);
      expect(retryDuringCooldown.body.error.code).toBe('REQUEST_COOLDOWN');
      expect(retryDuringCooldown.body.error.details.retryAt).toBeDefined();

      // Aging the declined connection beyond 7 days lifts cooldown
      await Connection.updateOne(
        { _id: reqRes.body.data.connection.id },
        {
          $set: {
            declinedAt: new Date(
              Date.now() - (CONNECTION_DECLINE_COOLDOWN_DAYS + 1) * 86400000,
            ),
            createdAt: new Date(
              Date.now() - (CONNECTION_DECLINE_COOLDOWN_DAYS + 1) * 86400000,
            ),
          },
        },
      );

      // 15 daily limit (already 1 recent? no, we aged it, so create 15 fresh requests)
      const targets = [];
      for (let i = 0; i < 21; i += 1) {
        const u = await createUser({ profile: makeRichProfile() });
        targets.push(u.user);
      }

      // Seed 15 created today (more than 15 total -> DAILY_REQUEST_LIMIT)
      const oldTime = new Date(Date.now() - 2 * 86400000);
      await Connection.insertMany(
        targets.slice(0, CONNECTION_MAX_DAILY_NEW).map((t) => ({
          requester: alice._id,
          recipient: t._id,
          type: 'peer',
          status: 'cancelled',
          createdAt: new Date(),
        })),
      );

      const dailyBlocked = await request(app)
        .post('/api/connections')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ userId: targets[16]._id.toString(), type: 'peer' });
      expect(dailyBlocked.status).toBe(429);
      expect(dailyBlocked.body.error.code).toBe('DAILY_REQUEST_LIMIT');

      // Reset daily docs, then seed 20 old pending outgoing -> OUTGOING_LIMIT_REACHED
      await Connection.deleteMany({ requester: alice._id });
      await Connection.insertMany(
        targets.slice(0, CONNECTION_MAX_OUTGOING_PENDING).map((t) => ({
          requester: alice._id,
          recipient: t._id,
          type: 'peer',
          status: 'pending',
          createdAt: oldTime,
        })),
      );

      const outgoingBlocked = await request(app)
        .post('/api/connections')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ userId: targets[20]._id.toString(), type: 'peer' });
      expect(outgoingBlocked.status).toBe(429);
      expect(outgoingBlocked.body.error.code).toBe('OUTGOING_LIMIT_REACHED');

      // Mentor incoming pending cap (25)
      await Connection.deleteMany({});
      const requesters = [];
      for (let i = 0; i < CONNECTION_MENTOR_MAX_INCOMING_PENDING; i += 1) {
        const r = await createUser();
        requesters.push(r.user);
      }
      await Connection.insertMany(
        requesters.map((r) => ({
          requester: r._id,
          recipient: mentor._id,
          type: 'mentorship',
          status: 'pending',
        })),
      );

      const mentorCappedRes = await request(app)
        .post('/api/connections')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ userId: mentor._id.toString(), type: 'mentorship' });
      expect(mentorCappedRes.status).toBe(429);
      expect(mentorCappedRes.body.error.code).toBe('MENTOR_REQUEST_CAPACITY');

      // Route rate limiter enforcement
      const rateLimitedApp = createApp({
        emailService,
        geminiClient: mockGeminiClient,
        connectionCreateRateLimitMax: 2,
      });
      const rl1 = await request(rateLimitedApp)
        .post('/api/connections')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ userId: targets[0]._id.toString(), type: 'peer' });
      const rl2 = await request(rateLimitedApp)
        .post('/api/connections')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ userId: targets[1]._id.toString(), type: 'peer' });
      const rl3 = await request(rateLimitedApp)
        .post('/api/connections')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ userId: targets[2]._id.toString(), type: 'peer' });
      expect(rl1.status).toBe(201);
      expect(rl2.status).toBe(201);
      expect(rl3.status).toBe(429);
      expect(rl3.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    });

    test('blocking cancels pending requests, deletes accepted connections, hides public profile with 404, lists blocked users, and unblock restores access', async () => {
      const { user: alice, token: aliceToken } = await createUser({
        name: 'Alice Blocker',
        profile: makeRichProfile(),
      });
      const { user: bob, token: bobToken } = await createUser({
        name: 'Bob Target',
        profile: makeRichProfile(),
      });

      // Pending + accepted connections between Alice and Bob
      await Connection.create({
        requester: alice._id,
        recipient: bob._id,
        type: 'peer',
        status: 'pending',
      });
      const { user: carol } = await createUser({ profile: makeRichProfile() });
      const { user: dave } = await createUser({ profile: makeRichProfile() });
      await Connection.create({
        requester: carol._id,
        recipient: dave._id,
        type: 'peer',
        status: 'accepted',
      });
      await Connection.create({
        requester: alice._id,
        recipient: bob._id,
        type: 'mentorship',
        status: 'accepted',
      });

      const blockRes = await request(app)
        .post(`/api/blocks/${bob._id}`)
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(blockRes.status).toBe(201);
      expect(blockRes.body.data.blocked).toBe(true);

      // Pending between pair became cancelled; accepted between pair deleted
      const pairConnections = await Connection.find({
        $or: [
          { requester: alice._id, recipient: bob._id },
          { requester: bob._id, recipient: alice._id },
        ],
      }).lean();
      expect(pairConnections).toHaveLength(1);
      expect(pairConnections[0].status).toBe('cancelled');

      // Status is blocked_by_me
      const statusRes = await request(app)
        .get(`/api/connections/status/${bob._id}`)
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(statusRes.body.data.status).toBe('blocked_by_me');

      // Public profile of blocker returns 404 to blocked user (and vice-versa)
      const bobViewingAlice = await request(app)
        .get(`/api/users/${alice._id}`)
        .set('Authorization', `Bearer ${bobToken}`);
      expect(bobViewingAlice.status).toBe(404);

      // List blocked users returns minimal safe info (name + avatar only)
      const listBlocksRes = await request(app)
        .get('/api/blocks')
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(listBlocksRes.status).toBe(200);
      expect(listBlocksRes.body.data.blockedUsers).toHaveLength(1);
      expect(listBlocksRes.body.data.blockedUsers[0]).toMatchObject({
        id: bob._id.toString(),
        name: 'Bob Target',
        avatar: {
          url: 'https://res.cloudinary.com/demo/image/upload/v1/avatar.png',
        },
      });
      expect(listBlocksRes.body.data.blockedUsers[0].email).toBeUndefined();
      expect(listBlocksRes.body.data.blockedUsers[0].bio).toBeUndefined();

      // Unblock restores profile access
      const unblockRes = await request(app)
        .delete(`/api/blocks/${bob._id}`)
        .set('Authorization', `Bearer ${aliceToken}`);
      expect(unblockRes.status).toBe(200);
      expect(unblockRes.body.data.unblocked).toBe(true);

      const afterUnblockView = await request(app)
        .get(`/api/users/${alice._id}`)
        .set('Authorization', `Bearer ${bobToken}`);
      expect(afterUnblockView.status).toBe(200);
      expect(afterUnblockView.body.data.user.name).toBe('Alice Blocker');
    });
  });
});
