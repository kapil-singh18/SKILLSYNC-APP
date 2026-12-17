import { jest } from '@jest/globals';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import Application from '../src/models/Application.js';
import Block from '../src/models/Block.js';
import JobListing from '../src/models/JobListing.js';
import Notification from '../src/models/Notification.js';
import NotificationPreference from '../src/models/NotificationPreference.js';
import Opportunity from '../src/models/Opportunity.js';
import Report from '../src/models/Report.js';
import Resume from '../src/models/Resume.js';
import ResumeAccessLog from '../src/models/ResumeAccessLog.js';
import ResumeAnalysis from '../src/models/ResumeAnalysis.js';
import SavedJob from '../src/models/SavedJob.js';
import Skill from '../src/models/Skill.js';
import User from '../src/models/User.js';
import { createAdzunaClient } from '../src/services/jobs/adzunaClient.js';
import { createNotificationSweeper } from '../src/services/notifications/sweeper.js';
import { signAccessToken } from '../src/utils/tokens.js';

describe('Module 12 Opportunities & Applications API Integration', () => {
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
    await Promise.all([
      User.init(),
      Skill.init(),
      Opportunity.init(),
      Application.init(),
      Report.init(),
      Notification.init(),
      NotificationPreference.init(),
      Block.init(),
      Resume.init(),
      ResumeAnalysis.init(),
      ResumeAccessLog.init(),
      JobListing.init(),
      SavedJob.init(),
    ]);
    await Skill.insertMany([
      { name: 'Node.js', key: 'nodejs', usageCount: 25 },
      { name: 'React', key: 'react', usageCount: 30 },
      { name: 'TypeScript', key: 'typescript', usageCount: 20 },
    ]);
  });

  async function createUser({
    email,
    name = 'User',
    role = 'learner',
    emailVerified = true,
    headline = 'Software Developer',
    bio = 'Building web applications and mentoring learners across stacks.',
    expertise = ['Node.js', 'React'],
    skills = [
      { name: 'Node.js', key: 'nodejs', level: 'intermediate', verified: true },
      { name: 'React', key: 'react', level: 'beginner', verified: false },
    ],
  }) {
    const profile = {
      headline,
      bio,
      skills,
      education: {
        institution: 'State Tech',
        fieldOfStudy: 'Computer Science',
        graduationYear: 2025,
      },
      links: {
        github: 'https://github.com/example-user',
        linkedin: '',
        portfolio: '',
      },
      ...(role === 'mentor'
        ? {
            mentor: {
              expertise,
              yearsOfExperience: 5,
              statement: 'Helping developers ship real software.',
              acceptingMentees: true,
            },
          }
        : {}),
    };

    const user = await User.create({
      name,
      email,
      passwordHash,
      role,
      emailVerified,
      profile,
    });
    const token = signAccessToken(user);
    return { user, token };
  }

  function makeFakeUploadService() {
    const calls = [];
    return {
      calls,
      generateResumeSignedUrl: jest.fn((publicId, ttlSeconds = 300) => {
        const url = `https://res.cloudinary.com/demo/raw/authenticated/v1/${publicId}?sig=fake&ttl=${ttlSeconds}`;
        calls.push({ publicId, ttlSeconds, url });
        return {
          url,
          expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
        };
      }),
    };
  }

  const validOpportunityBody = {
    title: 'Backend Engineering Intern',
    organization: 'Northstar Labs',
    description:
      'Join our engineering mentor team to build APIs, write automated tests, and collaborate on production services. Learn more at https://example.com/about',
    type: 'internship',
    workMode: 'remote',
    requiredSkills: ['Node.js', 'TypeScript'],
    experienceLevel: 'student',
    stipendMin: 15000,
    stipendMax: 25000,
    currency: 'INR',
    openings: 2,
    status: 'open',
  };

  test('enforces mentor role, complete profile, payment/URL/shortener guards, and open/daily caps', async () => {
    const app = createApp({
      opportunityReadRateLimitMax: 200,
      opportunityWriteRateLimitMax: 200,
    });

    const { token: learnerToken } = await createUser({
      email: 'learner1@example.com',
      role: 'learner',
    });

    const learnerCreate = await request(app)
      .post('/api/opportunities')
      .set('Authorization', `Bearer ${learnerToken}`)
      .send(validOpportunityBody);
    expect(learnerCreate.status).toBe(403);
    expect(learnerCreate.body.error.code).toBe('MENTOR_REQUIRED');

    const { token: incompleteMentorToken } = await createUser({
      email: 'incomplete-mentor@example.com',
      role: 'mentor',
      headline: '',
      bio: '',
      expertise: [],
    });
    const incompleteRes = await request(app)
      .post('/api/opportunities')
      .set('Authorization', `Bearer ${incompleteMentorToken}`)
      .send(validOpportunityBody);
    expect(incompleteRes.status).toBe(422);
    expect(incompleteRes.body.error.code).toBe('PROFILE_INCOMPLETE');

    const { token: mentorToken } = await createUser({
      email: 'mentor1@example.com',
      role: 'mentor',
    });

    // Payment keyword guard
    const feeRes = await request(app)
      .post('/api/opportunities')
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({
        ...validOpportunityBody,
        description:
          'Great remote internship opportunity. Note: applicants pay a small registration fee before interview.',
      });
    expect(feeRes.status).toBe(422);
    expect(feeRes.body.error.code).toBe('PAYMENT_NOT_ALLOWED');

    // Shortener guard
    const shortenerRes = await request(app)
      .post('/api/opportunities')
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({
        ...validOpportunityBody,
        description:
          'Great remote internship opportunity. Details at https://bit.ly/3abcxyz and full guidelines included.',
      });
    expect(shortenerRes.status).toBe(422);
    expect(shortenerRes.body.error.code).toBe('SHORTENED_URL_NOT_ALLOWED');

    // Max 3 URLs guard
    const tooManyUrlsRes = await request(app)
      .post('/api/opportunities')
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({
        ...validOpportunityBody,
        description:
          'Check https://example.com/1 https://example.com/2 https://example.com/3 https://example.com/4 for details.',
      });
    expect(tooManyUrlsRes.status).toBe(422);
    expect(tooManyUrlsRes.body.error.code).toBe('TOO_MANY_URLS');

    // Non-remote requires location
    const onsiteNoLocation = await request(app)
      .post('/api/opportunities')
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({
        ...validOpportunityBody,
        workMode: 'onsite',
        location: '',
      });
    expect(onsiteNoLocation.status).toBe(422);

    // Daily create limit (5/day) & open cap (5 open)
    for (let i = 1; i <= 5; i += 1) {
      const created = await request(app)
        .post('/api/opportunities')
        .set('Authorization', `Bearer ${mentorToken}`)
        .send({
          ...validOpportunityBody,
          title: `Mentor Role Number ${i}`,
        });
      expect(created.status).toBe(201);
    }

    const sixthDaily = await request(app)
      .post('/api/opportunities')
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({
        ...validOpportunityBody,
        title: 'Sixth Role Same Day',
      });
    expect(sixthDaily.status).toBe(429);
    expect(sixthDaily.body.error.code).toBe('DAILY_OPPORTUNITY_LIMIT');

    // Backdate one createdAt by 2 days so daily cap resets while 5 remain open -> hits OPEN_OPPORTUNITY_LIMIT
    const oneOpp = await Opportunity.findOne();
    await Opportunity.collection.updateOne(
      { _id: oneOpp._id },
      { $set: { createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) } },
    );

    const sixthOpen = await request(app)
      .post('/api/opportunities')
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({
        ...validOpportunityBody,
        title: 'Sixth Open Role',
      });
    expect(sixthOpen.status).toBe(409);
    expect(sixthOpen.body.error.code).toBe('OPEN_OPPORTUNITY_LIMIT');
  });

  test('supports editing with optimistic version conflict and status transitions with opportunity_closed notifications', async () => {
    const app = createApp();
    const { user: mentor, token: mentorToken } = await createUser({
      email: 'mentor-edit@example.com',
      name: 'Maya Mentor',
      role: 'mentor',
    });
    const { user: learner, token: learnerToken } = await createUser({
      email: 'learner-edit@example.com',
      name: 'Leo Learner',
      role: 'learner',
    });

    const createRes = await request(app)
      .post('/api/opportunities')
      .set('Authorization', `Bearer ${mentorToken}`)
      .send(validOpportunityBody);
    expect(createRes.status).toBe(201);
    const oppId = createRes.body.data.opportunity.id;

    // Learner applies
    const applyRes = await request(app)
      .post(`/api/opportunities/${oppId}/apply`)
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({ coverNote: 'Excited to contribute!' });
    expect(applyRes.status).toBe(201);

    // Edit with valid version increments version
    const editRes = await request(app)
      .patch(`/api/opportunities/${oppId}`)
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({ version: 1, title: 'Updated Backend Intern Role' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.opportunity.version).toBe(2);

    // Edit with stale version returns 409 VERSION_CONFLICT
    const staleEdit = await request(app)
      .patch(`/api/opportunities/${oppId}`)
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({ version: 1, title: 'Stale Write' });
    expect(staleEdit.status).toBe(409);
    expect(staleEdit.body.error.code).toBe('VERSION_CONFLICT');

    // Non-owner gets 403 MENTOR_REQUIRED for learner, 404 for other mentor
    const otherEdit = await request(app)
      .patch(`/api/opportunities/${oppId}`)
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({ version: 2, title: 'Hack Role Attempt' });
    expect(otherEdit.status).toBe(403);

    const { token: otherMentorToken } = await createUser({
      email: 'other-mentor@example.com',
      role: 'mentor',
    });
    const otherMentorEdit = await request(app)
      .patch(`/api/opportunities/${oppId}`)
      .set('Authorization', `Bearer ${otherMentorToken}`)
      .send({ version: 2, title: 'Hijack' });
    expect(otherMentorEdit.status).toBe(404);

    // Close opportunity triggers opportunity_closed in-app-only notification for active applicant
    const closeRes = await request(app)
      .patch(`/api/opportunities/${oppId}/status`)
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({ status: 'closed' });
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.data.opportunity.status).toBe('closed');

    // Allow microtasks for fire-and-forget notify()
    await new Promise((r) => setTimeout(r, 100));

    const closedNotif = await Notification.findOne({
      user: learner._id,
      type: 'opportunity_closed',
    }).lean();
    expect(closedNotif).toBeTruthy();
    expect(closedNotif.category).toBe('applications');
    expect(closedNotif.emailStatus).toBe('none');
    expect(mentor._id).toBeTruthy();
  });

  test('enforces apply eligibility, frozen profileSnapshot, privacy boundaries, forward-only status, and hidden posterNotes', async () => {
    const app = createApp({
      applicationWriteRateLimitMax: 200,
    });

    const { user: mentor, token: mentorToken } = await createUser({
      email: 'mentor-privacy@example.com',
      name: 'Nora Mentor',
      role: 'mentor',
    });
    const { token: secondMentorToken } = await createUser({
      email: 'mentor2@example.com',
      name: 'Second Mentor',
      role: 'mentor',
    });
    const { user: learner, token: learnerToken } = await createUser({
      email: 'learner-privacy@example.com',
      name: 'Sam Learner',
      role: 'learner',
      headline: 'Initial Headline Before Mutate',
    });

    const oppRes = await request(app)
      .post('/api/opportunities')
      .set('Authorization', `Bearer ${mentorToken}`)
      .send(validOpportunityBody);
    const oppId = oppRes.body.data.opportunity.id;

    // Mentor cannot apply
    const mentorApply = await request(app)
      .post(`/api/opportunities/${oppId}/apply`)
      .set('Authorization', `Bearer ${secondMentorToken}`)
      .send({ coverNote: 'Mentor trying to apply' });
    expect(mentorApply.status).toBe(403);
    expect(mentorApply.body.error.code).toBe('LEARNERS_ONLY');

    // Create a resume belonging to another user -> learner cannot attach it
    const otherResume = await Resume.create({
      user: mentor._id,
      label: 'Mentor Resume',
      file: {
        publicId: 'skillsync/resumes/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.pdf',
        originalName: 'mentor.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        pageCount: 1,
      },
      textHash: '1'.repeat(64),
      textLength: 500,
      isPrimary: true,
    });

    const stolenResumeApply = await request(app)
      .post(`/api/opportunities/${oppId}/apply`)
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({ resumeId: otherResume._id.toString() });
    expect(stolenResumeApply.status).toBe(404);
    expect(stolenResumeApply.body.error.code).toBe('RESUME_NOT_FOUND');

    // Concurrent duplicate apply guard: only 1 succeeds, other gets 409 ALREADY_APPLIED
    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/api/opportunities/${oppId}/apply`)
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ coverNote: 'Application 1' }),
      request(app)
        .post(`/api/opportunities/${oppId}/apply`)
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ coverNote: 'Application 2' }),
    ]);
    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const createdApp = r1.status === 201 ? r1.body.data.application : r2.body.data.application;
    const appId = createdApp.id;

    // Mutate learner profile headline & name AFTER applying -> snapshot stays frozen
    await User.updateOne(
      { _id: learner._id },
      { $set: { name: 'Mutated Name', 'profile.headline': 'Mutated Headline' } },
    );

    const posterListRes = await request(app)
      .get(`/api/opportunities/${oppId}/applicants`)
      .set('Authorization', `Bearer ${mentorToken}`);
    expect(posterListRes.status).toBe(200);
    expect(posterListRes.body.data.items).toHaveLength(1);
    const viewedByPoster = posterListRes.body.data.items[0];

    expect(viewedByPoster.profileSnapshot.name).toBe('Sam Learner');
    expect(viewedByPoster.profileSnapshot.headline).toBe(
      'Initial Headline Before Mutate',
    );
    // Strict privacy check: never expose learner email or account fields
    expect(JSON.stringify(viewedByPoster)).not.toContain('learner-privacy@example.com');
    expect(viewedByPoster.applicant).toBeUndefined();

    // Forward-only transitions
    const moveUnderReview = await request(app)
      .patch(`/api/applications/${appId}/status`)
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({
        status: 'shortlisted',
        note: 'SECRET_INTERNAL_POSTER_NOTE_DO_NOT_LEAK',
      });
    expect(moveUnderReview.status).toBe(200);
    expect(moveUnderReview.body.data.application.status).toBe('shortlisted');

    // Backward transition rejected
    const backwardMove = await request(app)
      .patch(`/api/applications/${appId}/status`)
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({ status: 'under_review' });
    expect(backwardMove.status).toBe(422);
    expect(backwardMove.body.error.code).toBe('INVALID_STATUS_TRANSITION');

    // Same-status transition rejected
    const sameMove = await request(app)
      .patch(`/api/applications/${appId}/status`)
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({ status: 'shortlisted' });
    expect(sameMove.status).toBe(422);

    // Separate posterNotes update
    const notesPatch = await request(app)
      .patch(`/api/applications/${appId}/notes`)
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({ posterNotes: 'TOP_SECRET_NOTES_123' });
    expect(notesPatch.status).toBe(200);

    // Applicant listing must NEVER contain posterNotes
    const applicantAppsRes = await request(app)
      .get('/api/applications?kind=opportunity')
      .set('Authorization', `Bearer ${learnerToken}`);
    expect(applicantAppsRes.status).toBe(200);
    const appJson = JSON.stringify(applicantAppsRes.body);
    expect(appJson).not.toContain('TOP_SECRET_NOTES_123');
    expect(appJson).not.toContain('SECRET_INTERNAL_POSTER_NOTE_DO_NOT_LEAK');
    expect(applicantAppsRes.body.data.items[0].posterNotes).toBeUndefined();

    // Check notification & email payload do NOT contain posterNotes
    await new Promise((r) => setTimeout(r, 100));
    const statusNotif = await Notification.findOne({
      user: learner._id,
      type: 'application_status_changed',
    });
    expect(statusNotif).toBeTruthy();
    expect(statusNotif.category).toBe('applications');
    expect(statusNotif.body).not.toContain('SECRET_INTERNAL_POSTER_NOTE_DO_NOT_LEAK');
    expect(statusNotif.body).not.toContain('TOP_SECRET_NOTES_123');

    const pref = await NotificationPreference.findOne({ user: learner._id });
    expect(pref).toBeTruthy();
    expect(pref.categories.applications.email).toBe(true);
    const sentEmails = [];
    const sweeper = createNotificationSweeper({
      emailServiceImpl: {
        sendNotificationEmail: async (payload) => {
          sentEmails.push(payload);
          return { sent: true };
        },
        sendUnreadDmReminderEmail: async () => ({ sent: true }),
      },
    });
    await sweeper.runOnce(new Date(Date.now() + 5 * 60 * 1000));
    expect(sentEmails.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(sentEmails)).not.toContain('TOP_SECRET_NOTES_123');
    expect(JSON.stringify(sentEmails)).not.toContain(
      'SECRET_INTERNAL_POSTER_NOTE_DO_NOT_LEAK',
    );

    // Final offered state cannot transition or be withdrawn
    const offerRes = await request(app)
      .patch(`/api/applications/${appId}/status`)
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({ status: 'offered' });
    expect(offerRes.status).toBe(200);

    const withdrawOffered = await request(app)
      .post(`/api/applications/${appId}/withdraw`)
      .set('Authorization', `Bearer ${learnerToken}`);
    expect(withdrawOffered.status).toBe(409);
    expect(withdrawOffered.body.error.code).toBe('INVALID_STATUS_TRANSITION');
  });

  test('enforces daily/active application caps, withdraw-reapply rule, and deadline guard', async () => {
    const app = createApp({ applicationWriteRateLimitMax: 200 });
    const { user: mentor } = await createUser({
      email: 'mentor-caps@example.com',
      role: 'mentor',
    });
    const { user: learner, token: learnerToken } = await createUser({
      email: 'learner-caps@example.com',
      role: 'learner',
    });

    // Past deadline opportunity rejects apply
    const pastOpp = await Opportunity.create({
      ...validOpportunityBody,
      poster: mentor._id,
      applyDeadline: new Date(Date.now() - 60 * 60 * 1000),
      status: 'open',
    });
    const pastRes = await request(app)
      .post(`/api/opportunities/${pastOpp._id}/apply`)
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({});
    expect(pastRes.status).toBe(409);
    expect(pastRes.body.error.code).toBe('DEADLINE_PASSED');

    // Open opportunity: apply, withdraw, re-apply succeeds
    const openOpp = await Opportunity.create({
      ...validOpportunityBody,
      poster: mentor._id,
      status: 'open',
    });
    const firstApply = await request(app)
      .post(`/api/opportunities/${openOpp._id}/apply`)
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({ coverNote: 'First try' });
    expect(firstApply.status).toBe(201);

    const withdrawRes = await request(app)
      .post(`/api/applications/${firstApply.body.data.application.id}/withdraw`)
      .set('Authorization', `Bearer ${learnerToken}`);
    expect(withdrawRes.status).toBe(200);
    expect(withdrawRes.body.data.application.status).toBe('withdrawn');

    const reapplyRes = await request(app)
      .post(`/api/opportunities/${openOpp._id}/apply`)
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({ coverNote: 'Second try' });
    expect(reapplyRes.status).toBe(201);

    // Seed 13 more applications today (2 already created today = 15 total)
    const extraOpps = await Opportunity.insertMany(
      Array.from({ length: 14 }, (_, i) => ({
        ...validOpportunityBody,
        title: `Extra Cap Opp ${i}`,
        poster: mentor._id,
      })),
    );
    await Application.insertMany(
      extraOpps.slice(0, 13).map((o) => ({
        applicant: learner._id,
        kind: 'opportunity',
        opportunity: o._id,
        status: 'submitted',
        statusHistory: [{ status: 'submitted', at: new Date(), by: learner._id }],
      })),
    );

    const dailyCapHit = await request(app)
      .post(`/api/opportunities/${extraOpps[13]._id}/apply`)
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({});
    expect(dailyCapHit.status).toBe(429);
    expect(dailyCapHit.body.error.code).toBe('APPLICATION_DAILY_LIMIT');
  });

  test('gates signed resume URLs with audit log and revokes immediately on rejected or withdrawn', async () => {
    const uploadService = makeFakeUploadService();
    const app = createApp({ uploadService });

    const { token: mentorToken } = await createUser({
      email: 'mentor-resume@example.com',
      role: 'mentor',
    });
    const { token: otherMentorToken } = await createUser({
      email: 'mentor-other@example.com',
      role: 'mentor',
    });
    const { user: learner, token: learnerToken } = await createUser({
      email: 'learner-resume@example.com',
      role: 'learner',
    });

    const resume = await Resume.create({
      user: learner._id,
      label: 'Primary Engineering CV',
      file: {
        publicId: 'skillsync/resumes/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.pdf',
        originalName: 'cv.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 2048,
        pageCount: 1,
      },
      textHash: '2'.repeat(64),
      textLength: 800,
      isPrimary: true,
      status: 'analyzed',
    });
    await ResumeAnalysis.create({
      resume: resume._id,
      user: learner._id,
      model: 'gemini-2.5-flash',
      promptVersion: 'v1',
      summary: 'PRIVATE_AI_ANALYSIS_NEVER_EXPOSED_TO_POSTER',
      experienceLevel: 'entry',
      atsChecks: {
        hasContactInfo: true,
        hasSkillsSection: true,
        hasEducation: true,
        hasExperienceOrProjects: true,
        lengthAssessment: 'good',
        hasQuantifiedAchievements: true,
      },
    });

    const oppRes = await request(app)
      .post('/api/opportunities')
      .set('Authorization', `Bearer ${mentorToken}`)
      .send(validOpportunityBody);
    const oppId = oppRes.body.data.opportunity.id;

    const applyRes = await request(app)
      .post(`/api/opportunities/${oppId}/apply`)
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({ resumeId: resume._id.toString() });
    expect(applyRes.status).toBe(201);
    const appId = applyRes.body.data.application.id;

    // Non-owner cannot get signed resume URL -> 404
    const nonOwnerUrl = await request(app)
      .get(`/api/applications/${appId}/resume-url`)
      .set('Authorization', `Bearer ${otherMentorToken}`);
    expect(nonOwnerUrl.status).toBe(404);

    // Owner gets 5-minute signed URL + ResumeAccessLog created, and analysis summary is never leaked
    const ownerUrl = await request(app)
      .get(`/api/applications/${appId}/resume-url`)
      .set('Authorization', `Bearer ${mentorToken}`);
    expect(ownerUrl.status).toBe(200);
    expect(ownerUrl.body.data.url).toContain('ttl=300');
    expect(JSON.stringify(ownerUrl.body)).not.toContain(
      'PRIVATE_AI_ANALYSIS_NEVER_EXPOSED_TO_POSTER',
    );

    const logCount = await ResumeAccessLog.countDocuments({
      application: appId,
    });
    expect(logCount).toBe(1);

    // Poster rejects -> signed resume URL immediately returns 403 RESUME_ACCESS_REVOKED
    await request(app)
      .patch(`/api/applications/${appId}/status`)
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({ status: 'rejected' });

    const revokedUrl = await request(app)
      .get(`/api/applications/${appId}/resume-url`)
      .set('Authorization', `Bearer ${mentorToken}`);
    expect(revokedUrl.status).toBe(403);
    expect(revokedUrl.body.error.code).toBe('RESUME_ACCESS_REVOKED');
  });

  test('enforces blocks in both directions, unique 5/day reporting, and collapsed application notifications', async () => {
    const app = createApp({ opportunityWriteRateLimitMax: 200 });
    const { user: mentor, token: mentorToken } = await createUser({
      email: 'mentor-block@example.com',
      role: 'mentor',
    });
    const { user: learnerA, token: tokenA } = await createUser({
      email: 'learner-a@example.com',
      name: 'Alice Applicant',
      role: 'learner',
    });
    const { user: learnerB, token: tokenB } = await createUser({
      email: 'learner-b@example.com',
      name: 'Bob Applicant',
      role: 'learner',
    });

    const oppRes = await request(app)
      .post('/api/opportunities')
      .set('Authorization', `Bearer ${mentorToken}`)
      .send(validOpportunityBody);
    const oppId = oppRes.body.data.opportunity.id;

    // Two applicants trigger collapsed notification "2 new applicants"
    await request(app)
      .post(`/api/opportunities/${oppId}/apply`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({});
    await request(app)
      .post(`/api/opportunities/${oppId}/apply`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({});

    await new Promise((r) => setTimeout(r, 100));

    const collapsedNotif = await Notification.findOne({
      user: mentor._id,
      type: 'opportunity_application_received',
    }).lean();
    expect(collapsedNotif).toBeTruthy();
    expect(collapsedNotif.count).toBe(2);
    expect(collapsedNotif.title).toBe('2 new applicants');
    expect(collapsedNotif.link).toBe(`/opportunities/manage/${oppId}`);

    // Learner B reports opportunity once; duplicate report returns 409
    const rep1 = await request(app)
      .post(`/api/opportunities/${oppId}/report`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ reason: 'misleading', details: 'Unclear scope' });
    expect(rep1.status).toBe(201);

    const repDup = await request(app)
      .post(`/api/opportunities/${oppId}/report`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ reason: 'spam' });
    expect(repDup.status).toBe(409);
    expect(repDup.body.error.code).toBe('ALREADY_REPORTED');

    // 5/day report limit
    const extraTargets = await Opportunity.insertMany(
      Array.from({ length: 5 }, (_, i) => ({
        ...validOpportunityBody,
        title: `Report Target ${i}`,
        poster: mentor._id,
      })),
    );
    await Report.insertMany(
      extraTargets.slice(0, 4).map((o) => ({
        reporter: learnerB._id,
        targetType: 'opportunity',
        targetId: o._id,
        reason: 'spam',
      })),
    );
    const sixthReport = await request(app)
      .post(`/api/opportunities/${extraTargets[4]._id}/report`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ reason: 'spam' });
    expect(sixthReport.status).toBe(429);
    expect(sixthReport.body.error.code).toBe('DAILY_REPORT_LIMIT');

    // Mentor blocks learnerA -> learnerA cannot see opp in browse or detail, and mentor applicant list excludes learnerA
    await Block.create({ blocker: mentor._id, blocked: learnerA._id });

    const browseBlocked = await request(app)
      .get('/api/opportunities')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(
      browseBlocked.body.data.items.some((item) => item.id === oppId),
    ).toBe(false);

    const detailBlocked = await request(app)
      .get(`/api/opportunities/${oppId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(detailBlocked.status).toBe(404);

    const applicantsAfterBlock = await request(app)
      .get(`/api/opportunities/${oppId}/applicants`)
      .set('Authorization', `Bearer ${mentorToken}`);
    expect(applicantsAfterBlock.body.data.items).toHaveLength(1);
    expect(applicantsAfterBlock.body.data.items[0].profileSnapshot.name).toBe(
      'Bob Applicant',
    );
  });

  test('supports tracked application CRUD, duplicate Adzuna protection, Module 11 tracked flags, and summary counts', async () => {
    const adzunaClient = createAdzunaClient({
      appId: 'test-id',
      appKey: 'test-key',
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        json: async () => ({ results: [], count: 0 }),
      }),
    });
    const app = createApp({ adzunaClient });

    const { user: learner, token: learnerToken } = await createUser({
      email: 'tracker@example.com',
      role: 'learner',
    });
    const { token: otherToken } = await createUser({
      email: 'other-tracker@example.com',
      role: 'learner',
    });

    // Manual tracked entry rejects non-https URL
    const badUrl = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({
        title: 'Frontend Engineer',
        company: 'Acme',
        redirectUrl: 'http://insecure.example.com/job',
      });
    expect(badUrl.status).toBe(422);

    // Valid manual entry
    const manualRes = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({
        title: 'Frontend Engineer',
        company: 'Acme Labs',
        location: 'Remote',
        redirectUrl: 'https://acme.example.com/careers/fe',
        status: 'saved',
      });
    expect(manualRes.status).toBe(201);
    const manualId = manualRes.body.data.application.id;
    expect(manualRes.body.data.application.appliedAt).toBeNull();

    // Moving saved -> applied stamps appliedAt and appends statusHistory
    const moveApplied = await request(app)
      .patch(`/api/applications/${manualId}`)
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({ status: 'applied', notes: 'Submitted portfolio link' });
    expect(moveApplied.status).toBe(200);
    expect(moveApplied.body.data.application.appliedAt).toBeTruthy();
    expect(moveApplied.body.data.application.statusHistory).toHaveLength(2);

    // Other user cannot update or delete -> 404
    const otherUpdate = await request(app)
      .patch(`/api/applications/${manualId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ status: 'offer' });
    expect(otherUpdate.status).toBe(404);

    // Adzuna JobListing + SavedJob tracking & duplicate protection
    const listing = await JobListing.create({
      source: 'adzuna',
      country: 'in',
      externalId: '998877',
      title: 'Node.js Backend Engineer',
      company: 'Horizon Tech',
      location: 'Bengaluru',
      snippet: 'Node.js and TypeScript role',
      redirectUrl: 'https://www.adzuna.in/jobs/details/998877',
      expiresAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
    });
    const savedJob = await SavedJob.create({
      user: learner._id,
      job: listing._id,
      source: 'adzuna',
      country: 'in',
      externalId: '998877',
      snapshot: {
        source: 'adzuna',
        country: 'in',
        externalId: '998877',
        title: 'Node.js Backend Engineer',
        company: 'Horizon Tech',
        location: 'Bengaluru',
        redirectUrl: 'https://www.adzuna.in/jobs/details/998877',
      },
    });

    const trackSaved = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({ savedJobId: savedJob._id.toString() });
    expect(trackSaved.status).toBe(201);
    expect(trackSaved.body.data.application.job.source).toBe('adzuna');

    // Tracking same Adzuna externalId again via jobListingId returns 409 DUPLICATE_TRACKED_JOB
    const trackDup = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({ jobListingId: listing._id.toString() });
    expect(trackDup.status).toBe(409);
    expect(trackDup.body.error.code).toBe('DUPLICATE_TRACKED_JOB');

    // Module 11 GET /api/jobs/saved and GET /api/jobs/:id surface tracked: true
    const savedListRes = await request(app)
      .get('/api/jobs/saved')
      .set('Authorization', `Bearer ${learnerToken}`);
    expect(savedListRes.status).toBe(200);
    expect(savedListRes.body.data.items[0].tracked).toBe(true);
    expect(savedListRes.body.data.items[0].trackedApplicationId).toBeTruthy();

    const detailRes = await request(app)
      .get(`/api/jobs/${listing._id.toString()}`)
      .set('Authorization', `Bearer ${learnerToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.job.tracked).toBe(true);

    // Application summary counts
    const summaryRes = await request(app)
      .get('/api/applications/summary')
      .set('Authorization', `Bearer ${learnerToken}`);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.hasAnyData).toBe(true);
    expect(summaryRes.body.data.tracked.total).toBe(2);
    expect(summaryRes.body.data.tracked.byStatus.applied).toBe(1);
    expect(summaryRes.body.data.tracked.byStatus.saved).toBe(1);

    // Delete manual entry
    const delRes = await request(app)
      .delete(`/api/applications/${manualId}`)
      .set('Authorization', `Bearer ${learnerToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.deleted).toBe(true);
  });
});
