import http from 'http';
import { jest } from '@jest/globals';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { io as createClientSocket } from 'socket.io-client';
import request from 'supertest';
import { createApp } from '../src/app.js';
import Block from '../src/models/Block.js';
import Connection from '../src/models/Connection.js';
import Conversation from '../src/models/Conversation.js';
import Message from '../src/models/Message.js';
import Notification from '../src/models/Notification.js';
import Roadmap from '../src/models/Roadmap.js';
import Room from '../src/models/Room.js';
import User from '../src/models/User.js';
import emailService from '../src/services/email/emailService.js';
import { notify } from '../src/services/notifications/notify.js';
import {
  buildNotificationContent,
  registerNotificationType,
} from '../src/services/notifications/registry.js';
import { createNotificationSweeper } from '../src/services/notifications/sweeper.js';
import {
  acceptConnectionRequest,
  declineConnectionRequest,
  sendConnectionRequest,
} from '../src/services/connectionService.js';
import { removeRoomMember } from '../src/services/chat/roomService.js';
import { createRoadmapService } from '../src/services/roadmapService.js';
import { closeSocketServer, initSocketServer } from '../src/socket/index.js';
import { signAccessToken } from '../src/utils/tokens.js';
import {
  createUnsubscribeToken,
  verifyUnsubscribeToken,
} from '../src/utils/unsubscribeToken.js';

let seq = 0;

async function createUser({
  name,
  email,
  role = 'learner',
  emailVerified = true,
  isActive = true,
  profile = {},
} = {}) {
  seq += 1;
  const passwordHash = await bcrypt.hash('Password123', 4);
  const user = await User.create({
    name: name || `Notify User ${seq}`,
    email: email || `notifyuser${seq}@example.com`,
    passwordHash,
    role,
    emailVerified,
    isActive,
    profile: {
      headline: 'Private User Headline',
      bio: 'Secret bio should never appear in notifications',
      location: 'Secret Location',
      avatar: {
        url: 'https://res.cloudinary.com/demo/image/upload/v1/avatar.png',
        publicId: 'skillsync/avatars/secret-public-id',
      },
      ...profile,
    },
  });
  const token = signAccessToken(user);
  return { user, token };
}

function connectSocket(baseUrl, token, socketsToClose) {
  return new Promise((resolve, reject) => {
    const sock = createClientSocket(baseUrl, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
    });
    socketsToClose.push(sock);

    const onConnect = () => {
      sock.off('connect_error', onError);
      resolve(sock);
    };
    const onError = (err) => {
      sock.off('connect', onConnect);
      reject(err);
    };

    sock.once('connect', onConnect);
    sock.once('connect_error', onError);
  });
}

function waitForEvent(socket, event, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for "${event}"`));
    }, timeoutMs);
    function handler(payload) {
      clearTimeout(timer);
      resolve(payload);
    }
    socket.once(event, handler);
  });
}

const SENSITIVE_KEYS = [
  'email',
  'passwordHash',
  'tokenVersion',
  'publicId',
  'bio',
  'inApp',
  'emailStatus',
  'emailAfter',
  'emailAttempts',
  'emailSentAt',
  'collapseKey',
];

function assertNoPrivateKeys(obj) {
  const json = JSON.stringify(obj);
  for (const key of SENSITIVE_KEYS) {
    expect(json).not.toContain(`"${key}"`);
  }
}

describe('Module 8 — Notifications, Email Sweeper & Unsubscribe', () => {
  let mongo;
  let app;
  let httpServer;
  let io;
  let baseUrl;
  let socketsToClose = [];

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    app = createApp({ unsubscribeRateLimitMax: 100 });
    httpServer = http.createServer(app);
    io = initSocketServer(httpServer);
    await new Promise((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  beforeEach(async () => {
    await mongoose.connection.db.dropDatabase();
    socketsToClose = [];
  });

  afterEach(async () => {
    for (const s of socketsToClose) {
      if (s.connected) s.disconnect();
    }
    socketsToClose = [];
  });

  afterAll(async () => {
    await closeSocketServer(io);
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(() => resolve()));
    }
    await mongoose.disconnect();
    if (mongo) await mongo.stop();
  });

  test('notify() never throws on unknown type, bad input, or external link', async () => {
    const { user } = await createUser();

    await expect(
      notify({ type: 'does_not_exist', userId: user._id }),
    ).resolves.toBeNull();

    await expect(
      notify({ type: 'skill_verified', userId: 'not-an-object-id' }),
    ).resolves.toBeNull();

    registerNotificationType('test_bad_link', {
      category: 'system',
      emailable: false,
      buildTitle: () => 'Test',
      buildBody: () => 'Test body',
      buildLink: () => 'https://evil.example.com/phish',
    });

    await expect(
      notify({ type: 'test_bad_link', userId: user._id }),
    ).resolves.toBeNull();
  });

  test('rejects external URLs, protocol-relative URLs, and javascript: links in registry sanitizer', () => {
    expect(() =>
      buildNotificationContent(
        {
          type: 'bad',
          category: 'system',
          emailable: false,
          buildTitle: () => 'Title',
          buildBody: () => 'Body',
          buildLink: () => 'https://evil.com',
        },
        {},
      ),
    ).toThrow();

    expect(() =>
      buildNotificationContent(
        {
          type: 'bad2',
          category: 'system',
          emailable: false,
          buildTitle: () => 'Title',
          buildBody: () => 'Body',
          buildLink: () => '//evil.com',
        },
        {},
      ),
    ).toThrow();

    expect(() =>
      buildNotificationContent(
        {
          type: 'bad3',
          category: 'system',
          emailable: false,
          buildTitle: () => 'Title',
          buildBody: () => 'Body',
          buildLink: () => 'javascript:alert(1)',
        },
        {},
      ),
    ).toThrow();
  });

  test('suppresses self, inactive, unverified, and blocked actor notifications', async () => {
    const { user: alice } = await createUser({ name: 'Alice' });
    const { user: bob } = await createUser({ name: 'Bob' });
    const { user: inactive } = await createUser({ isActive: false });
    const { user: unverified } = await createUser({ emailVerified: false });

    // Self notification
    expect(
      await notify({
        type: 'connection_request',
        userId: alice._id,
        actor: alice._id,
      }),
    ).toBeNull();

    // Inactive & unverified
    expect(
      await notify({
        type: 'skill_verified',
        userId: inactive._id,
        data: { skillName: 'React', level: 'beginner' },
      }),
    ).toBeNull();
    expect(
      await notify({
        type: 'skill_verified',
        userId: unverified._id,
        data: { skillName: 'React', level: 'beginner' },
      }),
    ).toBeNull();

    // Blocked actor (either direction)
    await Block.create({ blocker: alice._id, blocked: bob._id });
    expect(
      await notify({
        type: 'connection_request',
        userId: alice._id,
        actor: bob._id,
      }),
    ).toBeNull();
    expect(
      await notify({
        type: 'connection_request',
        userId: bob._id,
        actor: alice._id,
      }),
    ).toBeNull();

    expect(await Notification.countDocuments({})).toBe(0);
  });

  test('respects the 2x2 preference matrix (inApp on/off x email on/off + master switch)', async () => {
    const { user: alice, token: aliceToken } = await createUser({ name: 'Alice' });
    const { user: bob } = await createUser({ name: 'Bob' });

    // inApp: false, email: true -> creates pending email record hidden from REST feed
    await request(app)
      .put('/api/notifications/preferences')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        emailEnabled: true,
        categories: { connections: { inApp: false, email: true } },
      })
      .expect(200);

    const hiddenResult = await notify({
      type: 'connection_request',
      userId: alice._id,
      actor: bob._id,
    });
    expect(hiddenResult).toBeNull();

    const feedRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(feedRes.body.data.items).toHaveLength(0);
    expect(feedRes.body.meta.unreadCount).toBe(0);

    const pendingInDb = await Notification.find({ user: alice._id }).lean();
    expect(pendingInDb).toHaveLength(1);
    expect(pendingInDb[0].inApp).toBe(false);
    expect(pendingInDb[0].emailStatus).toBe('pending');

    // inApp: false, email: false -> nothing created
    await request(app)
      .put('/api/notifications/preferences')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        categories: { connections: { inApp: false, email: false } },
      })
      .expect(200);

    await notify({
      type: 'connection_accepted',
      userId: alice._id,
      actor: bob._id,
    });
    expect(await Notification.countDocuments({ user: alice._id })).toBe(1);

    // Master emailEnabled: false + inApp: true -> created with emailStatus: 'none'
    await request(app)
      .put('/api/notifications/preferences')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        emailEnabled: false,
        categories: { connections: { inApp: true, email: true } },
      })
      .expect(200);

    const visibleNoEmail = await notify({
      type: 'connection_accepted',
      userId: alice._id,
      actor: bob._id,
    });
    expect(visibleNoEmail).not.toBeNull();
    const doc = await Notification.findById(visibleNoEmail.id).lean();
    expect(doc.emailStatus).toBe('none');
  });

  test('collapses unread connection_request notifications and respects hourly per-type cap (20/hr)', async () => {
    const { user: alice, token: aliceToken } = await createUser({ name: 'Alice' });
    const { user: bob } = await createUser({ name: 'Bob' });
    const { user: carol } = await createUser({ name: 'Carol' });
    const t0 = new Date('2026-06-01T12:00:00Z');

    const first = await notify(
      {
        type: 'connection_request',
        userId: alice._id,
        actor: bob._id,
        data: { connectionType: 'peer' },
      },
      { now: t0 },
    );
    expect(first.count).toBe(1);
    expect(first.body).toContain('Bob');

    const second = await notify(
      {
        type: 'connection_request',
        userId: alice._id,
        actor: carol._id,
        data: { connectionType: 'peer' },
      },
      { now: new Date(t0.getTime() + 5000) },
    );
    expect(second.id).toBe(first.id);
    expect(second.count).toBe(2);
    expect(second.body).toContain('Carol and 1 other member');
    expect(await Notification.countDocuments({ user: alice._id })).toBe(1);

    // Mark read -> next request creates a new document
    await request(app)
      .patch(`/api/notifications/${first.id}/read`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);

    const third = await notify(
      {
        type: 'connection_request',
        userId: alice._id,
        actor: bob._id,
      },
      { now: new Date(t0.getTime() + 10000) },
    );
    expect(third.id).not.toBe(first.id);
    expect(await Notification.countDocuments({ user: alice._id })).toBe(2);

    // Hourly cap of 20 per type
    for (let i = 0; i < 25; i += 1) {
      await notify(
        {
          type: 'skill_verified',
          userId: alice._id,
          data: { skillName: `Skill ${i}`, level: 'beginner' },
        },
        { now: new Date(t0.getTime() + i * 1000) },
      );
    }
    expect(
      await Notification.countDocuments({
        user: alice._id,
        type: 'skill_verified',
      }),
    ).toBe(20);
  });

  test('sweeper atomic claim, +2m delay, skip-when-read, 3 retries + backoff, and 10/day cap', async () => {
    const { user: alice, token: aliceToken } = await createUser({ name: 'Alice' });
    const { user: bob } = await createUser({ name: 'Bob' });

    const mockEmail = {
      sendNotificationEmail: jest.fn(async () => ({ sent: true, messageId: 'm1' })),
      sendUnreadMessagesReminderEmail: jest.fn(async () => ({ sent: true, messageId: 'r1' })),
    };
    const sweeper = createNotificationSweeper({ emailServiceImpl: mockEmail });

    const t0 = new Date('2026-06-01T10:00:00Z');
    const created = await notify(
      { type: 'connection_request', userId: alice._id, actor: bob._id },
      { now: t0 },
    );

    // Before +2m -> does not send
    await sweeper.runOnce(new Date(t0.getTime() + 60 * 1000));
    expect(mockEmail.sendNotificationEmail).not.toHaveBeenCalled();

    // Concurrent sweeper calls at +2m -> sends exactly once!
    const t2m = new Date(t0.getTime() + 2 * 60 * 1000 + 1000);
    await Promise.all([sweeper.runOnce(t2m), sweeper.runOnce(t2m)]);
    expect(mockEmail.sendNotificationEmail).toHaveBeenCalledTimes(1);
    const updatedSent = await Notification.findById(created.id).lean();
    expect(updatedSent.emailStatus).toBe('sent');

    // Read before +2m -> skipped!
    const toSkip = await notify(
      { type: 'connection_accepted', userId: alice._id, actor: bob._id },
      { now: t2m },
    );
    await request(app)
      .patch(`/api/notifications/${toSkip.id}/read`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    await sweeper.runOnce(new Date(t2m.getTime() + 3 * 60 * 1000));
    expect(mockEmail.sendNotificationEmail).toHaveBeenCalledTimes(1);
    expect((await Notification.findById(toSkip.id).lean()).emailStatus).toBe('skipped');

    // Failing provider retries 3 times with backoff then marks failed
    mockEmail.sendNotificationEmail.mockResolvedValue({ sent: false });
    const failNotif = await notify(
      { type: 'connection_accepted', userId: alice._id, actor: bob._id },
      { now: t2m },
    );
    // Attempt 1 (+2m) -> sets backoff +60s
    await sweeper.runOnce(new Date(t2m.getTime() + 2 * 60 * 1000));
    let failDoc = await Notification.findById(failNotif.id).lean();
    expect(failDoc.emailAttempts).toBe(1);
    expect(failDoc.emailStatus).toBe('pending');
    // Too early (+30s) -> ignored
    await sweeper.runOnce(new Date(t2m.getTime() + 2 * 60 * 1000 + 30 * 1000));
    expect(mockEmail.sendNotificationEmail).toHaveBeenCalledTimes(2);
    // Attempt 2 (+60s) -> sets backoff +5m
    const tRetry2 = new Date(t2m.getTime() + 3 * 60 * 1000);
    await sweeper.runOnce(tRetry2);
    failDoc = await Notification.findById(failNotif.id).lean();
    expect(failDoc.emailAttempts).toBe(2);
    expect(failDoc.emailStatus).toBe('pending');
    // Attempt 3 (+5m) -> marks 'failed'
    const tRetry3 = new Date(tRetry2.getTime() + 5 * 60 * 1000);
    await sweeper.runOnce(tRetry3);
    failDoc = await Notification.findById(failNotif.id).lean();
    expect(failDoc.emailAttempts).toBe(3);
    expect(failDoc.emailStatus).toBe('failed');

    // Daily 10-email cap across notifications
    mockEmail.sendNotificationEmail.mockResolvedValue({ sent: true, messageId: 'ok' });
    const baseCapTime = new Date(tRetry3.getTime() + 10 * 60 * 1000);
    // Alice already has 1 sent today; create 11 more
    for (let i = 0; i < 11; i += 1) {
      await notify(
        { type: 'connection_accepted', userId: alice._id, actor: bob._id },
        { now: baseCapTime },
      );
    }
    await sweeper.runOnce(new Date(baseCapTime.getTime() + 3 * 60 * 1000));
    const totalSentToday = await Notification.countDocuments({
      user: alice._id,
      emailStatus: 'sent',
    });
    expect(totalSentToday).toBe(10);
  });

  test('unread DM reminder sweeper checks 10m threshold, skips online/blocked/cooldown, and omits message text', async () => {
    const { user: alice, token: aliceToken } = await createUser({ name: 'Alice Smith' });
    const { user: bob } = await createUser({ name: 'Bob Jones' });

    await Connection.create({
      requester: alice._id,
      recipient: bob._id,
      type: 'peer',
      status: 'accepted',
      respondedAt: new Date(),
    });

    const t0 = new Date('2026-06-01T14:00:00Z');
    const conv = await Conversation.create({
      participants: [alice._id, bob._id],
      lastMessage: { text: 'Top secret DM preview text', sender: bob._id, createdAt: t0 },
      lastMessageAt: t0,
      reads: [
        { user: alice._id, lastReadAt: new Date(t0.getTime() - 1000) },
        { user: bob._id, lastReadAt: t0 },
      ],
    });
    await Message.create({
      conversation: conv._id,
      sender: bob._id,
      text: 'Top secret DM preview text',
      createdAt: t0,
    });

    const mockEmail = {
      sendNotificationEmail: jest.fn(async () => ({ sent: true })),
      sendUnreadMessagesReminderEmail: jest.fn(async () => ({ sent: true })),
    };
    const sweeper = createNotificationSweeper({ emailServiceImpl: mockEmail });

    // Before 10m -> skip
    await sweeper.runOnce(new Date(t0.getTime() + 5 * 60 * 1000));
    expect(mockEmail.sendUnreadMessagesReminderEmail).not.toHaveBeenCalled();

    // Alice is online via socket -> skip
    const aliceSock = await connectSocket(baseUrl, aliceToken, socketsToClose);
    const t11m = new Date(t0.getTime() + 11 * 60 * 1000);
    await sweeper.runOnce(t11m);
    expect(mockEmail.sendUnreadMessagesReminderEmail).not.toHaveBeenCalled();

    // Disconnect Alice and wait brief tick for unregister
    aliceSock.disconnect();
    await new Promise((r) => setTimeout(r, 50));

    // Now sends reminder without message text
    await sweeper.runOnce(t11m);
    expect(mockEmail.sendUnreadMessagesReminderEmail).toHaveBeenCalledTimes(1);
    const callArg = mockEmail.sendUnreadMessagesReminderEmail.mock.calls[0][0];
    expect(callArg.senderFirstName).toBe('Bob');
    expect(callArg.unreadCount).toBe(1);
    expect(JSON.stringify(callArg)).not.toContain('Top secret DM preview text');

    // Within 6h cooldown -> skipped
    await sweeper.runOnce(new Date(t11m.getTime() + 2 * 60 * 60 * 1000));
    expect(mockEmail.sendUnreadMessagesReminderEmail).toHaveBeenCalledTimes(1);

    // After 6h cooldown -> if blocked, still skipped!
    await Block.create({ blocker: alice._id, blocked: bob._id });
    await sweeper.runOnce(new Date(t11m.getTime() + 7 * 60 * 60 * 1000));
    expect(mockEmail.sendUnreadMessagesReminderEmail).toHaveBeenCalledTimes(1);
  });

  test('realtime notification:new and notification:count go only to owner socket and sync across actions', async () => {
    const { user: alice, token: aliceToken } = await createUser({ name: 'Alice' });
    const { user: bob, token: bobToken } = await createUser({ name: 'Bob' });

    const aliceSock = await connectSocket(baseUrl, aliceToken, socketsToClose);
    const bobSock = await connectSocket(baseUrl, bobToken, socketsToClose);

    let bobGotEvent = false;
    bobSock.on('notification:new', () => {
      bobGotEvent = true;
    });

    const newPromise = waitForEvent(aliceSock, 'notification:new');
    const countPromise = waitForEvent(aliceSock, 'notification:count');

    const created = await notify({
      type: 'connection_accepted',
      userId: alice._id,
      actor: bob._id,
      data: { connectionType: 'peer' },
    });

    const [notifPayload, countPayload] = await Promise.all([
      newPromise,
      countPromise,
    ]);
    expect(notifPayload.id).toBe(created.id);
    expect(countPayload.unread).toBe(1);
    expect(bobGotEvent).toBe(false);
    assertNoPrivateKeys(notifPayload);

    // Cross-tab sync when marked read
    const readCountPromise = waitForEvent(aliceSock, 'notification:count');
    await request(app)
      .patch(`/api/notifications/${created.id}/read`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect((await readCountPromise).unread).toBe(0);
  });

  test('ownership checks return 404 for another user notification and pagination works cleanly', async () => {
    const { user: alice, token: aliceToken } = await createUser({ name: 'Alice' });
    const { token: bobToken } = await createUser({ name: 'Bob' });

    const n1 = await notify({
      type: 'skill_verified',
      userId: alice._id,
      data: { skillName: 'Node.js', level: 'intermediate' },
    });
    const n2 = await notify({
      type: 'skill_verified',
      userId: alice._id,
      data: { skillName: 'TypeScript', level: 'beginner' },
    });

    // Bob cannot read or delete Alice's notification
    await request(app)
      .patch(`/api/notifications/${n1.id}/read`)
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(404);
    await request(app)
      .delete(`/api/notifications/${n1.id}`)
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(404);

    // Cursor pagination & unread filter & no private keys
    const page1 = await request(app)
      .get('/api/notifications?limit=1')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(page1.body.data.items).toHaveLength(1);
    expect(page1.body.data.items[0].id).toBe(n2.id);
    expect(page1.body.data.hasMore).toBe(true);
    expect(page1.body.meta.unreadCount).toBe(2);
    assertNoPrivateKeys(page1.body);

    const page2 = await request(app)
      .get(`/api/notifications?limit=1&cursor=${page1.body.data.nextCursor}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(page2.body.data.items).toHaveLength(1);
    expect(page2.body.data.items[0].id).toBe(n1.id);

    // Mark all read & clear read
    await request(app)
      .post('/api/notifications/read-all')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    const delRes = await request(app)
      .delete('/api/notifications?read=true')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(delRes.body.data.deletedCount).toBe(2);
  });

  test('unsubscribe token validation, generic error on tampering, and security emails remain unaffected', async () => {
    const { user: alice, token: aliceToken } = await createUser({ name: 'Alice' });
    const unsubToken = createUnsubscribeToken(alice._id);
    expect(verifyUnsubscribeToken(unsubToken).valid).toBe(true);

    // Tampered token returns generic 400 error
    const tampered = `${unsubToken.slice(0, -4)}XXXX`;
    const badRes = await request(app)
      .post('/api/notifications/unsubscribe')
      .send({ token: tampered })
      .expect(400);
    expect(badRes.body.error.code).toBe('INVALID_UNSUBSCRIBE_TOKEN');

    // Valid token disables emailEnabled without auth
    await request(app)
      .post('/api/notifications/unsubscribe')
      .send({ token: unsubToken })
      .expect(200);

    const prefRes = await request(app)
      .get('/api/notifications/preferences')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(prefRes.body.data.preferences.emailEnabled).toBe(false);

    // Security emails STILL send when emailEnabled is false
    const secResult = await emailService.sendPasswordResetEmail({
      user: alice,
      rawToken: 'raw-reset-token-12345',
    });
    expect(secResult.sent).toBe(true);
  });

  test('Module 5-7 integration hooks emit expected notifications without changing return values', async () => {
    const { user: alice } = await createUser({ name: 'Alice' });
    const { user: bob } = await createUser({ name: 'Bob' });

    // Connection request & decline (declined must NOT notify) & accept
    const createdReq = await sendConnectionRequest(alice, {
      userId: bob._id.toString(),
      type: 'peer',
      message: 'Let us study together',
    });
    expect(createdReq.connection.status).toBe('pending');
    expect(
      await Notification.countDocuments({ user: bob._id, type: 'connection_request' }),
    ).toBe(1);

    await declineConnectionRequest(bob._id, createdReq.connection.id);
    // Declined connection does NOT add another notification
    expect(await Notification.countDocuments({ user: alice._id })).toBe(0);

    // Re-create & accept with another user
    const { user: carol } = await createUser({ name: 'Carol' });
    const req2 = await sendConnectionRequest(carol, {
      userId: bob._id.toString(),
      type: 'peer',
    });
    const accepted = await acceptConnectionRequest(bob._id, req2.connection.id);
    expect(accepted.connection.status).toBe('accepted');
    expect(
      await Notification.countDocuments({ user: carol._id, type: 'connection_accepted' }),
    ).toBe(1);

    // Roadmap completion notifies once
    const roadmapSvc = createRoadmapService();
    const makeStep = (n, completed = true) => ({
      title: `Step ${n}`,
      description: `Description for step ${n}`,
      type: 'learn',
      estimatedHours: 2,
      skillKeys: ['nodejs'],
      searchQuery: 'nodejs basics',
      plannedWeek: 1,
      completed,
      completedAt: completed ? new Date() : null,
    });
    const rm = await Roadmap.create({
      user: alice._id,
      title: 'Backend Basics',
      goal: 'Learn Node',
      summary: 'Learn backend skills',
      startingLevel: 'beginner',
      weeklyHours: 5,
      durationWeeks: 4,
      status: 'active',
      model: 'gemini-2.5-flash',
      startedAt: new Date(),
      targetDate: new Date(Date.now() + 28 * 86400000),
      phases: [
        {
          title: 'Phase 1',
          description: 'Core 1',
          steps: [makeStep(1, false), makeStep(2, true), makeStep(3, true)],
        },
        {
          title: 'Phase 2',
          description: 'Core 2',
          steps: [makeStep(4, true), makeStep(5, true), makeStep(6, true)],
        },
        {
          title: 'Phase 3',
          description: 'Core 3',
          steps: [makeStep(7, true), makeStep(8, true)],
        },
      ],
      progress: {
        completedSteps: 7,
        totalSteps: 8,
        totalHours: 16,
        completedHours: 14,
        percent: 88,
      },
    });

    const stepId = rm.phases[0].steps[0]._id.toString();
    const toggled = await roadmapSvc.toggleStep(
      alice._id,
      rm._id.toString(),
      stepId,
      true,
    );
    expect(toggled.status).toBe('completed');
    expect(
      await Notification.countDocuments({ user: alice._id, type: 'roadmap_completed' }),
    ).toBe(1);

    // Study room member removed notifies removed user
    const room = await Room.create({
      name: 'Systems Club',
      topic: 'Distributed systems',
      visibility: 'public',
      owner: alice._id,
      members: [
        { user: alice._id, role: 'owner', joinedAt: new Date() },
        { user: bob._id, role: 'member', joinedAt: new Date() },
      ],
      status: 'active',
    });
    const removedRes = await removeRoomMember(
      alice,
      room._id.toString(),
      bob._id.toString(),
    );
    expect(removedRes.removed).toBe(true);
    expect(
      await Notification.countDocuments({ user: bob._id, type: 'room_member_removed' }),
    ).toBe(1);
  });
});
