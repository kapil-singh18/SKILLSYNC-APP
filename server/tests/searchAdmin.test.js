import http from 'node:http';
import { jest } from '@jest/globals';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { io as createSocketClient } from 'socket.io-client';
import request from 'supertest';
import { createApp } from '../src/app.js';
import Application from '../src/models/Application.js';
import AuditLog from '../src/models/AuditLog.js';
import Block from '../src/models/Block.js';
import Connection from '../src/models/Connection.js';
import Notification from '../src/models/Notification.js';
import NotificationPreference from '../src/models/NotificationPreference.js';
import Opportunity from '../src/models/Opportunity.js';
import Project from '../src/models/Project.js';
import Report from '../src/models/Report.js';
import Resume from '../src/models/Resume.js';
import ResumeAnalysis from '../src/models/ResumeAnalysis.js';
import Roadmap from '../src/models/Roadmap.js';
import SavedJob from '../src/models/SavedJob.js';
import Session from '../src/models/Session.js';
import User from '../src/models/User.js';
import { closeSocketServer, initSocketServer } from '../src/socket/index.js';
import { signAccessToken } from '../src/utils/tokens.js';

let seq = 0;

function makePhase(title, stepTitle) {
  return {
    title,
    description: `${title} description for roadmap search tests.`,
    steps: [
      {
        title: stepTitle,
        description: 'Step 1 practice',
        type: 'practice',
        estimatedHours: 4,
        skillKeys: ['react'],
        searchQuery: 'react practice',
        plannedWeek: 1,
      },
      {
        title: `${stepTitle} 2`,
        description: 'Step 2 learn',
        type: 'learn',
        estimatedHours: 3,
        skillKeys: ['javascript'],
        searchQuery: 'javascript docs',
        plannedWeek: 2,
      },
      {
        title: `${stepTitle} 3`,
        description: 'Step 3 review',
        type: 'review',
        estimatedHours: 2,
        skillKeys: ['react'],
        searchQuery: 'react review',
        plannedWeek: 2,
      },
    ],
  };
}

describe('Module 14 — Global Search & Admin Panel', () => {
  let mongoServer;
  let passwordHash;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    passwordHash = await bcrypt.hash('Module14Pass123!', 4);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await mongoose.connection.dropDatabase();
    await Promise.all([
      User.init(),
      Connection.init(),
      Block.init(),
      Project.init(),
      Opportunity.init(),
      Application.init(),
      Report.init(),
      Roadmap.init(),
      SavedJob.init(),
      Session.init(),
      Resume.init(),
      ResumeAnalysis.init(),
      Notification.init(),
      NotificationPreference.init(),
      AuditLog.init(),
    ]);
  });

  async function createUser({
    role = 'learner',
    name,
    email,
    emailVerified = true,
    isActive = true,
    isDiscoverable = true,
    skills = [],
    headline = '',
    acceptingMentees = true,
  } = {}) {
    seq += 1;
    const user = await User.create({
      name: name || `User ${seq}`,
      email: email || `mod14_${seq}@example.invalid`,
      passwordHash,
      role,
      emailVerified,
      isActive,
      profile: {
        headline: headline || `${role} headline`,
        bio: 'Software builder working on collaborative projects.',
        isDiscoverable,
        skills: skills.map((s) => ({
          name: s,
          key: s.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          level: 'intermediate',
          verified: false,
        })),
        ...(role === 'mentor'
          ? {
              mentor: {
                expertise: ['React', 'Node.js'],
                yearsOfExperience: 5,
                statement: 'Happy to mentor engineers.',
                acceptingMentees,
              },
            }
          : {}),
      },
    });

    const token = signAccessToken(user);

    return { user, token };
  }

  describe('Part A — Global Search (/api/search)', () => {
    it('enforces auth, verified email, query bounds, type validation, and regex safety', async () => {
      const { token: unverifiedToken } = await createUser({
        emailVerified: false,
      });
      const { token } = await createUser({ name: 'Search Regex Owner' });
      const app = createApp();

      const noAuth = await request(app).get('/api/search?q=react');
      expect(noAuth.status).toBe(401);

      const unverified = await request(app)
        .get('/api/search?q=react')
        .set('Authorization', `Bearer ${unverifiedToken}`);
      expect(unverified.status).toBe(403);

      const tooShort = await request(app)
        .get('/api/search?q=a')
        .set('Authorization', `Bearer ${token}`);
      expect(tooShort.status).toBe(422);

      const htmlOnly = await request(app)
        .get('/api/search?q=%3Cscript%3E%3C%2Fscript%3E')
        .set('Authorization', `Bearer ${token}`);
      expect(htmlOnly.status).toBe(422);

      const tooLong = await request(app)
        .get(`/api/search?q=${'x'.repeat(61)}`)
        .set('Authorization', `Bearer ${token}`);
      expect(tooLong.status).toBe(422);

      const badType = await request(app)
        .get('/api/search?q=react&types=people,unknown')
        .set('Authorization', `Bearer ${token}`);
      expect(badType.status).toBe(422);

      // Regex special characters must be safely escaped without 500 errors
      for (const special of ['.*', '(((', '\\\\']) {
        const res = await request(app)
          .get(`/api/search?q=${encodeURIComponent(special)}`)
          .set('Authorization', `Bearer ${token}`);
        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
      }
    });

    it('enforces strict privacy, blocking, scoping, whitelisted links, and rate limits', async () => {
      const { user: viewer, token: viewerToken } = await createUser({
        name: 'Viewer One',
      });
      const { user: visiblePeer } = await createUser({
        name: 'Elena ReactDev',
        email: 'elena.secret@example.invalid',
        skills: ['React'],
        headline: 'Frontend Architect',
      });
      const { user: hiddenPeer } = await createUser({
        name: 'Elena Hidden',
        isDiscoverable: false,
      });
      const { user: blockedPeer } = await createUser({
        name: 'Elena Blocked',
      });
      const { user: suspendedPeer } = await createUser({
        name: 'Elena Suspended',
        isActive: false,
      });
      const { user: adminPeer } = await createUser({
        name: 'Elena Admin',
        role: 'admin',
      });
      const { user: emailOnlyPeer } = await createUser({
        name: 'Plain Name',
        email: 'elena-unique-email@example.invalid',
      });

      await Block.create({ blocker: viewer._id, blocked: blockedPeer._id });

      // Projects: public active + own private member + non-member private
      const publicProj = await Project.create({
        title: 'Elena Public Kanban',
        description: 'Open workspace',
        status: 'active',
        visibility: 'public',
        owner: visiblePeer._id,
        members: [{ user: visiblePeer._id, role: 'owner' }],
        lookingFor: ['react'],
      });
      const ownPrivateProj = await Project.create({
        title: 'Elena Member Private',
        description: 'Member project',
        status: 'active',
        visibility: 'private',
        owner: viewer._id,
        members: [{ user: viewer._id, role: 'owner' }],
      });
      const otherPrivateProj = await Project.create({
        title: 'Elena Secret Private',
        description: 'Not a member',
        status: 'active',
        visibility: 'private',
        owner: visiblePeer._id,
        members: [{ user: visiblePeer._id, role: 'owner' }],
      });

      // Opportunities: open unexpired vs expired vs blocked poster
      const { user: mentorPoster } = await createUser({
        role: 'mentor',
        name: 'Mentor Poster',
      });
      const { user: blockedMentor } = await createUser({
        role: 'mentor',
        name: 'Blocked Mentor',
      });
      await Block.create({ blocker: blockedMentor._id, blocked: viewer._id });

      const openOpp = await Opportunity.create({
        poster: mentorPoster._id,
        title: 'Elena Systems Fellowship',
        organization: 'OpenLab',
        description: 'Mentor fellowship opportunity',
        type: 'internship',
        workMode: 'remote',
        requiredSkills: ['react'],
        experienceLevel: 'entry',
        status: 'open',
      });
      const blockedOpp = await Opportunity.create({
        poster: blockedMentor._id,
        title: 'Elena Blocked Fellowship',
        organization: 'BlockedOrg',
        description: 'Should be hidden',
        type: 'internship',
        workMode: 'remote',
        requiredSkills: ['react'],
        experienceLevel: 'entry',
        status: 'open',
      });
      const expiredOpp = await Opportunity.create({
        poster: mentorPoster._id,
        title: 'Elena Expired Role',
        organization: 'PastOrg',
        description: 'Expired deadline',
        type: 'internship',
        workMode: 'remote',
        requiredSkills: ['react'],
        experienceLevel: 'entry',
        status: 'open',
        applyDeadline: new Date(Date.now() - 24 * 60 * 60 * 1000),
      });

      // Roadmaps: viewer's vs other user's
      const ownRoadmap = await Roadmap.create({
        user: viewer._id,
        title: 'Elena Roadmap Plan',
        goal: 'Master distributed systems',
        summary: 'Structured learning plan',
        startingLevel: 'beginner',
        weeklyHours: 8,
        durationWeeks: 6,
        model: 'gemini-2.5-flash',
        startedAt: new Date(),
        targetDate: new Date(Date.now() + 42 * 86400000),
        phases: [
          makePhase('Phase 1', 'Foundations'),
          makePhase('Phase 2', 'Practice'),
          makePhase('Phase 3', 'Project'),
        ],
        progress: { totalSteps: 9, completedSteps: 1, totalHours: 27, completedHours: 4, percent: 11 },
      });
      const otherRoadmap = await Roadmap.create({
        user: visiblePeer._id,
        title: 'Elena Private Roadmap',
        goal: 'Other user goal',
        summary: 'Must not leak',
        startingLevel: 'beginner',
        weeklyHours: 8,
        durationWeeks: 6,
        model: 'gemini-2.5-flash',
        startedAt: new Date(),
        targetDate: new Date(Date.now() + 42 * 86400000),
        phases: [
          makePhase('Phase 1', 'Foundations'),
          makePhase('Phase 2', 'Practice'),
          makePhase('Phase 3', 'Project'),
        ],
      });

      // SavedJobs: viewer's vs other user's
      const ownSaved = await SavedJob.create({
        user: viewer._id,
        source: 'adzuna',
        country: 'in',
        externalId: 'ext-1',
        snapshot: {
          source: 'adzuna',
          country: 'in',
          externalId: 'ext-1',
          title: 'Elena Frontend Engineer',
          company: 'Acme Corp',
          location: 'Remote',
          redirectUrl: 'https://www.adzuna.com/details/1',
        },
      });
      const otherSaved = await SavedJob.create({
        user: visiblePeer._id,
        source: 'adzuna',
        country: 'in',
        externalId: 'ext-2',
        snapshot: {
          source: 'adzuna',
          country: 'in',
          externalId: 'ext-2',
          title: 'Elena Other Saved Job',
          company: 'Secret Corp',
          location: 'Remote',
          redirectUrl: 'https://www.adzuna.com/details/2',
        },
      });

      const app = createApp({ searchRateLimitMax: 3 });

      const res = await request(app)
        .get('/api/search?q=Elena')
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(res.status).toBe(200);
      const { results } = res.body.data;

      // People privacy & non-email matching
      expect(results.people.partial).toBe(false);
      const peopleIds = results.people.items.map((p) => p.id);
      expect(peopleIds).toContain(visiblePeer._id.toString());
      expect(peopleIds).not.toContain(hiddenPeer._id.toString());
      expect(peopleIds).not.toContain(blockedPeer._id.toString());
      expect(peopleIds).not.toContain(suspendedPeer._id.toString());
      expect(peopleIds).not.toContain(adminPeer._id.toString());
      expect(peopleIds).not.toContain(emailOnlyPeer._id.toString());
      expect(results.people.items[0].email).toBeUndefined();
      expect(results.people.items[0].link).toBe(`/u/${visiblePeer._id.toString()}`);

      // Projects scoping
      const projectIds = results.projects.items.map((p) => p.id);
      expect(projectIds).toContain(publicProj._id.toString());
      expect(projectIds).toContain(ownPrivateProj._id.toString());
      expect(projectIds).not.toContain(otherPrivateProj._id.toString());

      // Opportunities scoping
      const oppIds = results.opportunities.items.map((o) => o.id);
      expect(oppIds).toContain(openOpp._id.toString());
      expect(oppIds).not.toContain(blockedOpp._id.toString());
      expect(oppIds).not.toContain(expiredOpp._id.toString());

      // Roadmaps scoping
      const roadmapIds = results.roadmaps.items.map((r) => r.id);
      expect(roadmapIds).toEqual([ownRoadmap._id.toString()]);
      expect(roadmapIds).not.toContain(otherRoadmap._id.toString());

      // Saved jobs scoping
      const savedIds = results.saved.items.map((s) => s.id);
      expect(savedIds).toEqual([ownSaved._id.toString()]);
      expect(savedIds).not.toContain(otherSaved._id.toString());
      expect(results.saved.items[0].link).toBe('/jobs?tab=saved');

      // 2nd & 3rd calls succeed; 4th hits rate limit 429
      const r2 = await request(app)
        .get('/api/search?q=Elena')
        .set('Authorization', `Bearer ${viewerToken}`);
      const r3 = await request(app)
        .get('/api/search?q=Elena')
        .set('Authorization', `Bearer ${viewerToken}`);
      const r4 = await request(app)
        .get('/api/search?q=Elena')
        .set('Authorization', `Bearer ${viewerToken}`);
      expect(r2.status).toBe(200);
      expect(r3.status).toBe(200);
      expect(r4.status).toBe(429);
    });

    it('isolates failing or timed-out type queries with partial: true', async () => {
      const { token } = await createUser({ name: 'Partial Tester' });
      await createUser({ name: 'Partial Match Person' });

      const app = createApp({
        searchTypeTimeoutMs: 50,
        searchTypeRunners: {
          projects: async () => {
            throw new Error('Simulated projects failure');
          },
          opportunities: () =>
            new Promise((resolve) => setTimeout(() => resolve([]), 250)),
        },
      });

      const res = await request(app)
        .get('/api/search?q=Partial')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      const { results } = res.body.data;
      expect(results.people.partial).toBe(false);
      expect(results.people.items.length).toBe(1);
      expect(results.projects).toEqual({ items: [], partial: true });
      expect(results.opportunities).toEqual({ items: [], partial: true });
      expect(results.roadmaps.partial).toBe(false);
      expect(results.saved.partial).toBe(false);
    });
  });

  describe('Part B — Admin Panel (/api/admin)', () => {
    it('returns 404 to unauthenticated and non-admin callers on every admin route and blocks API role escalation', async () => {
      const { user: learner, token: learnerToken } = await createUser({
        role: 'learner',
      });
      const { user: mentor, token: mentorToken } = await createUser({
        role: 'mentor',
      });
      const app = createApp();

      // Cannot escalate role on register or profile switch
      const regRes = await request(app).post('/api/auth/register').send({
        name: 'Sneaky User',
        email: 'sneaky@example.invalid',
        password: 'Password123!',
        role: 'admin',
      });
      expect([201, 422]).toContain(regRes.status);
      const created = await User.findOne({ email: 'sneaky@example.invalid' });
      if (created) {
        expect(created.role).toBe('learner');
      }

      const switchRes = await request(app)
        .put('/api/profile/role')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ role: 'admin' });
      expect(switchRes.status).toBe(422);

      const routes = [
        ['get', '/api/admin/overview'],
        ['get', '/api/admin/users'],
        ['get', `/api/admin/users/${mentor._id}`],
        ['post', `/api/admin/users/${learner._id}/suspend`],
        ['post', `/api/admin/users/${learner._id}/reactivate`],
        ['post', `/api/admin/users/${learner._id}/revoke-sessions`],
        ['post', `/api/admin/users/${mentor._id}/mentor-status`],
        ['get', '/api/admin/reports'],
        ['get', `/api/admin/reports/${new mongoose.Types.ObjectId()}`],
        ['post', `/api/admin/opportunities/${new mongoose.Types.ObjectId()}/moderate`],
        ['get', '/api/admin/opportunities'],
        ['get', '/api/admin/audit'],
      ];

      for (const [method, url] of routes) {
        const unauth = await request(app)[method](url);
        expect(unauth.status).toBe(404);

        const asLearner = await request(app)[method](url).set(
          'Authorization',
          `Bearer ${learnerToken}`,
        );
        expect(asLearner.status).toBe(404);

        const asMentor = await request(app)[method](url).set(
          'Authorization',
          `Bearer ${mentorToken}`,
        );
        expect(asMentor.status).toBe(404);
      }
    });

    it('prevents admins from acting on themselves or other admins, and hides private user data in user detail', async () => {
      const { user: admin1, token: admin1Token } = await createUser({
        role: 'admin',
        name: 'Primary Admin',
      });
      const { user: admin2 } = await createUser({
        role: 'admin',
        name: 'Second Admin',
      });
      const { user: learner } = await createUser({
        role: 'learner',
        name: 'Inspected Learner',
      });

      const resumeDoc = await Resume.create({
        user: learner._id,
        label: 'Secret Resume',
        file: {
          publicId: 'resumes/secret',
          url: '',
          originalName: 'secret.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
          pageCount: 1,
        },
        textHash: 'abc'.repeat(21) + 'a',
        textLength: 500,
        isPrimary: true,
        status: 'analyzed',
      });
      await ResumeAnalysis.create({
        resume: resumeDoc._id,
        user: learner._id,
        model: 'gemini-2.5-flash',
        promptVersion: 'v1',
        summary: 'CONFIDENTIAL RESUME SUMMARY',
        experienceLevel: 'entry',
        atsChecks: {
          hasContactInfo: true,
          hasSkillsSection: true,
          hasEducation: true,
          hasExperienceOrProjects: true,
          lengthAssessment: 'good',
          hasQuantifiedAchievements: false,
        },
      });

      const opp = await Opportunity.create({
        poster: learner._id.equals(admin1._id) ? admin2._id : learner._id,
        title: 'Placeholder Post',
        description: 'Placeholder description',
        type: 'project',
        workMode: 'remote',
        experienceLevel: 'entry',
        status: 'closed',
      });
      await Application.create({
        applicant: learner._id,
        kind: 'tracked',
        manualJob: {
          title: 'Secret Tracked Job',
          company: 'Secret Co',
        },
        notes: 'PRIVATE TRACKER NOTE DO NOT EXPOSE',
        status: 'saved',
      });

      const app = createApp();

      // Self and other-admin actions blocked
      for (const targetId of [admin1._id.toString(), admin2._id.toString()]) {
        const susp = await request(app)
          .post(`/api/admin/users/${targetId}/suspend`)
          .set('Authorization', `Bearer ${admin1Token}`)
          .send({ reason: 'Attempting forbidden self or peer admin action' });
        expect(susp.status).toBe(403);

        const rev = await request(app)
          .post(`/api/admin/users/${targetId}/revoke-sessions`)
          .set('Authorization', `Bearer ${admin1Token}`)
          .send({ reason: 'Attempting forbidden self or peer admin revoke' });
        expect(rev.status).toBe(403);
      }

      // User detail exposes only safe metadata & counts (no resume, analysis, or private notes)
      const detailRes = await request(app)
        .get(`/api/admin/users/${learner._id}`)
        .set('Authorization', `Bearer ${admin1Token}`);
      expect(detailRes.status).toBe(200);
      const serialized = JSON.stringify(detailRes.body);
      expect(serialized).not.toContain('CONFIDENTIAL RESUME SUMMARY');
      expect(serialized).not.toContain('PRIVATE TRACKER NOTE');
      expect(detailRes.body.data.stats.applicationsCount).toBe(1);
      expect(typeof detailRes.body.data.user.completenessPercent).toBe('number');
      expect(opp._id).toBeTruthy();
    });

    it('suspends a user (revoking tokens, disconnecting sockets, closing opps, cancelling sessions, sending plain notice, logging audit) and reactivates cleanly', async () => {
      const { user: admin, token: adminToken } = await createUser({
        role: 'admin',
        name: 'Safety Admin',
      });
      const { user: mentor, token: mentorToken } = await createUser({
        role: 'mentor',
        name: 'Problem Mentor',
      });
      const { user: learner } = await createUser({
        role: 'learner',
        name: 'Affected Learner',
      });

      const conn = await Connection.create({
        requester: learner._id,
        recipient: mentor._id,
        type: 'mentorship',
        status: 'accepted',
        respondedAt: new Date(),
      });

      const openOpp = await Opportunity.create({
        poster: mentor._id,
        title: 'Mentored React Project',
        organization: 'DevOrg',
        description: 'Open project for learner',
        type: 'project',
        workMode: 'remote',
        requiredSkills: ['react'],
        experienceLevel: 'entry',
        status: 'open',
      });
      await Application.create({
        applicant: learner._id,
        kind: 'opportunity',
        opportunity: openOpp._id,
        poster: mentor._id,
        status: 'submitted',
        profileSnapshot: { name: learner.name },
      });

      const futureStart = new Date(Date.now() + 48 * 60 * 60 * 1000);
      const futureEnd = new Date(futureStart.getTime() + 45 * 60 * 1000);
      const activeSession = await Session.create({
        mentor: mentor._id,
        learner: learner._id,
        connection: conn._id,
        startsAt: futureStart,
        endsAt: futureEnd,
        mentorTimezone: 'UTC',
        learnerTimezone: 'UTC',
        topic: 'Architecture review',
        status: 'confirmed',
        meetingLink: 'https://meet.example.invalid/room-1',
        confirmedAt: new Date(),
      });

      const sendAccountSuspendedNotice = jest
        .fn()
        .mockResolvedValue({ sent: true });
      const app = createApp({
        emailService: {
          sendAccountSuspendedNotice,
        },
      });

      // Boot HTTP + Socket.io server to verify real socket disconnection on suspend
      const server = http.createServer(app);
      const io = initSocketServer(server);
      await new Promise((resolve) => server.listen(0, resolve));
      const { port } = server.address();

      const socket = createSocketClient(`http://127.0.0.1:${port}`, {
        auth: { token: mentorToken },
        transports: ['websocket'],
      });
      await new Promise((resolve, reject) => {
        socket.once('connect', resolve);
        socket.once('connect_error', reject);
      });
      const disconnectedPromise = new Promise((resolve) => {
        socket.once('disconnect', (reason) => resolve(reason));
      });

      try {
        // Short reason rejected
        const shortRes = await request(app)
          .post(`/api/admin/users/${mentor._id}/suspend`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ reason: 'too short' });
        expect(shortRes.status).toBe(422);

        // Valid suspension
        const suspRes = await request(app)
          .post(`/api/admin/users/${mentor._id}/suspend`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ reason: 'Repeated policy violations reported by community' });

        expect(suspRes.status).toBe(200);
        expect(suspRes.body.data.user.isActive).toBe(false);
        expect(suspRes.body.data.sideEffects).toEqual({
          closedOpportunities: 1,
          cancelledSessions: 1,
        });

        // Socket disconnected immediately
        const disconnectReason = await disconnectedPromise;
        expect(disconnectReason).toBeTruthy();

        // Existing token rejected immediately
        const meRes = await request(app)
          .get('/api/auth/me')
          .set('Authorization', `Bearer ${mentorToken}`);
        expect(meRes.status).toBe(403);

        // Opportunity closed & learner notified
        const reloadedOpp = await Opportunity.findById(openOpp._id).lean();
        expect(reloadedOpp.status).toBe('closed');
        const closedNotif = await Notification.findOne({
          user: learner._id,
          type: 'opportunity_closed',
        }).lean();
        expect(closedNotif).toBeTruthy();

        // Session cancelled & learner notified
        const reloadedSession = await Session.findById(activeSession._id).lean();
        expect(reloadedSession.status).toBe('cancelled');
        expect(reloadedSession.meetingLink).toBe('');
        const cancelledNotif = await Notification.findOne({
          user: learner._id,
          type: 'session_cancelled',
        }).lean();
        expect(cancelledNotif).toBeTruthy();

        // Email security notice sent
        expect(sendAccountSuspendedNotice).toHaveBeenCalledTimes(1);

        // Audit log created
        const auditRow = await AuditLog.findOne({
          targetId: mentor._id,
          action: 'user_suspended',
        }).lean();
        expect(auditRow).toBeTruthy();
        expect(auditRow.actor.toString()).toBe(admin._id.toString());
        expect(auditRow.reasonText).toContain('Repeated policy violations');

        // Reactivate restores login capability (with fresh token after re-auth)
        const reactRes = await request(app)
          .post(`/api/admin/users/${mentor._id}/reactivate`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ reason: 'Appeal approved after verification with user' });
        expect(reactRes.status).toBe(200);
        expect(reactRes.body.data.user.isActive).toBe(true);

        const reloadedMentor = await User.findById(mentor._id).lean();
        const freshToken = signAccessToken(reloadedMentor);
        const freshMe = await request(app)
          .get('/api/auth/me')
          .set('Authorization', `Bearer ${freshToken}`);
        expect(freshMe.status).toBe(200);
      } finally {
        socket.close();
        await closeSocketServer(io);
        await new Promise((resolve) => server.close(resolve));
      }
    });

    it('rolls back admin actions if AuditLog write fails (no unlogged admin action)', async () => {
      const { token: adminToken } = await createUser({
        role: 'admin',
        name: 'Audit Guard Admin',
      });
      const { user: mentor } = await createUser({
        role: 'mentor',
        name: 'Guarded Mentor',
      });
      const { user: reporter } = await createUser({
        role: 'learner',
        name: 'Reporter One',
      });
      const opp = await Opportunity.create({
        poster: mentor._id,
        title: 'Atomic Opportunity',
        description: 'Should stay open if audit fails',
        type: 'internship',
        workMode: 'remote',
        experienceLevel: 'entry',
        status: 'open',
      });
      await Report.create({
        reporter: reporter._id,
        targetType: 'opportunity',
        targetId: opp._id,
        reason: 'spam',
        status: 'open',
      });

      const app = createApp({
        auditWriter: async () => {
          throw new Error('Audit write failure');
        },
      });

      const suspFail = await request(app)
        .post(`/api/admin/users/${mentor._id}/suspend`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'Should fail atomically when audit fails' });
      expect(suspFail.status).toBe(500);

      const mentorAfter = await User.findById(mentor._id).lean();
      expect(mentorAfter.isActive).toBe(true);
      expect(mentorAfter.tokenVersion).toBe(0);
      expect((await Opportunity.findById(opp._id).lean()).status).toBe('open');

      const modFail = await request(app)
        .post(`/api/admin/opportunities/${opp._id}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ action: 'remove', reason: 'Should also fail atomically' });
      expect(modFail.status).toBe(500);

      expect((await Opportunity.findById(opp._id).lean()).status).toBe('open');
      expect((await Report.findOne({ targetId: opp._id }).lean()).status).toBe('open');
      expect(await AuditLog.countDocuments({})).toBe(0);
    });

    it('supports revoke-sessions, disable-mentor, report moderation, audit filtering, and overview counts', async () => {
      const { user: admin, token: adminToken } = await createUser({
        role: 'admin',
        name: 'Ops Admin',
      });
      const { user: mentor, token: mentorToken } = await createUser({
        role: 'mentor',
        name: 'Mentor Target',
      });
      const { user: learner } = await createUser({
        role: 'learner',
        name: 'Applicant Learner',
      });

      const opp1 = await Opportunity.create({
        poster: mentor._id,
        title: 'Reported Bad Opp',
        description: 'Suspicious posting',
        type: 'contract',
        workMode: 'remote',
        experienceLevel: 'entry',
        status: 'open',
      });
      const opp2 = await Opportunity.create({
        poster: mentor._id,
        title: 'False Alarm Opp',
        description: 'Legitimate mentoring project',
        type: 'project',
        workMode: 'remote',
        experienceLevel: 'entry',
        status: 'open',
      });

      await Application.create({
        applicant: learner._id,
        kind: 'opportunity',
        opportunity: opp1._id,
        poster: mentor._id,
        status: 'submitted',
        profileSnapshot: { name: learner.name },
      });

      await Report.create({
        reporter: learner._id,
        targetType: 'opportunity',
        targetId: opp1._id,
        reason: 'misleading',
        details: 'Mismatch in posting details',
        status: 'open',
      });
      await Report.create({
        reporter: learner._id,
        targetType: 'opportunity',
        targetId: opp2._id,
        reason: 'other',
        details: 'Submitted by mistake',
        status: 'open',
      });

      const app = createApp();

      // Overview counts
      const overviewRes = await request(app)
        .get('/api/admin/overview')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(overviewRes.status).toBe(200);
      expect(overviewRes.body.data.counts.openReports).toBe(2);
      expect(overviewRes.body.data.counts.openOpportunities).toBe(2);

      // Revoke sessions invalidates token immediately
      const revRes = await request(app)
        .post(`/api/admin/users/${mentor._id}/revoke-sessions`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'Security reset requested after credential check' });
      expect(revRes.status).toBe(200);
      expect(revRes.body.data.tokenVersion).toBe(1);

      const staleCheck = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${mentorToken}`);
      expect(staleCheck.status).toBe(401);

      // Disable mentor intake
      const disRes = await request(app)
        .post(`/api/admin/users/${mentor._id}/mentor-status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          acceptingMentees: false,
          reason: 'Temporarily pausing mentee intake during review',
        });
      expect(disRes.status).toBe(200);
      expect(disRes.body.data.user.acceptingMentees).toBe(false);

      // Reports queue
      const reportsList = await request(app)
        .get('/api/admin/reports?status=open')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(reportsList.status).toBe(200);
      expect(reportsList.body.data.items.length).toBe(2);

      const reportDetail = await request(app)
        .get(`/api/admin/reports/${opp1._id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(reportDetail.status).toBe(200);
      expect(reportDetail.body.data.reports.length).toBe(1);

      // Moderate: remove opp1 -> marks open reports reviewed + notifies applicants
      const remRes = await request(app)
        .post(`/api/admin/opportunities/${opp1._id}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ action: 'remove', reason: 'Confirmed misleading claims in post' });
      expect(remRes.status).toBe(200);
      expect(remRes.body.data.opportunity.status).toBe('removed');
      expect(remRes.body.data.notifiedApplicantsCount).toBe(1);

      const notif = await Notification.findOne({
        user: learner._id,
        type: 'opportunity_closed',
      }).lean();
      expect(notif).toBeTruthy();

      // Moderate: dismiss opp2 -> marks report reviewed, leaves opp2 open
      const dismRes = await request(app)
        .post(`/api/admin/opportunities/${opp2._id}/moderate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ action: 'dismiss', reason: 'Reviewed posting and verified no policy issue' });
      expect(dismRes.status).toBe(200);
      expect(dismRes.body.data.opportunity.status).toBe('open');

      // Audit filtering
      const auditFiltered = await request(app)
        .get(`/api/admin/audit?action=opportunity_removed&actorId=${admin._id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(auditFiltered.status).toBe(200);
      expect(auditFiltered.body.data.items.length).toBe(1);
      expect(auditFiltered.body.data.items[0].targetId).toBe(opp1._id.toString());

      // Append-only: no update/delete endpoints exist
      const patchAudit = await request(app)
        .patch(`/api/admin/audit/${auditFiltered.body.data.items[0].id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ summary: 'tamper' });
      expect(patchAudit.status).toBe(404);
    });
  });
});
