import http from 'http';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { io as createClientSocket } from 'socket.io-client';
import request from 'supertest';
import { createApp } from '../src/app.js';
import config from '../src/config/env.js';
import Block from '../src/models/Block.js';
import Connection from '../src/models/Connection.js';
import Conversation from '../src/models/Conversation.js';
import Message from '../src/models/Message.js';
import Room from '../src/models/Room.js';
import User from '../src/models/User.js';
import { closeSocketServer, initSocketServer } from '../src/socket/index.js';
import { signAccessToken } from '../src/utils/tokens.js';

let seq = 0;

async function createUser({
  name,
  email,
  role = 'learner',
  emailVerified = true,
  isActive = true,
  tokenVersion = 0,
  profile = {},
} = {}) {
  seq += 1;
  const passwordHash = await bcrypt.hash('Password123', 4);
  const user = await User.create({
    name: name || `Chat User ${seq}`,
    email: email || `chatuser${seq}@example.com`,
    passwordHash,
    role,
    emailVerified,
    isActive,
    tokenVersion,
    profile: {
      headline: 'Private Headline',
      bio: 'Secret Bio Should Never Leak',
      location: 'Secret City',
      timezone: 'America/New_York',
      links: {
        github: 'https://github.com/secret-user',
        linkedin: 'https://linkedin.com/in/secret-user',
        portfolio: 'https://secret-user.example.com',
      },
      avatar: {
        url: 'https://res.cloudinary.com/demo/image/upload/v1/avatar.png',
        publicId: 'skillsync/avatars/secret-public-id',
      },
      isDiscoverable: false,
      ...profile,
    },
  });
  const token = signAccessToken(user);
  return { user, token };
}

async function createAcceptedConnection(userA, userB, type = 'peer') {
  return Connection.create({
    requester: userA._id,
    recipient: userB._id,
    type,
    status: 'accepted',
    respondedAt: new Date(),
  });
}

function waitForEvent(socket, event, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for socket event "${event}"`));
    }, timeoutMs);
    function handler(payload) {
      clearTimeout(timer);
      resolve(payload);
    }
    socket.once(event, handler);
  });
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
      cleanup();
      resolve(sock);
    };
    const onError = (err) => {
      cleanup();
      reject(err);
    };
    const cleanup = () => {
      sock.off('connect', onConnect);
      sock.off('connect_error', onError);
    };

    sock.on('connect', onConnect);
    sock.on('connect_error', onError);
  });
}

function emitAck(socket, event, payload) {
  return new Promise((resolve) => {
    socket.emit(event, payload, (res) => resolve(res));
  });
}

const SENSITIVE_KEYS = [
  'email',
  'bio',
  'location',
  'links',
  'isDiscoverable',
  'passwordHash',
  'tokenVersion',
  'publicId',
];

function assertNoSensitiveFields(obj) {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    obj.forEach(assertNoSensitiveFields);
    return;
  }
  for (const [key, val] of Object.entries(obj)) {
    expect(SENSITIVE_KEYS).not.toContain(key);
    if (val && typeof val === 'object') {
      assertNoSensitiveFields(val);
    }
  }
}

describe('Module 7: Real-Time Direct Messaging & Study Rooms', () => {
  let mongoServer;
  let app;
  let httpServer;
  let ioServer;
  let baseUrl;
  let openClientSockets = [];

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([
      User.syncIndexes(),
      Connection.syncIndexes(),
      Block.syncIndexes(),
      Conversation.syncIndexes(),
      Room.syncIndexes(),
      Message.syncIndexes(),
    ]);

    app = createApp({
      emailService: {
        sendVerificationEmail: async () => ({ delivered: true }),
        sendPasswordResetEmail: async () => ({ delivered: true }),
        sendSecurityNotice: async () => ({ delivered: true }),
      },
    });
  });

  beforeEach(async () => {
    openClientSockets = [];
    httpServer = http.createServer(app);
    ioServer = initSocketServer(httpServer, {
      tokenRecheckMs: 50,
      maxSocketsPerUser: 5,
      msgRateLimitCount: 20,
      msgRateLimitWindowMs: 10000,
      msgRateLimitMaxViolations: 5,
    });
    await new Promise((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterEach(async () => {
    for (const sock of openClientSockets) {
      if (sock.connected) {
        sock.disconnect();
      } else {
        sock.close();
      }
    }
    openClientSockets = [];
    await closeSocketServer(ioServer);
    if (httpServer?.listening) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    await Promise.all([
      User.deleteMany({}),
      Connection.deleteMany({}),
      Block.deleteMany({}),
      Conversation.deleteMany({}),
      Room.deleteMany({}),
      Message.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  describe('1. Socket handshake auth, session revocation & connection cap', () => {
    it('accepts valid JWT and rejects expired, wrong tokenVersion, inactive, and unverified tokens', async () => {
      const { user, token } = await createUser();
      const sock = await connectSocket(baseUrl, token, openClientSockets);
      expect(sock.connected).toBe(true);

      const expiredToken = jwt.sign(
        { sub: user._id.toString(), tv: user.tokenVersion },
        config.JWT_SECRET,
        { expiresIn: -10 },
      );
      await expect(
        connectSocket(baseUrl, expiredToken, openClientSockets),
      ).rejects.toThrow(/TOKEN_EXPIRED/);

      const wrongTvToken = jwt.sign(
        { sub: user._id.toString(), tv: user.tokenVersion + 1 },
        config.JWT_SECRET,
        { expiresIn: '1h' },
      );
      await expect(
        connectSocket(baseUrl, wrongTvToken, openClientSockets),
      ).rejects.toThrow(/TOKEN_REVOKED/);

      const { token: inactiveToken } = await createUser({ isActive: false });
      await expect(
        connectSocket(baseUrl, inactiveToken, openClientSockets),
      ).rejects.toThrow(/ACCOUNT_DISABLED/);

      const { token: unverifiedToken } = await createUser({ emailVerified: false });
      await expect(
        connectSocket(baseUrl, unverifiedToken, openClientSockets),
      ).rejects.toThrow(/EMAIL_NOT_VERIFIED/);
    });

    it('disconnects socket on next event when tokenVersion is bumped via logout-all', async () => {
      const { user, token } = await createUser();
      const { user: peer } = await createUser();
      await createAcceptedConnection(user, peer);

      const sock = await connectSocket(baseUrl, token, openClientSockets);

      // Revoke sessions via logout-all endpoint
      await request(app)
        .post('/api/auth/logout-all')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      // Wait past tokenRecheckMs (50ms)
      await new Promise((r) => setTimeout(r, 80));

      const disconnectPromise = waitForEvent(sock, 'disconnect');
      const ack = await emitAck(sock, 'dm:send', {
        toUserId: peer._id.toString(),
        text: 'Hello after revocation',
        clientId: 'revoked-1',
      });
      expect(ack.ok).toBe(false);
      expect(ack.error.code).toBe('TOKEN_REVOKED');
      await disconnectPromise;
    });

    it('enforces maximum 5 concurrent sockets per user', async () => {
      const { token } = await createUser();
      for (let i = 0; i < 5; i += 1) {
        const s = await connectSocket(baseUrl, token, openClientSockets);
        expect(s.connected).toBe(true);
      }
      await expect(
        connectSocket(baseUrl, token, openClientSockets),
      ).rejects.toThrow(/TOO_MANY_CONNECTIONS/);
    });
  });

  describe('2. Direct message authorization, plain-text storage, deduplication & rate limiting', () => {
    it('allows only accepted, unblocked connections to open conversations and send DMs', async () => {
      const { user: alice, token: aliceToken } = await createUser({ name: 'Alice' });
      const { user: bob, token: bobToken } = await createUser({ name: 'Bob' });
      const { user: carol } = await createUser({ name: 'Carol' });

      // Pending connection -> rejected
      await Connection.create({
        requester: alice._id,
        recipient: carol._id,
        type: 'peer',
        status: 'pending',
      });

      const resDenied = await request(app)
        .post(`/api/chat/conversations/${carol._id}`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .expect(403);
      expect(resDenied.body.error.code).toBe('NOT_CONNECTED');

      const aliceSock = await connectSocket(baseUrl, aliceToken, openClientSockets);
      const bobSock = await connectSocket(baseUrl, bobToken, openClientSockets);

      const deniedAck = await emitAck(aliceSock, 'dm:send', {
        toUserId: carol._id.toString(),
        text: 'Hi Carol',
        clientId: 'deny-1',
      });
      expect(deniedAck.ok).toBe(false);
      expect(deniedAck.error.code).toBe('NOT_CONNECTED');

      // Accepted connection -> succeeds + delivers live
      await createAcceptedConnection(alice, bob);

      const bobNewPromise = waitForEvent(bobSock, 'dm:new');
      const okAck = await emitAck(aliceSock, 'dm:send', {
        toUserId: bob._id.toString(),
        text: 'Hey Bob!',
        clientId: 'msg-1',
      });
      expect(okAck.ok).toBe(true);
      expect(okAck.data.duplicate).toBe(false);
      expect(okAck.data.message.text).toBe('Hey Bob!');

      const bobPayload = await bobNewPromise;
      expect(bobPayload.message.id).toBe(okAck.data.message.id);
      assertNoSensitiveFields(bobPayload);
    });

    it('deduplicates repeated clientId across retries', async () => {
      const { user: alice, token: aliceToken } = await createUser();
      const { user: bob } = await createUser();
      await createAcceptedConnection(alice, bob);

      const sock = await connectSocket(baseUrl, aliceToken, openClientSockets);
      const ack1 = await emitAck(sock, 'dm:send', {
        toUserId: bob._id.toString(),
        text: 'Idempotent hello',
        clientId: 'dup-client-id-1',
      });
      const ack2 = await emitAck(sock, 'dm:send', {
        toUserId: bob._id.toString(),
        text: 'Idempotent hello',
        clientId: 'dup-client-id-1',
      });

      expect(ack1.ok).toBe(true);
      expect(ack1.data.duplicate).toBe(false);
      expect(ack2.ok).toBe(true);
      expect(ack2.data.duplicate).toBe(true);
      expect(ack2.data.message.id).toBe(ack1.data.message.id);

      const count = await Message.countDocuments({ sender: alice._id, clientId: 'dup-client-id-1' });
      expect(count).toBe(1);
    });

    it('preserves literal HTML angle brackets as plain text, collapses >3 blank lines, and rejects invalid text/payloads', async () => {
      const { user: alice, token: aliceToken } = await createUser();
      const { user: bob } = await createUser();
      await createAcceptedConnection(alice, bob);

      const sock = await connectSocket(baseUrl, aliceToken, openClientSockets);

      const ackValid = await emitAck(sock, 'dm:send', {
        toUserId: bob._id.toString(),
        text: 'Hello <script>alert(1)</script>\n\n\n\n\nLine 2',
        clientId: 'plain-1',
      });
      expect(ackValid.ok).toBe(true);
      expect(ackValid.data.message.text).toBe(
        'Hello <script>alert(1)</script>\n\n\n\nLine 2',
      );

      const ackEmpty = await emitAck(sock, 'dm:send', {
        toUserId: bob._id.toString(),
        text: '   \n\t  ',
        clientId: 'empty-1',
      });
      expect(ackEmpty.ok).toBe(false);
      expect(ackEmpty.error.code).toBe('VALIDATION_ERROR');

      const ackTooLong = await emitAck(sock, 'dm:send', {
        toUserId: bob._id.toString(),
        text: 'a'.repeat(2001),
        clientId: 'long-1',
      });
      expect(ackTooLong.ok).toBe(false);
      expect(ackTooLong.error.code).toBe('VALIDATION_ERROR');

      const ackMalformed = await emitAck(sock, 'dm:send', {
        wrongField: true,
      });
      expect(ackMalformed.ok).toBe(false);
      expect(ackMalformed.error.code).toBe('VALIDATION_ERROR');
    });

    it('rate limits at 20 messages per 10s and disconnects on 5th violation', async () => {
      const { user: alice, token: aliceToken } = await createUser();
      const { user: bob } = await createUser();
      await createAcceptedConnection(alice, bob);

      const sock = await connectSocket(baseUrl, aliceToken, openClientSockets);

      for (let i = 0; i < 20; i += 1) {
        const res = await emitAck(sock, 'dm:send', {
          toUserId: bob._id.toString(),
          text: `Msg ${i}`,
          clientId: `rl-${i}`,
        });
        expect(res.ok).toBe(true);
      }

      for (let v = 1; v <= 4; v += 1) {
        const res = await emitAck(sock, 'dm:send', {
          toUserId: bob._id.toString(),
          text: `Over ${v}`,
          clientId: `rl-over-${v}`,
        });
        expect(res.ok).toBe(false);
        expect(res.error.code).toBe('rate_limited');
      }

      const disconnectPromise = waitForEvent(sock, 'disconnect');
      const res5 = await emitAck(sock, 'dm:send', {
        toUserId: bob._id.toString(),
        text: 'Over 5',
        clientId: 'rl-over-5',
      });
      expect(res5.ok).toBe(false);
      expect(res5.error.code).toBe('rate_limited');
      await disconnectPromise;
    });
  });

  describe('3. Study rooms, membership, capacity, invite codes & live removal/archive', () => {
    it('enforces membership checks and excludes member lists/invite codes from browse', async () => {
      const { token: ownerToken } = await createUser({ name: 'Owner' });
      const { token: outsiderToken } = await createUser({ name: 'Outsider' });

      const pubRes = await request(app)
        .post('/api/chat/rooms')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Public React Study',
          topic: 'Hooks and state',
          tags: ['react', 'frontend'],
          visibility: 'public',
          maxMembers: 5,
        })
        .expect(201);
      const pubRoom = pubRes.body.data.room;

      const privRes = await request(app)
        .post('/api/chat/rooms')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Private Interview Prep',
          visibility: 'private',
          maxMembers: 5,
        })
        .expect(201);
      const privRoom = privRes.body.data.room;
      expect(privRoom.inviteCode).toBeTruthy();

      // Browse returns only public rooms without members or inviteCode
      const browseRes = await request(app)
        .get('/api/chat/rooms/browse')
        .set('Authorization', `Bearer ${outsiderToken}`)
        .expect(200);
      expect(browseRes.body.data.rooms).toHaveLength(1);
      expect(browseRes.body.data.rooms[0].id).toBe(pubRoom.id);
      expect(browseRes.body.data.rooms[0].members).toBeUndefined();
      expect(browseRes.body.data.rooms[0].inviteCode).toBeUndefined();

      // Non-member blocked from room detail, messages, socket room:join, room:send, read
      await request(app)
        .get(`/api/chat/rooms/${pubRoom.id}`)
        .set('Authorization', `Bearer ${outsiderToken}`)
        .expect(403);

      await request(app)
        .get(`/api/chat/rooms/${pubRoom.id}/messages`)
        .set('Authorization', `Bearer ${outsiderToken}`)
        .expect(403);

      await request(app)
        .post('/api/chat/read')
        .set('Authorization', `Bearer ${outsiderToken}`)
        .send({ scope: 'room', targetId: pubRoom.id })
        .expect(403);

      const outsiderSock = await connectSocket(baseUrl, outsiderToken, openClientSockets);
      const joinAck = await emitAck(outsiderSock, 'room:join', { roomId: pubRoom.id });
      expect(joinAck.ok).toBe(false);

      const sendAck = await emitAck(outsiderSock, 'room:send', {
        roomId: pubRoom.id,
        text: 'Sneaking in',
        clientId: 'sneak-1',
      });
      expect(sendAck.ok).toBe(false);
    });

    it('guards maxMembers capacity, prevents lowering maxMembers below member count, and keeps join-by-code errors generic', async () => {
      const { token: ownerToken } = await createUser();
      const { user: u2, token: u2Token } = await createUser();
      const { token: u3Token } = await createUser();

      const createRes = await request(app)
        .post('/api/chat/rooms')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Pair Room',
          visibility: 'private',
          maxMembers: 2,
        })
        .expect(201);
      const room = createRes.body.data.room;

      // Wrong code -> generic error
      const badCodeRes = await request(app)
        .post('/api/chat/rooms/join-by-code')
        .set('Authorization', `Bearer ${u2Token}`)
        .send({ code: 'WRONGCODE1' })
        .expect(400);

      // u2 joins -> fills capacity (2/2), u2 does NOT see inviteCode
      const u2JoinRes = await request(app)
        .post('/api/chat/rooms/join-by-code')
        .set('Authorization', `Bearer ${u2Token}`)
        .send({ code: room.inviteCode })
        .expect(200);
      expect(u2JoinRes.body.data.room.inviteCode).toBeUndefined();
      expect(u2JoinRes.body.data.room.memberCount).toBe(2);

      // u3 tries full room -> identical generic error message
      const fullRes = await request(app)
        .post('/api/chat/rooms/join-by-code')
        .set('Authorization', `Bearer ${u3Token}`)
        .send({ code: room.inviteCode })
        .expect(400);
      expect(fullRes.body.error.message).toBe(badCodeRes.body.error.message);

      // Owner cannot lower maxMembers below current member count (2) unless increased first, let's raise to 3 then test lowering to 1
      await request(app)
        .patch(`/api/chat/rooms/${room.id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ maxMembers: 3 })
        .expect(200);

      // Blocked user gets same generic error on join-by-code
      await request(app)
        .post(`/api/blocks/${u2._id}`)
        .set('Authorization', `Bearer ${u3Token}`)
        .expect(201);

      // Owner blocks u3 -> u3 tries to join by code -> same generic error
      await request(app)
        .post('/api/chat/rooms/join-by-code')
        .set('Authorization', `Bearer ${u3Token}`)
        .send({ code: room.inviteCode })
        .expect(200);
      // Remove u3 and then owner blocks u3
      const ownerRoom = await Room.findById(room.id);
      const u3User = ownerRoom.members.find((m) => m.role === 'member' && m.user.toString() !== u2._id.toString());
      await request(app)
        .delete(`/api/chat/rooms/${room.id}/members/${u3User.user}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      await request(app)
        .post(`/api/blocks/${u3User.user}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(201);

      const blockedCodeRes = await request(app)
        .post('/api/chat/rooms/join-by-code')
        .set('Authorization', `Bearer ${u3Token}`)
        .send({ code: room.inviteCode })
        .expect(400);
      expect(blockedCodeRes.body.error.message).toBe(badCodeRes.body.error.message);

      // Cannot lower maxMembers below current 2 members (requires >=2 by Zod; test with 3 members vs maxMembers: 2)
      const { token: u4Token } = await createUser();
      await request(app)
        .post('/api/chat/rooms/join-by-code')
        .set('Authorization', `Bearer ${u4Token}`)
        .send({ code: room.inviteCode })
        .expect(200);

      await request(app)
        .patch(`/api/chat/rooms/${room.id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ maxMembers: 2 })
        .expect(422);
    });

    it('emits room:removed and forces socket out of room channel when member is removed or room archived', async () => {
      const { token: ownerToken } = await createUser({ name: 'Owner' });
      const { user: member, token: memberToken } = await createUser({ name: 'Member' });

      const createRes = await request(app)
        .post('/api/chat/rooms')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Live Room', visibility: 'public', maxMembers: 10 })
        .expect(201);
      const roomId = createRes.body.data.room.id;

      await request(app)
        .post(`/api/chat/rooms/${roomId}/join`)
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(200);

      const ownerSock = await connectSocket(baseUrl, ownerToken, openClientSockets);
      const memberSock = await connectSocket(baseUrl, memberToken, openClientSockets);

      await emitAck(ownerSock, 'room:join', { roomId });
      await emitAck(memberSock, 'room:join', { roomId });

      const removedEventPromise = waitForEvent(memberSock, 'room:removed');
      await request(app)
        .delete(`/api/chat/rooms/${roomId}/members/${member._id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      const removedPayload = await removedEventPromise;
      expect(removedPayload).toEqual({ roomId, reason: 'removed' });

      // Ensure member socket no longer receives room:new
      let receivedAfterRemoval = false;
      memberSock.on('room:new', () => {
        receivedAfterRemoval = true;
      });
      await emitAck(ownerSock, 'room:send', {
        roomId,
        text: 'After removal message',
        clientId: 'after-rem-1',
      });
      await new Promise((r) => setTimeout(r, 100));
      expect(receivedAfterRemoval).toBe(false);

      // Rejoin and test archiveRoom
      await request(app)
        .post(`/api/chat/rooms/${roomId}/join`)
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(200);
      await emitAck(memberSock, 'room:join', { roomId });

      const archiveEventPromise = waitForEvent(memberSock, 'room:removed');
      await request(app)
        .delete(`/api/chat/rooms/${roomId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      const archivePayload = await archiveEventPromise;
      expect(archivePayload).toEqual({ roomId, reason: 'archived' });
    });

    it('handles ownership transfer, leave restriction for owner, and switching public <-> private without sparse index collisions', async () => {
      const { token: ownerToken } = await createUser();
      const { user: member, token: memberToken } = await createUser();

      const r1 = await request(app)
        .post('/api/chat/rooms')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Room One', visibility: 'public' })
        .expect(201);
      const r2 = await request(app)
        .post('/api/chat/rooms')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Room Two', visibility: 'private' })
        .expect(201);

      // Switch r2 private -> public -> private and verify no E11000 null collision with r1
      const toPublic = await request(app)
        .patch(`/api/chat/rooms/${r2.body.data.room.id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ visibility: 'public' })
        .expect(200);
      expect(toPublic.body.data.room.inviteCode).toBeUndefined();

      await request(app)
        .post(`/api/chat/rooms/${r1.body.data.room.id}/join`)
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(200);

      // Owner cannot leave directly
      const leaveRes = await request(app)
        .post(`/api/chat/rooms/${r1.body.data.room.id}/leave`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(409);
      expect(leaveRes.body.error.code).toBe('OWNER_MUST_TRANSFER');

      // Transfer ownership -> original owner can now leave
      await request(app)
        .post(`/api/chat/rooms/${r1.body.data.room.id}/transfer`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: member._id.toString() })
        .expect(200);

      await request(app)
        .post(`/api/chat/rooms/${r1.body.data.room.id}/leave`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
    });
  });

  describe('4. Soft delete, Module 6 hooks, read pointers, cursor pagination & presence', () => {
    it('supports soft deletion by sender or room owner, blocks non-owner deletion, and strips deleted text', async () => {
      const { user: owner, token: ownerToken } = await createUser();
      const { token: memberToken } = await createUser();
      const { user: peer, token: peerToken } = await createUser();
      await createAcceptedConnection(owner, peer);

      // DM message soft delete
      const ownerSock = await connectSocket(baseUrl, ownerToken, openClientSockets);
      const peerSock = await connectSocket(baseUrl, peerToken, openClientSockets);
      const dmAck = await emitAck(ownerSock, 'dm:send', {
        toUserId: peer._id.toString(),
        text: 'Sensitive secret text',
        clientId: 'del-dm-1',
      });

      // Peer cannot delete owner's DM
      await request(app)
        .delete(`/api/chat/messages/${dmAck.data.message.id}`)
        .set('Authorization', `Bearer ${peerToken}`)
        .expect(403);

      const dmDeletedPromise = waitForEvent(peerSock, 'message:deleted');
      await request(app)
        .delete(`/api/chat/messages/${dmAck.data.message.id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      const dmDelEvt = await dmDeletedPromise;
      expect(dmDelEvt.messageId).toBe(dmAck.data.message.id);

      const dmHistory = await request(app)
        .get(`/api/chat/conversations/${owner._id}/messages`)
        .set('Authorization', `Bearer ${peerToken}`)
        .expect(200);
      expect(dmHistory.body.data.messages[0]).toMatchObject({
        id: dmAck.data.message.id,
        deleted: true,
      });
      expect(dmHistory.body.data.messages[0].text).toBeUndefined();

      // Room message soft delete by room owner
      const roomRes = await request(app)
        .post('/api/chat/rooms')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Moderation Room', visibility: 'public' })
        .expect(201);
      const roomId = roomRes.body.data.room.id;

      await request(app)
        .post(`/api/chat/rooms/${roomId}/join`)
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(200);

      const memberSock = await connectSocket(baseUrl, memberToken, openClientSockets);
      await emitAck(ownerSock, 'room:join', { roomId });
      await emitAck(memberSock, 'room:join', { roomId });

      const roomMsgAck = await emitAck(memberSock, 'room:send', {
        roomId,
        text: 'Member message to moderate',
        clientId: 'mod-room-1',
      });

      const roomDelPromise = waitForEvent(memberSock, 'message:deleted');
      await request(app)
        .delete(`/api/chat/messages/${roomMsgAck.data.message.id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      const roomDelEvt = await roomDelPromise;
      expect(roomDelEvt.messageId).toBe(roomMsgAck.data.message.id);
    });

    it('emits connection:ended on remove/block and removes blocked user from owned rooms', async () => {
      const { user: alice, token: aliceToken } = await createUser({ name: 'Alice' });
      const { user: bob, token: bobToken } = await createUser({ name: 'Bob' });
      const conn = await createAcceptedConnection(alice, bob);

      const aliceSock = await connectSocket(baseUrl, aliceToken, openClientSockets);
      const bobSock = await connectSocket(baseUrl, bobToken, openClientSockets);

      const endedPromise = waitForEvent(bobSock, 'connection:ended');
      await request(app)
        .delete(`/api/connections/${conn._id}`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .expect(200);
      const endedPayload = await endedPromise;
      expect(endedPayload).toEqual({
        userId: alice._id.toString(),
        reason: 'connection_removed',
      });

      // Reconnect and also have Bob join Alice's room, then Alice blocks Bob
      await createAcceptedConnection(alice, bob);
      const roomRes = await request(app)
        .post('/api/chat/rooms')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ name: 'Alice Room', visibility: 'public' })
        .expect(201);
      const roomId = roomRes.body.data.room.id;

      await request(app)
        .post(`/api/chat/rooms/${roomId}/join`)
        .set('Authorization', `Bearer ${bobToken}`)
        .expect(200);

      await emitAck(bobSock, 'room:join', { roomId });

      const blockEndedPromise = waitForEvent(bobSock, 'connection:ended');
      const blockRoomRemovedPromise = waitForEvent(bobSock, 'room:removed');
      await request(app)
        .post(`/api/blocks/${bob._id}`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .expect(201);

      expect(await blockEndedPromise).toEqual({
        userId: alice._id.toString(),
        reason: 'blocked',
      });
      expect(await blockRoomRemovedPromise).toEqual({
        roomId,
        reason: 'blocked',
      });

      // Ensure sockets are kept clean (no unused vars lint warning)
      expect(aliceSock.connected).toBe(true);
    });

    it('computes unread counts from read pointers, emits read:update, and paginates with before cursor', async () => {
      const { user: alice, token: aliceToken } = await createUser();
      const { user: bob, token: bobToken } = await createUser();
      await createAcceptedConnection(alice, bob);

      const aliceSock = await connectSocket(baseUrl, aliceToken, openClientSockets);
      const bobSock = await connectSocket(baseUrl, bobToken, openClientSockets);

      const sentIds = [];
      for (let i = 1; i <= 5; i += 1) {
        const res = await emitAck(aliceSock, 'dm:send', {
          toUserId: bob._id.toString(),
          text: `DM #${i}`,
          clientId: `page-dm-${i}`,
        });
        sentIds.push(res.data.message.id);
      }

      const unreadRes = await request(app)
        .get('/api/chat/unread-summary')
        .set('Authorization', `Bearer ${bobToken}`)
        .expect(200);
      expect(unreadRes.body.data).toEqual({ dm: 5, rooms: 0, total: 5 });

      // Cursor pagination: page 1 (limit 2) newest first -> #5, #4; page 2 -> #3, #2
      const page1 = await request(app)
        .get(`/api/chat/conversations/${alice._id}/messages?limit=2`)
        .set('Authorization', `Bearer ${bobToken}`)
        .expect(200);
      expect(page1.body.data.hasMore).toBe(true);
      expect(page1.body.data.messages.map((m) => m.text)).toEqual(['DM #5', 'DM #4']);

      const page2 = await request(app)
        .get(
          `/api/chat/conversations/${alice._id}/messages?limit=2&before=${page1.body.data.nextCursor}`,
        )
        .set('Authorization', `Bearer ${bobToken}`)
        .expect(200);
      expect(page2.body.data.hasMore).toBe(true);
      expect(page2.body.data.messages.map((m) => m.text)).toEqual(['DM #3', 'DM #2']);

      // Mark read up to #5 -> emits read:update to Alice and drops Bob's unread to 0
      const readEvtPromise = waitForEvent(aliceSock, 'read:update');
      const readAck = await emitAck(bobSock, 'read', {
        scope: 'dm',
        targetId: alice._id.toString(),
        lastMessageId: sentIds[4],
      });
      expect(readAck.ok).toBe(true);

      const readEvt = await readEvtPromise;
      expect(readEvt.userId).toBe(bob._id.toString());
      expect(readEvt.lastReadMessageId).toBe(sentIds[4]);

      const afterUnread = await request(app)
        .get('/api/chat/unread-summary')
        .set('Authorization', `Bearer ${bobToken}`)
        .expect(200);
      expect(afterUnread.body.data.total).toBe(0);
    });

    it('restricts presence updates and GET /api/chat/presence strictly to accepted connections and shared room members without PII leaks', async () => {
      const { user: alice, token: aliceToken } = await createUser();
      const { user: bob, token: bobToken } = await createUser();
      const { user: stranger, token: strangerToken } = await createUser();
      await createAcceptedConnection(alice, bob);

      const bobSock = await connectSocket(baseUrl, bobToken, openClientSockets);
      const strangerSock = await connectSocket(baseUrl, strangerToken, openClientSockets);

      let strangerGotPresence = false;
      strangerSock.on('presence:update', (evt) => {
        if (evt.userId === alice._id.toString()) {
          strangerGotPresence = true;
        }
      });

      const bobPresencePromise = waitForEvent(bobSock, 'presence:update');
      const aliceSock = await connectSocket(baseUrl, aliceToken, openClientSockets);
      const bobPresence = await bobPresencePromise;
      expect(bobPresence).toEqual({
        userId: alice._id.toString(),
        online: true,
      });

      await new Promise((r) => setTimeout(r, 60));
      expect(strangerGotPresence).toBe(false);
      expect(aliceSock.connected).toBe(true);

      // REST presence check hides stranger while showing Bob
      const presRes = await request(app)
        .get(`/api/chat/presence?ids=${bob._id},${stranger._id}`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .expect(200);
      expect(presRes.body.data.presence).toEqual({
        [bob._id.toString()]: true,
      });

      // Strict public projection check across conversations & rooms
      const convRes = await request(app)
        .post(`/api/chat/conversations/${bob._id}`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .expect(200);
      assertNoSensitiveFields(convRes.body.data);

      // Reject >100 ids
      const tooManyIds = Array.from({ length: 101 }, () => bob._id.toString()).join(',');
      await request(app)
        .get(`/api/chat/presence?ids=${tooManyIds}`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .expect(422);
    });
  });
});
