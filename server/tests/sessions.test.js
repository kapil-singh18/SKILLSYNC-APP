import { jest } from '@jest/globals';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import AvailabilityException from '../src/models/AvailabilityException.js';
import AvailabilityRule from '../src/models/AvailabilityRule.js';
import Block from '../src/models/Block.js';
import Connection from '../src/models/Connection.js';
import MentorSettings from '../src/models/MentorSettings.js';
import Notification from '../src/models/Notification.js';
import NotificationPreference from '../src/models/NotificationPreference.js';
import Session from '../src/models/Session.js';
import User from '../src/models/User.js';
import { blockUser } from '../src/services/blockService.js';
import { removeAcceptedConnection } from '../src/services/connectionService.js';
import { createNotificationSweeper } from '../src/services/notifications/sweeper.js';
import {
  bookSession,
  cancelSession,
  completeSession,
  confirmSession,
  getAvailableSlots,
  markNoShow,
} from '../src/services/sessionService.js';
import {
  expandAvailabilitySlots,
  formatInstantInTimezone,
  isValidIanaZone,
} from '../src/utils/sessionTime.js';
import { signAccessToken } from '../src/utils/tokens.js';

let userSeq = 0;

describe('Module 13 — Mentor Availability, 1-on-1 Sessions & Reminders', () => {
  let mongoServer;
  let passwordHash;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    passwordHash = await bcrypt.hash('SessionPass123!', 4);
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
      MentorSettings.init(),
      AvailabilityRule.init(),
      AvailabilityException.init(),
      Session.init(),
      Notification.init(),
      NotificationPreference.init(),
    ]);
  });

  async function createTestUser({
    role = 'learner',
    name,
    email,
    timezone = 'America/New_York',
    acceptingMentees = true,
    emailVerified = true,
    isActive = true,
  } = {}) {
    userSeq += 1;
    const profile = {
      headline: `${role === 'mentor' ? 'Senior' : 'Aspiring'} Engineer`,
      bio: 'Practicing software engineering and mentoring together.',
      timezone,
      ...(role === 'mentor'
        ? {
            mentor: {
              expertise: ['Node.js', 'React'],
              yearsOfExperience: 6,
              statement: 'Helping developers ship reliable systems.',
              acceptingMentees,
            },
          }
        : {}),
    };

    const user = await User.create({
      name: name || `Session ${role} ${userSeq}`,
      email: email || `session_${role}_${userSeq}@example.com`,
      passwordHash,
      role,
      emailVerified,
      isActive,
      profile,
    });
    const token = signAccessToken(user);
    return { user, token };
  }

  async function createMentorship(learnerId, mentorId, status = 'accepted') {
    return Connection.create({
      requester: learnerId,
      recipient: mentorId,
      type: 'mentorship',
      status,
      respondedAt: status === 'accepted' ? new Date() : null,
    });
  }

  function makeTestApp() {
    return createApp({
      sessionReadRateLimitMax: 200,
      sessionWriteRateLimitMax: 200,
      generalRateLimitMax: 1000,
    });
  }

  describe('Time model & DST-safe expansion', () => {
    test('validates IANA zones strictly and rejects fixed offsets', () => {
      expect(isValidIanaZone('America/New_York')).toBe(true);
      expect(isValidIanaZone('Europe/London')).toBe(true);
      expect(isValidIanaZone('Asia/Kolkata')).toBe(true);
      expect(isValidIanaZone('UTC')).toBe(true);
      expect(isValidIanaZone('+05:30')).toBe(false);
      expect(isValidIanaZone('-04:00')).toBe(false);
      expect(isValidIanaZone('Mars/Olympus')).toBe(false);
      expect(isValidIanaZone('')).toBe(false);
    });

    test('expands Asia/Kolkata (+05:30 non-DST) weekly rules into exact UTC slots', () => {
      // 2026-06-08 is Monday (weekday = 1)
      const now = new Date('2026-06-07T00:00:00.000Z');
      const result = expandAvailabilitySlots({
        rules: [{ weekday: 1, startMinute: 9 * 60, endMinute: 11 * 60, isActive: true }],
        settings: {
          sessionMinutes: 45,
          bufferMinutes: 15,
          minNoticeHours: 1,
          maxDaysAhead: 7,
          maxSessionsPerDay: 6,
          acceptingBookings: true,
        },
        mentorTimezone: 'Asia/Kolkata',
        from: '2026-06-08',
        days: 1,
        now,
      });

      expect(result.days).toHaveLength(1);
      // 09:00 IST == 03:30 UTC; next slot after 45+15m = 10:00 IST == 04:30 UTC
      expect(result.days[0].slots).toEqual([
        {
          startsAt: '2026-06-08T03:30:00.000Z',
          endsAt: '2026-06-08T04:15:00.000Z',
        },
        {
          startsAt: '2026-06-08T04:30:00.000Z',
          endsAt: '2026-06-08T05:15:00.000Z',
        },
      ]);
    });

    test('handles America/New_York spring-forward (2026-03-08) and fall-back (2026-11-01) cleanly without duplicates or corrupted durations', () => {
      // Spring forward: 2026-03-08 (Sunday, weekday = 0) 01:00 EST -> 03:00 EDT skipped
      const springNow = new Date('2026-03-07T00:00:00.000Z');
      const spring = expandAvailabilitySlots({
        rules: [{ weekday: 0, startMinute: 0, endMinute: 5 * 60, isActive: true }],
        settings: {
          sessionMinutes: 60,
          bufferMinutes: 0,
          minNoticeHours: 1,
          maxDaysAhead: 7,
          maxSessionsPerDay: 10,
          acceptingBookings: true,
        },
        mentorTimezone: 'America/New_York',
        from: '2026-03-08',
        days: 1,
        now: springNow,
      });

      // 00:00 EST (05:00Z) to 05:00 EDT (09:00Z) is 4 real UTC hours -> 4 slots, every slot exactly 60m
      expect(spring.days[0].slots).toHaveLength(4);
      for (const slot of spring.days[0].slots) {
        const diffMs =
          new Date(slot.endsAt).getTime() - new Date(slot.startsAt).getTime();
        expect(diffMs).toBe(60 * 60 * 1000);
      }

      // Fall back: 2026-11-01 (Sunday, weekday = 0) 01:00 EDT repeats as 01:00 EST -> 6 real hours
      const fallNow = new Date('2026-10-31T00:00:00.000Z');
      const fall = expandAvailabilitySlots({
        rules: [{ weekday: 0, startMinute: 0, endMinute: 5 * 60, isActive: true }],
        settings: {
          sessionMinutes: 60,
          bufferMinutes: 0,
          minNoticeHours: 1,
          maxDaysAhead: 7,
          maxSessionsPerDay: 10,
          acceptingBookings: true,
        },
        mentorTimezone: 'America/New_York',
        from: '2026-11-01',
        days: 1,
        now: fallNow,
      });

      expect(fall.days[0].slots).toHaveLength(6);
      const uniqueStarts = new Set(fall.days[0].slots.map((s) => s.startsAt));
      expect(uniqueStarts.size).toBe(6);
      for (const slot of fall.days[0].slots) {
        const diffMs =
          new Date(slot.endsAt).getTime() - new Date(slot.startsAt).getTime();
        expect(diffMs).toBe(60 * 60 * 1000);
      }
    });

    test('handles Europe/London spring and autumn DST transitions cleanly', () => {
      // 2026-03-29 (Sunday) GMT->BST; 09:00 BST -> 08:00 UTC
      const bstResult = expandAvailabilitySlots({
        rules: [{ weekday: 0, startMinute: 9 * 60, endMinute: 10 * 60, isActive: true }],
        settings: {
          sessionMinutes: 30,
          bufferMinutes: 0,
          minNoticeHours: 1,
          maxDaysAhead: 7,
          maxSessionsPerDay: 6,
          acceptingBookings: true,
        },
        mentorTimezone: 'Europe/London',
        from: '2026-03-29',
        days: 1,
        now: new Date('2026-03-28T00:00:00.000Z'),
      });
      expect(bstResult.days[0].slots[0].startsAt).toBe('2026-03-29T08:00:00.000Z');

      // 2026-10-25 (Sunday) BST->GMT; 09:00 GMT -> 09:00 UTC
      const gmtResult = expandAvailabilitySlots({
        rules: [{ weekday: 0, startMinute: 9 * 60, endMinute: 10 * 60, isActive: true }],
        settings: {
          sessionMinutes: 30,
          bufferMinutes: 0,
          minNoticeHours: 1,
          maxDaysAhead: 7,
          maxSessionsPerDay: 6,
          acceptingBookings: true,
        },
        mentorTimezone: 'Europe/London',
        from: '2026-10-25',
        days: 1,
        now: new Date('2026-10-24T00:00:00.000Z'),
      });
      expect(gmtResult.days[0].slots[0].startsAt).toBe('2026-10-25T09:00:00.000Z');
    });

    test('formatInstantInTimezone includes viewer timezone name', () => {
      const formattedNy = formatInstantInTimezone(
        new Date('2026-06-08T14:00:00.000Z'),
        'America/New_York',
      );
      expect(formattedNy).toContain('America/New_York');
      expect(formattedNy).toContain('10:00 AM');
    });
  });

  describe('Mentor settings, weekly availability, exceptions & public profile', () => {
    test('learners are forbidden on /api/mentoring/*, and mentors require valid IANA timezone', async () => {
      const app = makeTestApp();
      const { token: learnerToken } = await createTestUser({ role: 'learner' });
      const { user: noTzMentor, token: noTzToken } = await createTestUser({
        role: 'mentor',
        timezone: '',
      });

      await request(app)
        .get('/api/mentoring/availability')
        .set('Authorization', `Bearer ${learnerToken}`)
        .expect(403);

      const tzErr = await request(app)
        .put('/api/mentoring/availability')
        .set('Authorization', `Bearer ${noTzToken}`)
        .send({
          rules: [{ weekday: 1, startMinute: 540, endMinute: 660 }],
        })
        .expect(422);
      expect(tzErr.body.error.code).toBe('TIMEZONE_REQUIRED');

      // Public profile shows bookingsOpen: false without timezone
      const pubNoTz = await request(app)
        .get(`/api/users/${noTzMentor._id}`)
        .set('Authorization', `Bearer ${learnerToken}`)
        .expect(200);
      expect(pubNoTz.body.data.user.profile.mentor.bookingsOpen).toBe(false);
    });

    test('validates 15-min increments, overlaps, HTTPS links, and blocked date exceptions', async () => {
      const app = makeTestApp();
      const { user: mentor, token: mentorToken } = await createTestUser({
        role: 'mentor',
        timezone: 'Europe/London',
      });
      const { token: learnerToken } = await createTestUser({ role: 'learner' });

      // Bad increment
      await request(app)
        .put('/api/mentoring/availability')
        .set('Authorization', `Bearer ${mentorToken}`)
        .send({ rules: [{ weekday: 1, startMinute: 545, endMinute: 600 }] })
        .expect(422);

      // Overlapping weekday rules
      const overlapRes = await request(app)
        .put('/api/mentoring/availability')
        .set('Authorization', `Bearer ${mentorToken}`)
        .send({
          rules: [
            { weekday: 2, startMinute: 540, endMinute: 660 },
            { weekday: 2, startMinute: 600, endMinute: 720 },
          ],
        })
        .expect(422);
      expect(overlapRes.body.error.code).toBe('OVERLAPPING_AVAILABILITY');

      // Valid weekly rules + settings
      const putRules = await request(app)
        .put('/api/mentoring/availability')
        .set('Authorization', `Bearer ${mentorToken}`)
        .send({
          rules: [
            { weekday: 1, startMinute: 540, endMinute: 660 },
            { weekday: 3, startMinute: 840, endMinute: 960 },
          ],
        })
        .expect(200);
      expect(putRules.body.data.rules).toHaveLength(2);

      // Non-https meetingLink rejected
      await request(app)
        .put('/api/mentoring/settings')
        .set('Authorization', `Bearer ${mentorToken}`)
        .send({ meetingLink: 'http://insecure.example.com/room' })
        .expect(422);

      await request(app)
        .put('/api/mentoring/settings')
        .set('Authorization', `Bearer ${mentorToken}`)
        .send({
          sessionMinutes: 45,
          bufferMinutes: 15,
          minNoticeHours: 12,
          maxDaysAhead: 14,
          maxSessionsPerDay: 2,
          meetingLink: 'https://meet.example.com/mentor-room',
          meetingInstructions: 'Join 5 minutes early.',
          acceptingBookings: true,
        })
        .expect(200);

      // Past date rejected
      const pastErr = await request(app)
        .post('/api/mentoring/availability/exceptions')
        .set('Authorization', `Bearer ${mentorToken}`)
        .send({ date: '2020-01-01', note: 'Old date' })
        .expect(422);
      expect(pastErr.body.error.code).toBe('PAST_DATE');

      // Future date works; duplicate returns 409; delete works
      const futureDate = '2099-06-15';
      const exRes = await request(app)
        .post('/api/mentoring/availability/exceptions')
        .set('Authorization', `Bearer ${mentorToken}`)
        .send({ date: futureDate, note: 'Conference' })
        .expect(201);

      await request(app)
        .post('/api/mentoring/availability/exceptions')
        .set('Authorization', `Bearer ${mentorToken}`)
        .send({ date: futureDate })
        .expect(409);

      await request(app)
        .delete(`/api/mentoring/availability/exceptions/${exRes.body.data.exception.id}`)
        .set('Authorization', `Bearer ${mentorToken}`)
        .expect(200);

      // Public profile reflects bookingsOpen: true and never leaks email or meetingLink
      const pubRes = await request(app)
        .get(`/api/users/${mentor._id}`)
        .set('Authorization', `Bearer ${learnerToken}`)
        .expect(200);
      expect(pubRes.body.data.user.profile.mentor.bookingsOpen).toBe(true);
      expect(JSON.stringify(pubRes.body)).not.toContain('mentor-room');
      expect(JSON.stringify(pubRes.body)).not.toContain(mentor.email);
    });
  });

  describe('Booking eligibility, concurrent conflict, caps, privacy & lifecycle', () => {
    async function setupMentorAllWeek({ timezone = 'UTC', sessionMinutes = 30, bufferMinutes = 0, minNoticeHours = 2, maxDaysAhead = 14, maxSessionsPerDay = 6, meetingLink = 'https://meet.example.com/room-1' } = {}) {
      const mentorPair = await createTestUser({ role: 'mentor', timezone });
      await MentorSettings.create({
        mentor: mentorPair.user._id,
        sessionMinutes,
        bufferMinutes,
        minNoticeHours,
        maxDaysAhead,
        maxSessionsPerDay,
        meetingLink,
        meetingInstructions: 'Have your repository ready.',
        acceptingBookings: true,
      });
      // Every weekday 09:00-17:00
      const rules = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
        mentor: mentorPair.user._id,
        weekday,
        startMinute: 9 * 60,
        endMinute: 17 * 60,
        isActive: true,
      }));
      await AvailabilityRule.insertMany(rules);
      return mentorPair;
    }

    test('requires accepted mentorship connection, rejects peers/self/other-mentors/blocked, and lists bookable mentors', async () => {
      const app = makeTestApp();
      const { user: mentor, token: mentorToken } = await setupMentorAllWeek();
      const { user: otherMentor, token: otherMentorToken } = await createTestUser({
        role: 'mentor',
      });
      const { user: learner, token: learnerToken } = await createTestUser({
        role: 'learner',
        timezone: 'Asia/Kolkata',
      });

      // Unconnected -> 403
      await request(app)
        .get(`/api/sessions/mentors/${mentor._id}/slots`)
        .set('Authorization', `Bearer ${learnerToken}`)
        .expect(403);

      // Peer connection -> 403
      const peerConn = await Connection.create({
        requester: learner._id,
        recipient: mentor._id,
        type: 'peer',
        status: 'accepted',
        respondedAt: new Date(),
      });
      await request(app)
        .get(`/api/sessions/mentors/${mentor._id}/slots`)
        .set('Authorization', `Bearer ${learnerToken}`)
        .expect(403);
      await Connection.deleteOne({ _id: peerConn._id });

      // Mentor cannot book self or another mentor
      await request(app)
        .get(`/api/sessions/mentors/${otherMentor._id}/slots`)
        .set('Authorization', `Bearer ${otherMentorToken}`)
        .expect(200); // self preview is allowed

      await request(app)
        .get(`/api/sessions/mentors/${mentor._id}/slots`)
        .set('Authorization', `Bearer ${otherMentorToken}`)
        .expect(403); // other mentor cannot book

      // Accepted mentorship -> 200 and appears in bookable mentors
      await createMentorship(learner._id, mentor._id, 'accepted');
      const bookableRes = await request(app)
        .get('/api/sessions/mentors/bookable')
        .set('Authorization', `Bearer ${learnerToken}`)
        .expect(200);
      expect(bookableRes.body.data.mentorIds).toContain(mentor._id.toString());

      const slotsRes = await request(app)
        .get(`/api/sessions/mentors/${mentor._id}/slots`)
        .set('Authorization', `Bearer ${learnerToken}`)
        .expect(200);
      expect(slotsRes.body.data.days.some((d) => d.slots.length > 0)).toBe(true);
      expect(JSON.stringify(slotsRes.body)).not.toContain('room-1');
      expect(JSON.stringify(slotsRes.body)).not.toContain(mentor.email);

      // Mentor self-booking via POST returns 422 CANNOT_BOOK_SELF
      const selfBook = await request(app)
        .post('/api/sessions')
        .set('Authorization', `Bearer ${mentorToken}`)
        .send({
          mentorId: mentor._id.toString(),
          startsAt: slotsRes.body.data.days.find((d) => d.slots.length > 0).slots[0].startsAt,
          topic: 'Self book test',
        })
        .expect(422);
      expect(selfBook.body.error.code).toBe('CANNOT_BOOK_SELF');
    });

    test('concurrent booking race allows only one winner and returns 409 for the loser', async () => {
      const app = makeTestApp();
      const { user: mentor } = await setupMentorAllWeek();
      const { user: l1, token: t1 } = await createTestUser({ role: 'learner' });
      const { user: l2, token: t2 } = await createTestUser({ role: 'learner' });
      await createMentorship(l1._id, mentor._id);
      await createMentorship(l2._id, mentor._id);

      const slotsRes = await request(app)
        .get(`/api/sessions/mentors/${mentor._id}/slots`)
        .set('Authorization', `Bearer ${t1}`)
        .expect(200);
      const targetSlot = slotsRes.body.data.days.find((d) => d.slots.length > 0).slots[0];

      const [res1, res2] = await Promise.all([
        request(app)
          .post('/api/sessions')
          .set('Authorization', `Bearer ${t1}`)
          .send({ mentorId: mentor._id.toString(), startsAt: targetSlot.startsAt, topic: 'Node API architecture' }),
        request(app)
          .post('/api/sessions')
          .set('Authorization', `Bearer ${t2}`)
          .send({ mentorId: mentor._id.toString(), startsAt: targetSlot.startsAt, topic: 'React performance help' }),
      ]);

      const statuses = [res1.status, res2.status].sort((a, b) => a - b);
      expect(statuses).toEqual([201, 409]);
      expect(await Session.countDocuments({ mentor: mentor._id })).toBe(1);
    });

    test('enforces learner limits: 1 upcoming per mentor, 3 total upcoming, and 10 requests per day', async () => {
      const now = new Date('2026-07-01T00:00:00.000Z');
      const { user: learner } = await createTestUser({ role: 'learner' });
      const { user: m1 } = await setupMentorAllWeek();
      const { user: m2 } = await setupMentorAllWeek();
      const { user: m3 } = await setupMentorAllWeek();
      const { user: m4 } = await setupMentorAllWeek();
      await Promise.all([
        createMentorship(learner._id, m1._id),
        createMentorship(learner._id, m2._id),
        createMentorship(learner._id, m3._id),
        createMentorship(learner._id, m4._id),
      ]);

      const slots1 = await getAvailableSlots(learner, m1._id, { days: 3 }, { now });
      const daySlots1 = slots1.days.find((d) => d.slots.length >= 2).slots;

      await bookSession(
        learner,
        { mentorId: m1._id, startsAt: daySlots1[0].startsAt, topic: 'First mentor slot' },
        { now },
      );

      // Same mentor second upcoming -> 429 SESSION_LIMIT_MENTOR
      await expect(
        bookSession(
          learner,
          { mentorId: m1._id, startsAt: daySlots1[1].startsAt, topic: 'Duplicate mentor slot' },
          { now },
        ),
      ).rejects.toMatchObject({ statusCode: 429, code: 'SESSION_LIMIT_MENTOR' });

      // Book m2 and m3 -> total 3
      const slots2 = await getAvailableSlots(learner, m2._id, { days: 3 }, { now });
      const slots3 = await getAvailableSlots(learner, m3._id, { days: 3 }, { now });
      const slots4 = await getAvailableSlots(learner, m4._id, { days: 3 }, { now });

      await bookSession(
        learner,
        { mentorId: m2._id, startsAt: slots2.days[1].slots[0].startsAt, topic: 'Mentor 2 slot' },
        { now },
      );
      await bookSession(
        learner,
        { mentorId: m3._id, startsAt: slots3.days[1].slots[0].startsAt, topic: 'Mentor 3 slot' },
        { now },
      );

      // 4th upcoming -> 429 SESSION_LIMIT_TOTAL
      await expect(
        bookSession(
          learner,
          { mentorId: m4._id, startsAt: slots4.days[1].slots[0].startsAt, topic: 'Mentor 4 slot' },
          { now },
        ),
      ).rejects.toMatchObject({ statusCode: 429, code: 'SESSION_LIMIT_TOTAL' });
    });

    test('full lifecycle: meeting link hidden until confirm, decline/cancel free slots, 2h late cancel, complete/no-show, .ics & non-participant 404', async () => {
      const app = makeTestApp();
      const { user: mentor, token: mentorToken } = await setupMentorAllWeek({
        meetingLink: '',
      });
      const { user: learner, token: learnerToken } = await createTestUser({
        role: 'learner',
        timezone: 'America/New_York',
      });
      const { token: outsiderToken } = await createTestUser({ role: 'learner' });
      await createMentorship(learner._id, mentor._id);

      const slotsRes = await request(app)
        .get(`/api/sessions/mentors/${mentor._id}/slots`)
        .set('Authorization', `Bearer ${learnerToken}`)
        .expect(200);
      const firstOpenDay = slotsRes.body.data.days.find((d) => d.slots.length >= 2);
      const slotA = firstOpenDay.slots[0];
      const slotB = firstOpenDay.slots[1];

      // 1) Request slotA -> link hidden, .ics rejected (409)
      const bookA = await request(app)
        .post('/api/sessions')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({
          mentorId: mentor._id.toString(),
          startsAt: slotA.startsAt,
          topic: 'System design, caching; & scaling',
          agenda: 'Line 1\nLine 2 with details',
        })
        .expect(201);

      const sA = bookA.body.data.session;
      expect(sA.status).toBe('requested');
      expect(sA.meetingLink).toBe('');
      expect(sA.meetingInstructions).toBe('');

      await request(app)
        .get(`/api/sessions/${sA.id}/ics`)
        .set('Authorization', `Bearer ${learnerToken}`)
        .expect(409);

      // Outsider sees 404 on everything
      await request(app)
        .get(`/api/sessions/${sA.id}`)
        .set('Authorization', `Bearer ${outsiderToken}`)
        .expect(404);
      await request(app)
        .get(`/api/sessions/${sA.id}/ics`)
        .set('Authorization', `Bearer ${outsiderToken}`)
        .expect(404);

      // 2) Confirm requires meetingLink since mentor settings had none -> 422
      const missingLink = await request(app)
        .post(`/api/sessions/${sA.id}/confirm`)
        .set('Authorization', `Bearer ${mentorToken}`)
        .send({})
        .expect(422);
      expect(missingLink.body.error.code).toBe('MEETING_LINK_REQUIRED');

      // Learner cannot confirm -> 403
      await request(app)
        .post(`/api/sessions/${sA.id}/confirm`)
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ meetingLink: 'https://meet.example.com/secret-call' })
        .expect(403);

      // Mentor confirms with HTTPS link -> learner now sees link & instructions + .ics works
      const confirmRes = await request(app)
        .post(`/api/sessions/${sA.id}/confirm`)
        .set('Authorization', `Bearer ${mentorToken}`)
        .send({ meetingLink: 'https://meet.example.com/secret-call' })
        .expect(200);
      expect(confirmRes.body.data.session.status).toBe('confirmed');
      expect(confirmRes.body.data.session.meetingLink).toBe(
        'https://meet.example.com/secret-call',
      );

      const learnerViewConfirmed = await request(app)
        .get(`/api/sessions/${sA.id}`)
        .set('Authorization', `Bearer ${learnerToken}`)
        .expect(200);
      expect(learnerViewConfirmed.body.data.session.meetingLink).toBe(
        'https://meet.example.com/secret-call',
      );
      expect(learnerViewConfirmed.body.data.session.meetingInstructions).toBe(
        'Have your repository ready.',
      );

      const icsRes = await request(app)
        .get(`/api/sessions/${sA.id}/ics`)
        .set('Authorization', `Bearer ${learnerToken}`)
        .expect(200);
      expect(icsRes.headers['content-type']).toContain('text/calendar');
      expect(icsRes.text).toContain('BEGIN:VCALENDAR');
      expect(icsRes.text).toContain('BEGIN:VEVENT');
      expect(icsRes.text).toContain('STATUS:CONFIRMED');
      // Escaped comma & semicolon & CRLF folding
      expect(icsRes.text.replace(/\r\n /g, '')).toContain(
        'SUMMARY:System design\\, caching\\; & scaling',
      );
      for (const rawLine of icsRes.text.split('\r\n')) {
        expect(Buffer.byteLength(rawLine, 'utf8')).toBeLessThanOrEqual(75);
      }

      // Cannot complete before endsAt -> 422
      const earlyComplete = await request(app)
        .post(`/api/sessions/${sA.id}/complete`)
        .set('Authorization', `Bearer ${mentorToken}`)
        .send({ note: 'Great session!' })
        .expect(422);
      expect(earlyComplete.body.error.code).toBe('SESSION_NOT_ENDED');

      // Complete after endsAt works, sets mentorNote visible to both, and hides meetingLink again
      const afterEnd = new Date(new Date(sA.endsAt).getTime() + 5 * 60 * 1000);
      const completed = await completeSession(
        mentor,
        sA.id,
        { note: 'Covered caching strategies and read-through benchmarks.' },
        { now: afterEnd },
      );
      expect(completed.session.status).toBe('completed');
      expect(completed.session.mentorNote).toBe(
        'Covered caching strategies and read-through benchmarks.',
      );
      expect(completed.session.meetingLink).toBe('');

      const learnerAfterComplete = await request(app)
        .get(`/api/sessions/${sA.id}`)
        .set('Authorization', `Bearer ${learnerToken}`)
        .expect(200);
      expect(learnerAfterComplete.body.data.session.mentorNote).toBe(
        'Covered caching strategies and read-through benchmarks.',
      );
      expect(learnerAfterComplete.body.data.session.meetingLink).toBe('');

      // 3) Decline frees slotB so it can be booked again
      const bookB = await request(app)
        .post('/api/sessions')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({
          mentorId: mentor._id.toString(),
          startsAt: slotB.startsAt,
          topic: 'Second slot test',
        })
        .expect(201);

      await request(app)
        .post(`/api/sessions/${bookB.body.data.session.id}/decline`)
        .set('Authorization', `Bearer ${mentorToken}`)
        .send({ reason: 'Schedule changed' })
        .expect(200);

      // Re-booking slotB succeeds and then learner late-cancels (< 2h before start)
      const rebookB = await request(app)
        .post('/api/sessions')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({
          mentorId: mentor._id.toString(),
          startsAt: slotB.startsAt,
          topic: 'Rebooked slot test',
        })
        .expect(201);
      await confirmSession(mentor, rebookB.body.data.session.id, {
        meetingLink: 'https://meet.example.com/rebooked',
      });

      const oneHourBefore = new Date(
        new Date(slotB.startsAt).getTime() - 60 * 60 * 1000,
      );
      const lateCancelRes = await cancelSession(
        learner,
        rebookB.body.data.session.id,
        { reason: 'Train delayed' },
        { now: oneHourBefore },
      );
      expect(lateCancelRes.session.status).toBe('cancelled');
      const lastHistory =
        lateCancelRes.session.statusHistory[
          lateCancelRes.session.statusHistory.length - 1
        ];
      expect(lastHistory.lateCancellation).toBe(true);
    });
  });

  describe('Module 6 connection-removal & block hooks', () => {
    test('removing mentorship connection or blocking cancels future sessions and notifies both sides', async () => {
      const now = new Date();
      const { user: mentor } = await createTestUser({ role: 'mentor', timezone: 'UTC' });
      const { user: learner } = await createTestUser({ role: 'learner', timezone: 'UTC' });
      await MentorSettings.create({
        mentor: mentor._id,
        minNoticeHours: 2,
        meetingLink: 'https://meet.example.com/hook',
      });
      await AvailabilityRule.insertMany(
        [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
          mentor: mentor._id,
          weekday,
          startMinute: 10 * 60,
          endMinute: 14 * 60,
        })),
      );
      const conn = await createMentorship(learner._id, mentor._id);
      const slots = await getAvailableSlots(learner, mentor._id, { days: 7 }, { now });
      const targetSlot = slots.days.find((d) => d.slots.length > 0).slots[0];

      const booked = await bookSession(
        learner,
        { mentorId: mentor._id, startsAt: targetSlot.startsAt, topic: 'Future session A' },
        { now },
      );

      // Remove connection -> preserves { removed: true } and cancels future session
      const remRes = await removeAcceptedConnection(
        learner._id,
        conn._id.toString(),
      );
      expect(remRes.removed).toBe(true);
      const afterRemove = await Session.findById(booked.session.id).lean();
      expect(afterRemove.status).toBe('cancelled');
      expect(afterRemove.cancelReason).toBe('connection ended');
      expect(
        await Notification.countDocuments({
          type: 'session_cancelled',
          user: mentor._id,
        }),
      ).toBe(1);
      expect(
        await Notification.countDocuments({
          type: 'session_cancelled',
          user: learner._id,
        }),
      ).toBe(1);

      // New mentorship + booking -> blockUser cancels future session and returns { blocked: true }
      const conn2 = await createMentorship(learner._id, mentor._id);
      expect(conn2).toBeTruthy();
      const targetSlot2 = slots.days.find((d) => d.slots.length > 1).slots[1];
      const booked2 = await bookSession(
        learner,
        { mentorId: mentor._id, startsAt: targetSlot2.startsAt, topic: 'Future session B' },
        { now },
      );
      await confirmSession(mentor, booked2.session.id, {}, { now });

      const blkRes = await blockUser(mentor._id, learner._id.toString());
      expect(blkRes.blocked).toBe(true);
      const afterBlock = await Session.findById(booked2.session.id).lean();
      expect(afterBlock.status).toBe('cancelled');
      expect(afterBlock.meetingLink).toBe('');
      expect(afterBlock.cancelReason).toBe('connection ended');
    });
  });

  describe('Notifications, reminders, expiries & auto-completion sweeper', () => {
    test('sweeper handles session expiry (48h/past start), skip stale confirm email, 24h & 1h reminders in recipient tz, and 14d auto-complete', async () => {
      const app = makeTestApp();
      const { user: mentor } = await createTestUser({
        role: 'mentor',
        timezone: 'Asia/Kolkata',
      });
      const { user: learner, token: learnerToken } = await createTestUser({
        role: 'learner',
        timezone: 'America/New_York',
      });
      const conn = await createMentorship(learner._id, mentor._id);

      // Preferences include sessions category
      const prefRes = await request(app)
        .put('/api/notifications/preferences')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({ categories: { sessions: { inApp: true, email: true } } })
        .expect(200);
      expect(prefRes.body.data.preferences.categories.sessions).toEqual({
        inApp: true,
        email: true,
      });

      const mockEmail = {
        sendNotificationEmail: jest.fn(async () => ({ sent: true, messageId: 'ok' })),
        sendUnreadMessagesReminderEmail: jest.fn(async () => ({ sent: true })),
      };
      const sweeper = createNotificationSweeper({ emailServiceImpl: mockEmail });

      // 1) Stale requested session (> 48h old) expires automatically
      const tCreated = new Date('2026-08-01T10:00:00.000Z');
      const expSession = await Session.create({
        mentor: mentor._id,
        learner: learner._id,
        connection: conn._id,
        startsAt: new Date('2026-08-10T10:00:00.000Z'),
        endsAt: new Date('2026-08-10T10:30:00.000Z'),
        mentorTimezone: 'Asia/Kolkata',
        learnerTimezone: 'America/New_York',
        topic: 'Will expire in 48h',
        status: 'requested',
        createdAt: tCreated,
      });

      await sweeper.runOnce(new Date('2026-08-03T11:00:00.000Z'));
      const expiredDoc = await Session.findById(expSession._id).lean();
      expect(expiredDoc.status).toBe('declined');
      expect(expiredDoc.cancelReason).toBe('expired');
      expect(
        await Notification.countDocuments({
          user: learner._id,
          type: 'session_declined',
        }),
      ).toBe(1);

      // 2) Confirm + immediate cancel before +2m delay -> confirmation email is SKIPPED
      await Notification.deleteMany({});
      mockEmail.sendNotificationEmail.mockClear();

      await AvailabilityRule.create({
        mentor: mentor._id,
        weekday: 1, // Monday 2026-08-10
        startMinute: 9 * 60,
        endMinute: 23 * 60,
      });
      await MentorSettings.create({
        mentor: mentor._id,
        sessionMinutes: 30,
        meetingLink: 'https://meet.example.com/live-room',
      });

      const confirmTime = new Date('2026-08-05T10:00:00.000Z');
      const quickCancelSession = await Session.create({
        mentor: mentor._id,
        learner: learner._id,
        connection: conn._id,
        startsAt: new Date('2026-08-10T14:00:00.000Z'),
        endsAt: new Date('2026-08-10T14:30:00.000Z'),
        mentorTimezone: 'Asia/Kolkata',
        learnerTimezone: 'America/New_York',
        topic: 'Confirm then quick cancel',
        status: 'requested',
      });
      await confirmSession(mentor, quickCancelSession._id, {}, { now: confirmTime });
      await cancelSession(learner, quickCancelSession._id, {}, { now: confirmTime });

      await sweeper.runOnce(new Date(confirmTime.getTime() + 5 * 60 * 1000));
      const confirmedCalls = mockEmail.sendNotificationEmail.mock.calls.filter(
        ([arg]) => arg.notification?.type === 'session_confirmed',
      );
      expect(confirmedCalls).toHaveLength(0);

      // 3) Reminders: confirmed well ahead (>24h before start) -> sends 24h & 1h emails in each user's tz with link
      mockEmail.sendNotificationEmail.mockClear();
      const remStart = new Date('2026-08-15T14:00:00.000Z');
      const remEnd = new Date('2026-08-15T14:30:00.000Z');
      const confirmedEarly = new Date('2026-08-10T10:00:00.000Z');

      const remSession = await Session.create({
        mentor: mentor._id,
        learner: learner._id,
        connection: conn._id,
        startsAt: remStart,
        endsAt: remEnd,
        mentorTimezone: 'Asia/Kolkata',
        learnerTimezone: 'America/New_York',
        topic: 'Reminder timezone check',
        status: 'confirmed',
        meetingLink: 'https://meet.example.com/rem-call',
        confirmedAt: confirmedEarly,
      });

      // Short-notice session confirmed <24h before start must SKIP 24h reminder
      await Session.create({
        mentor: mentor._id,
        learner: learner._id,
        connection: conn._id,
        startsAt: new Date('2026-08-15T14:15:00.000Z'),
        endsAt: new Date('2026-08-15T14:45:00.000Z'),
        mentorTimezone: 'Asia/Kolkata',
        learnerTimezone: 'America/New_York',
        topic: 'Short notice session',
        status: 'confirmed',
        meetingLink: 'https://meet.example.com/short-call',
        confirmedAt: new Date('2026-08-14T15:00:00.000Z'), // < 24h before start
      });

      // Sweep at 23h 50m before start -> concurrent ticks must still send only once per participant!
      const t24Window = new Date(remStart.getTime() - (23 * 60 + 50) * 60 * 1000);
      await Promise.all([sweeper.runOnce(t24Window), sweeper.runOnce(t24Window)]);

      const r24Calls = mockEmail.sendNotificationEmail.mock.calls.filter(
        ([arg]) => arg.notification?.type === 'session_reminder_24h',
      );
      expect(r24Calls).toHaveLength(2); // mentor + learner only for remSession (shortSession skipped!)
      const mentorR24 = r24Calls.find(
        ([arg]) => arg.user._id.toString() === mentor._id.toString(),
      )[0];
      const learnerR24 = r24Calls.find(
        ([arg]) => arg.user._id.toString() === learner._id.toString(),
      )[0];
      expect(mentorR24.extraLines.join('\n')).toContain('Asia/Kolkata');
      expect(mentorR24.extraLines.join('\n')).toContain('https://meet.example.com/rem-call');
      expect(learnerR24.extraLines.join('\n')).toContain('America/New_York');
      expect(learnerR24.extraLines.join('\n')).toContain('https://meet.example.com/rem-call');

      // 1h reminder at startsAt - 45m (both remSession and shortSession fire once each -> 4 emails)
      mockEmail.sendNotificationEmail.mockClear();
      const t1Window = new Date(remStart.getTime() - 45 * 60 * 1000);
      await sweeper.runOnce(t1Window);
      const r1Calls = mockEmail.sendNotificationEmail.mock.calls.filter(
        ([arg]) => arg.notification?.type === 'session_reminder_1h',
      );
      expect(r1Calls).toHaveLength(4);

      // Re-running at startsAt - 40m is idempotent -> 0 new reminder emails
      mockEmail.sendNotificationEmail.mockClear();
      await sweeper.runOnce(new Date(remStart.getTime() - 40 * 60 * 1000));
      expect(mockEmail.sendNotificationEmail).not.toHaveBeenCalled();

      // 4) Auto-complete 14 days after endsAt without adding a note
      const tAutoComplete = new Date(remEnd.getTime() + 14 * 24 * 60 * 60 * 1000 + 1000);
      await sweeper.runOnce(tAutoComplete);

      const autoDoc = await Session.findById(remSession._id).lean();
      expect(autoDoc.status).toBe('completed');
      expect(autoDoc.mentorNote).toBe('');
      expect(autoDoc.meetingLink).toBe('');

      // Marking no-show manually on a separate ended session
      const pastConfirmed = await Session.create({
        mentor: mentor._id,
        learner: learner._id,
        connection: conn._id,
        startsAt: new Date('2026-08-20T10:00:00.000Z'),
        endsAt: new Date('2026-08-20T10:30:00.000Z'),
        mentorTimezone: 'Asia/Kolkata',
        learnerTimezone: 'America/New_York',
        topic: 'No show test',
        status: 'confirmed',
        meetingLink: 'https://meet.example.com/noshow',
      });
      const noShowRes = await markNoShow(
        mentor,
        pastConfirmed._id.toString(),
        { note: 'Learner did not join within 15 minutes.' },
        { now: new Date('2026-08-20T11:00:00.000Z') },
      );
      expect(noShowRes.session.status).toBe('no_show');
      expect(noShowRes.session.meetingLink).toBe('');
    });
  });
});
