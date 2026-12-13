import http from 'http';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { io as createClientSocket } from 'socket.io-client';
import request from 'supertest';
import { createApp } from '../src/app.js';
import {
  PROJECT_MAX_TASKS,
  TASK_POSITION_STEP,
} from '../src/config/projects.js';
import Block from '../src/models/Block.js';
import Connection from '../src/models/Connection.js';
import Notification from '../src/models/Notification.js';
import Project from '../src/models/Project.js';
import ProjectInvite from '../src/models/ProjectInvite.js';
import Room from '../src/models/Room.js';
import Task from '../src/models/Task.js';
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
  skills = [],
} = {}) {
  seq += 1;
  const passwordHash = await bcrypt.hash('Password123', 4);
  const user = await User.create({
    name: name || `Project User ${seq}`,
    email: email || `projectuser${seq}@example.com`,
    passwordHash,
    role,
    emailVerified,
    isActive,
    profile: {
      headline: 'Private User Headline',
      bio: 'Secret Bio Never Leak',
      location: 'Secret City',
      timezone: 'UTC',
      skills,
      links: {
        github: 'https://github.com/private-user',
      },
      avatar: {
        url: 'https://res.cloudinary.com/demo/image/upload/v1/avatar.png',
        publicId: 'skillsync/avatars/secret-public-id',
      },
      isDiscoverable: true,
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

function emitAck(socket, event, payload) {
  return new Promise((resolve) => {
    socket.emit(event, payload, (res) => resolve(res));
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

describe('Module 9: Team Projects & Collaborative Kanban Boards', () => {
  let mongoServer;
  let app;
  let httpServer;
  let ioServer;
  let baseUrl;
  let openSockets = [];

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([
      User.syncIndexes(),
      Connection.syncIndexes(),
      Block.syncIndexes(),
      Room.syncIndexes(),
      Project.syncIndexes(),
      Task.syncIndexes(),
      ProjectInvite.syncIndexes(),
      Notification.syncIndexes(),
    ]);

    app = createApp({
      projectDailyRateLimitMax: 500,
      emailService: {
        sendVerificationEmail: async () => ({ delivered: true }),
        sendPasswordResetEmail: async () => ({ delivered: true }),
        sendSecurityNotice: async () => ({ delivered: true }),
      },
    });
  });

  beforeEach(async () => {
    openSockets = [];
    httpServer = http.createServer(app);
    ioServer = initSocketServer(httpServer, {
      tokenRecheckMs: 50,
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
    for (const sock of openSockets) {
      if (sock.connected) sock.disconnect();
      else sock.close();
    }
    openSockets = [];
    await closeSocketServer(ioServer);
    if (httpServer?.listening) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    await Promise.all([
      User.deleteMany({}),
      Connection.deleteMany({}),
      Block.deleteMany({}),
      Room.deleteMany({}),
      Project.deleteMany({}),
      Task.deleteMany({}),
      ProjectInvite.deleteMany({}),
      Notification.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  describe('1. Project Creation, Linked Room Auto-Creation, Caps & Daily Rate Limit', () => {
    it('creates a project with a linked private chat room and rejects PII leaks', async () => {
      const { user, token } = await createUser({ name: 'Alice Owner' });

      const res = await request(app)
        .post('/api/projects')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Build Real-Time Analytics Engine',
          description: 'Team project for streaming metrics',
          visibility: 'public',
          lookingFor: ['React', 'Node.js', 'React', 'MongoDB'],
          maxMembers: 6,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      const { project } = res.body.data;
      expect(project.title).toBe('Build Real-Time Analytics Engine');
      expect(project.lookingFor).toEqual(['React', 'Node.js', 'MongoDB']);
      expect(project.maxMembers).toBe(6);
      expect(project.chatRoom).toBeTruthy();
      expect(project.myRole).toBe('owner');
      expect(project.members).toHaveLength(1);
      assertNoSensitiveFields(res.body.data);

      const room = await Room.findById(project.chatRoom).lean();
      expect(room).toBeTruthy();
      expect(room.linkedProject.toString()).toBe(project.id);
      expect(room.visibility).toBe('private');
      expect(room.inviteCode).toBeUndefined();
      expect(room.owner.toString()).toBe(user._id.toString());
      expect(room.maxMembers).toBe(6);
    });

    it('enforces max 5 owned active projects and max 10 active member projects (completed/archived excluded)', async () => {
      const { user: owner, token: ownerToken } = await createUser({ name: 'Cap Owner' });

      for (let i = 1; i <= 5; i += 1) {
        const res = await request(app)
          .post('/api/projects')
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ title: `Owned Project ${i}` });
        expect(res.status).toBe(201);
      }

      const sixth = await request(app)
        .post('/api/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Owned Project 6' });
      expect(sixth.status).toBe(429);
      expect(sixth.body.error.code).toBe('PROJECT_OWNERSHIP_LIMIT');

      // Completing one owned active project frees an ownership slot
      const firstProject = await Project.findOne({ owner: owner._id, status: 'active' });
      const completeRes = await request(app)
        .post(`/api/projects/${firstProject._id}/status`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ status: 'completed' });
      expect(completeRes.status).toBe(200);

      const afterComplete = await request(app)
        .post('/api/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Owned Project 6 Allowed' });
      expect(afterComplete.status).toBe(201);

      // Member cap: user with 10 active member projects cannot create/join another
      const { user: busyUser, token: busyToken } = await createUser({ name: 'Busy Member' });
      const { user: otherOwner } = await createUser({ name: 'Other Host' });
      const seedProjects = [];
      for (let i = 1; i <= 10; i += 1) {
        seedProjects.push({
          title: `Shared Active ${i}`,
          owner: otherOwner._id,
          status: 'active',
          members: [
            { user: otherOwner._id, role: 'owner' },
            { user: busyUser._id, role: 'member' },
          ],
        });
      }
      await Project.insertMany(seedProjects);

      const eleventh = await request(app)
        .post('/api/projects')
        .set('Authorization', `Bearer ${busyToken}`)
        .send({ title: 'Eleventh Active' });
      expect(eleventh.status).toBe(429);
      expect(eleventh.body.error.code).toBe('PROJECT_MEMBERSHIP_LIMIT');
    });

    it('enforces 5/day project creation rate limit per user', async () => {
      const rateLimitedApp = createApp({ projectDailyRateLimitMax: 5 });
      const { token } = await createUser({ name: 'Rate Limited Owner' });

      // Archive projects as we go so we test the daily rate limit independently of the 5-owned cap
      for (let i = 1; i <= 5; i += 1) {
        const res = await request(rateLimitedApp)
          .post('/api/projects')
          .set('Authorization', `Bearer ${token}`)
          .send({ title: `Daily Limit Project ${i}` });
        expect(res.status).toBe(201);

        await request(rateLimitedApp)
          .post(`/api/projects/${res.body.data.project.id}/status`)
          .set('Authorization', `Bearer ${token}`)
          .send({ status: 'archived' });
      }

      const sixthSameDay = await request(rateLimitedApp)
        .post('/api/projects')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'Daily Limit Project 6' });

      expect(sixthSameDay.status).toBe(429);
      expect(sixthSameDay.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    });
  });

  describe('2. Explore Discovery, Visibility & Linked Chat Room Protection', () => {
    it('filters explore to public active non-member non-full unblocked projects and sorts by skillOverlap', async () => {
      const { user: viewer, token: viewerToken } = await createUser({
        name: 'Viewer Dev',
        skills: [
          { name: 'React', key: 'react', level: 'intermediate' },
          { name: 'TypeScript', key: 'typescript', level: 'intermediate' },
          { name: 'Node.js', key: 'nodejs', level: 'beginner' },
        ],
      });
      const { user: ownerA } = await createUser({ name: 'Owner A' });
      const { user: ownerB } = await createUser({ name: 'Owner B' });
      const { user: blockedOwner } = await createUser({ name: 'Blocked Owner' });

      await Block.create({ blocker: blockedOwner._id, blocked: viewer._id });

      const now = Date.now();
      await Project.insertMany([
        {
          title: 'Low Overlap Newer',
          visibility: 'public',
          status: 'active',
          owner: ownerA._id,
          members: [{ user: ownerA._id, role: 'owner' }],
          lookingFor: ['React'],
          maxMembers: 5,
          updatedAt: new Date(now),
        },
        {
          title: 'High Overlap Older',
          visibility: 'public',
          status: 'active',
          owner: ownerB._id,
          members: [{ user: ownerB._id, role: 'owner' }],
          lookingFor: ['React', 'TypeScript', 'Rust'],
          maxMembers: 5,
          updatedAt: new Date(now - 60_000),
        },
        {
          title: 'Private Should Hide',
          visibility: 'private',
          status: 'active',
          owner: ownerA._id,
          members: [{ user: ownerA._id, role: 'owner' }],
          lookingFor: ['React', 'TypeScript'],
          maxMembers: 5,
        },
        {
          title: 'Full Should Hide',
          visibility: 'public',
          status: 'active',
          owner: ownerA._id,
          members: [
            { user: ownerA._id, role: 'owner' },
            { user: ownerB._id, role: 'member' },
          ],
          lookingFor: ['React', 'TypeScript'],
          maxMembers: 2,
        },
        {
          title: 'Already Member Should Hide',
          visibility: 'public',
          status: 'active',
          owner: ownerA._id,
          members: [
            { user: ownerA._id, role: 'owner' },
            { user: viewer._id, role: 'member' },
          ],
          lookingFor: ['React'],
          maxMembers: 5,
        },
        {
          title: 'Blocked Owner Should Hide',
          visibility: 'public',
          status: 'active',
          owner: blockedOwner._id,
          members: [{ user: blockedOwner._id, role: 'owner' }],
          lookingFor: ['React', 'TypeScript'],
          maxMembers: 5,
        },
      ]);

      const res = await request(app)
        .get('/api/projects/explore')
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(res.status).toBe(200);
      const items = res.body.data.items;
      expect(items.map((i) => i.title)).toEqual([
        'High Overlap Older',
        'Low Overlap Newer',
      ]);
      expect(items[0].skillOverlap).toEqual(['React', 'TypeScript']);
      expect(items[1].skillOverlap).toEqual(['React']);
      expect(items[0].members).toBeUndefined();
      expect(items[0].chatRoom).toBeUndefined();
      assertNoSensitiveFields(res.body.data);

      // Skill filter works
      const skillRes = await request(app)
        .get('/api/projects/explore?skill=TypeScript')
        .set('Authorization', `Bearer ${viewerToken}`);
      expect(skillRes.status).toBe(200);
      expect(skillRes.body.data.items.map((i) => i.title)).toEqual([
        'High Overlap Older',
      ]);
    });

    it('enforces visibility and limited overview vs member board detail', async () => {
      const { user: owner, token: ownerToken } = await createUser({ name: 'Host' });
      const { token: strangerToken } = await createUser({ name: 'Stranger' });
      const { user: invitee, token: inviteeToken } = await createUser({ name: 'Invitee' });
      await createAcceptedConnection(owner, invitee);

      const privRes = await request(app)
        .post('/api/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Secret Private Board', visibility: 'private' });
      const privId = privRes.body.data.project.id;

      // Stranger cannot view private project
      const strangerPriv = await request(app)
        .get(`/api/projects/${privId}`)
        .set('Authorization', `Bearer ${strangerToken}`);
      expect(strangerPriv.status).toBe(404);

      // Invite user -> now invited user gets limited overview (no tasks, no members, no chatRoom)
      await request(app)
        .post(`/api/projects/${privId}/invites`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: invitee._id.toString() });

      const inviteePriv = await request(app)
        .get(`/api/projects/${privId}`)
        .set('Authorization', `Bearer ${inviteeToken}`);
      expect(inviteePriv.status).toBe(200);
      expect(inviteePriv.body.data.project.isMember).toBe(false);
      expect(inviteePriv.body.data.tasks).toBeNull();
      expect(inviteePriv.body.data.project.members).toBeUndefined();
      expect(inviteePriv.body.data.project.chatRoom).toBeUndefined();
      expect(inviteePriv.body.data.project.viewerInvite.kind).toBe('invite');

      // Public project returns limited overview to stranger
      const pubRes = await request(app)
        .post('/api/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Open Public Board', visibility: 'public' });
      const pubDetail = await request(app)
        .get(`/api/projects/${pubRes.body.data.project.id}`)
        .set('Authorization', `Bearer ${strangerToken}`);
      expect(pubDetail.status).toBe(200);
      expect(pubDetail.body.data.project.isMember).toBe(false);
      expect(pubDetail.body.data.tasks).toBeNull();
      expect(pubDetail.body.data.project.members).toBeUndefined();
    });

    it('locks standalone Module 7 room mutations on project-linked rooms with 409 LINKED_ROOM_LOCKED', async () => {
      const { user: owner, token: ownerToken } = await createUser({ name: 'Room Owner' });
      const { user: member, token: memberToken } = await createUser({ name: 'Room Member' });
      await createAcceptedConnection(owner, member);

      const created = await request(app)
        .post('/api/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Synced Room Project', maxMembers: 4 });
      const projectId = created.body.data.project.id;
      const roomId = created.body.data.project.chatRoom;

      const inv = await request(app)
        .post(`/api/projects/${projectId}/invites`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: member._id.toString() });
      await request(app)
        .post(`/api/projects/invites/${inv.body.data.invite.id}/accept`)
        .set('Authorization', `Bearer ${memberToken}`);

      // Verify member was synced into the linked chat room
      const roomDoc = await Room.findById(roomId).lean();
      expect(roomDoc.members.map((m) => m.user.toString())).toContain(
        member._id.toString(),
      );

      const checks = [
        request(app)
          .patch(`/api/chat/rooms/${roomId}`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ name: 'Renamed Direct' }),
        request(app)
          .post(`/api/chat/rooms/${roomId}/leave`)
          .set('Authorization', `Bearer ${memberToken}`),
        request(app)
          .delete(`/api/chat/rooms/${roomId}/members/${member._id}`)
          .set('Authorization', `Bearer ${ownerToken}`),
        request(app)
          .post(`/api/chat/rooms/${roomId}/transfer`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ userId: member._id.toString() }),
        request(app)
          .delete(`/api/chat/rooms/${roomId}`)
          .set('Authorization', `Bearer ${ownerToken}`),
        request(app)
          .post(`/api/chat/rooms/${roomId}/invite-code/regenerate`)
          .set('Authorization', `Bearer ${ownerToken}`),
      ];

      const responses = await Promise.all(checks);
      for (const r of responses) {
        expect(r.status).toBe(409);
        expect(r.body.error.code).toBe('LINKED_ROOM_LOCKED');
      }

      // Updating project title & maxMembers syncs linked room
      const upd = await request(app)
        .patch(`/api/projects/${projectId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          version: 2, // bumped when member joined
          title: 'A'.repeat(70),
          maxMembers: 10,
        });
      expect(upd.status).toBe(200);

      const updatedRoom = await Room.findById(roomId).lean();
      expect(updatedRoom.name).toBe('A'.repeat(60));
      expect(updatedRoom.maxMembers).toBe(10);
    });
  });

  describe('3. Invitations, Join Requests, Blocking Non-Removal & Concurrency Race', () => {
    it('enforces join request rules, 3-pending cap, 7-day decline cooldown, and invite connection checks', async () => {
      const { user: owner, token: ownerToken } = await createUser({ name: 'Host' });
      const { user: requester, token: reqToken } = await createUser({ name: 'Requester' });
      const { user: stranger, token: strangerToken } = await createUser({ name: 'Unconnected' });

      const privProj = await request(app)
        .post('/api/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Private Team', visibility: 'private' });

      // Cannot request to join private project
      const reqPriv = await request(app)
        .post(`/api/projects/${privProj.body.data.project.id}/requests`)
        .set('Authorization', `Bearer ${reqToken}`)
        .send({ message: 'Let me in' });
      expect(reqPriv.status).toBe(403);

      // Owner cannot invite non-connection
      const invUnconn = await request(app)
        .post(`/api/projects/${privProj.body.data.project.id}/invites`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: stranger._id.toString() });
      expect(invUnconn.status).toBe(403);
      expect(invUnconn.body.error.code).toBe('NOT_CONNECTED');

      // Public projects: test 3-pending cap & decline cooldown
      const pubIds = [];
      for (let i = 1; i <= 4; i += 1) {
        const res = await request(app)
          .post('/api/projects')
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ title: `Public Team ${i}`, visibility: 'public' });
        pubIds.push(res.body.data.project.id);
      }

      const firstReqIds = [];
      for (let i = 0; i < 3; i += 1) {
        const r = await request(app)
          .post(`/api/projects/${pubIds[i]}/requests`)
          .set('Authorization', `Bearer ${reqToken}`)
          .send({ message: `Interested in ${i}` });
        expect(r.status).toBe(201);
        firstReqIds.push(r.body.data.invite.id);
      }

      // 4th pending request rejected
      const fourthReq = await request(app)
        .post(`/api/projects/${pubIds[3]}/requests`)
        .set('Authorization', `Bearer ${reqToken}`)
        .send({ message: 'Too many' });
      expect(fourthReq.status).toBe(429);
      expect(fourthReq.body.error.code).toBe('PENDING_REQUEST_LIMIT');

      // Owner received notification
      const ownerNotifs = await Notification.find({
        user: owner._id,
        type: 'project_join_request',
      }).lean();
      expect(ownerNotifs.length).toBe(3);

      // Owner declines request #0 -> requester hits 7-day cooldown on that project
      const decRes = await request(app)
        .post(`/api/projects/invites/${firstReqIds[0]}/decline`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(decRes.status).toBe(200);

      const reReq = await request(app)
        .post(`/api/projects/${pubIds[0]}/requests`)
        .set('Authorization', `Bearer ${reqToken}`)
        .send({ message: 'Please?' });
      expect(reReq.status).toBe(429);
      expect(reReq.body.error.code).toBe('REQUEST_COOLDOWN');

      // Owner accepts request #1 -> requester joins and gets in-app notification
      const accRes = await request(app)
        .post(`/api/projects/invites/${firstReqIds[1]}/accept`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(accRes.status).toBe(200);
      expect(accRes.body.data.accepted).toBe(true);

      const reqAcceptedNotif = await Notification.findOne({
        user: requester._id,
        type: 'project_request_accepted',
      }).lean();
      expect(reqAcceptedNotif).toBeTruthy();
      expect(reqAcceptedNotif.emailStatus).toBe('pending');

      // Stranger cannot decline requester's invite
      const unauthorizedDec = await request(app)
        .post(`/api/projects/invites/${firstReqIds[2]}/decline`)
        .set('Authorization', `Bearer ${strangerToken}`);
      expect(unauthorizedDec.status).toBe(403);
    });

    it('allows only 1 accept when two users concurrently accept invites for the last seat (maxMembers: 2)', async () => {
      const { user: owner, token: ownerToken } = await createUser({ name: 'Race Owner' });
      const { user: userB, token: tokenB } = await createUser({ name: 'Racer B' });
      const { user: userC, token: tokenC } = await createUser({ name: 'Racer C' });
      await createAcceptedConnection(owner, userB);
      await createAcceptedConnection(owner, userC);

      const projRes = await request(app)
        .post('/api/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Two Seat Project', maxMembers: 2 });
      const projectId = projRes.body.data.project.id;

      const invB = await request(app)
        .post(`/api/projects/${projectId}/invites`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: userB._id.toString() });
      const invC = await request(app)
        .post(`/api/projects/${projectId}/invites`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: userC._id.toString() });

      const [resB, resC] = await Promise.all([
        request(app)
          .post(`/api/projects/invites/${invB.body.data.invite.id}/accept`)
          .set('Authorization', `Bearer ${tokenB}`),
        request(app)
          .post(`/api/projects/invites/${invC.body.data.invite.id}/accept`)
          .set('Authorization', `Bearer ${tokenC}`),
      ]);

      const statuses = [resB.status, resC.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 409]);

      const loser = resB.status === 409 ? resB : resC;
      const loserInvId =
        resB.status === 409 ? invB.body.data.invite.id : invC.body.data.invite.id;
      expect(loser.body.error.code).toBe('PROJECT_FULL');

      // Project has exactly 2 members, and losing invite rolled back to pending
      const finalProject = await Project.findById(projectId).lean();
      expect(finalProject.members).toHaveLength(2);
      const rolledBackInv = await ProjectInvite.findById(loserInvId).lean();
      expect(rolledBackInv.status).toBe('pending');
    });

    it('does NOT auto-remove blocked members from project or linked room, and surfaces block warning only to owner', async () => {
      const { user: owner, token: ownerToken } = await createUser({ name: 'Block Test Owner' });
      const { user: alice, token: aliceToken } = await createUser({ name: 'Member Alice' });
      const { user: bob, token: bobToken } = await createUser({ name: 'Member Bob' });
      await createAcceptedConnection(owner, alice);
      await createAcceptedConnection(owner, bob);

      const projRes = await request(app)
        .post('/api/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Block Resilience Team', maxMembers: 5 });
      const projectId = projRes.body.data.project.id;
      const roomId = projRes.body.data.project.chatRoom;

      const invA = await request(app)
        .post(`/api/projects/${projectId}/invites`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: alice._id.toString() });
      await request(app)
        .post(`/api/projects/invites/${invA.body.data.invite.id}/accept`)
        .set('Authorization', `Bearer ${aliceToken}`);

      const invB = await request(app)
        .post(`/api/projects/${projectId}/invites`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: bob._id.toString() });
      await request(app)
        .post(`/api/projects/invites/${invB.body.data.invite.id}/accept`)
        .set('Authorization', `Bearer ${bobToken}`);

      // Owner blocks Alice -> neither project nor linked room auto-removes Alice
      const blockRes = await request(app)
        .post(`/api/blocks/${alice._id}`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(blockRes.status).toBe(201);

      const projDoc = await Project.findById(projectId).lean();
      const roomDoc = await Room.findById(roomId).lean();
      expect(projDoc.members).toHaveLength(3);
      expect(roomDoc.members).toHaveLength(3);

      // Owner detail exposes hasBlockConflicts and member hasBlockWarning
      const ownerView = await request(app)
        .get(`/api/projects/${projectId}`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(ownerView.status).toBe(200);
      expect(ownerView.body.data.project.hasBlockConflicts).toBe(true);
      const aliceEntry = ownerView.body.data.project.members.find(
        (m) => m.user.id === alice._id.toString(),
      );
      expect(aliceEntry.hasBlockWarning).toBe(true);

      // Non-owner member (Bob) does NOT see block warning metadata
      const bobView = await request(app)
        .get(`/api/projects/${projectId}`)
        .set('Authorization', `Bearer ${bobToken}`);
      expect(bobView.status).toBe(200);
      expect(bobView.body.data.project.hasBlockConflicts).toBeUndefined();
      expect(
        bobView.body.data.project.members.every((m) => m.hasBlockWarning === undefined),
      ).toBe(true);
    });
  });

  describe('4. Lifecycle: Edit Lock, Status Transitions, Transfer, Leave/Kick & Delete', () => {
    it('handles optimistic project edit conflicts, status transitions, transfer, leave/kick task unassignment, and delete confirmation', async () => {
      const { user: owner, token: ownerToken } = await createUser({ name: 'Lifecycle Owner' });
      const { user: member, token: memberToken } = await createUser({ name: 'Lifecycle Member' });
      await createAcceptedConnection(owner, member);

      const created = await request(app)
        .post('/api/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Lifecycle Board', maxMembers: 4 });
      const projectId = created.body.data.project.id;
      const roomId = created.body.data.project.chatRoom;

      const inv = await request(app)
        .post(`/api/projects/${projectId}/invites`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: member._id.toString() });
      await request(app)
        .post(`/api/projects/invites/${inv.body.data.invite.id}/accept`)
        .set('Authorization', `Bearer ${memberToken}`);

      // Create an open task and a done task assigned to member
      await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Open Task', assignee: member._id.toString(), column: 'in_progress' });
      await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Finished Task', assignee: member._id.toString(), column: 'done' });

      // Stale project version returns 409 VERSION_CONFLICT
      const stalePatch = await request(app)
        .patch(`/api/projects/${projectId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ version: 1, title: 'Outdated Update' });
      expect(stalePatch.status).toBe(409);
      expect(stalePatch.body.error.code).toBe('VERSION_CONFLICT');
      expect(stalePatch.body.error.details.latest.version).toBe(2);

      // Owner cannot leave without transferring
      const ownerLeave = await request(app)
        .post(`/api/projects/${projectId}/leave`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(ownerLeave.status).toBe(409);
      expect(ownerLeave.body.error.code).toBe('OWNER_MUST_TRANSFER');

      // Kick member -> unassigns open task ONLY (done task stays assigned), removes from linked room, creates in-app notification
      const kickRes = await request(app)
        .delete(`/api/projects/${projectId}/members/${member._id}`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(kickRes.status).toBe(200);

      const tasksAfterKick = await Task.find({ project: projectId }).lean();
      const openAfter = tasksAfterKick.find((t) => t.title === 'Open Task');
      const doneAfter = tasksAfterKick.find((t) => t.title === 'Finished Task');
      expect(openAfter.assignee).toBeNull();
      expect(openAfter.version).toBe(2);
      expect(doneAfter.assignee.toString()).toBe(member._id.toString());

      const roomAfterKick = await Room.findById(roomId).lean();
      expect(roomAfterKick.members).toHaveLength(1);

      const removedNotif = await Notification.findOne({
        user: member._id,
        type: 'project_member_removed',
      }).lean();
      expect(removedNotif).toBeTruthy();
      expect(removedNotif.emailStatus).toBe('none');

      // Re-invite & accept to test ownership transfer + member leave
      const inv2 = await request(app)
        .post(`/api/projects/${projectId}/invites`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: member._id.toString() });
      await request(app)
        .post(`/api/projects/invites/${inv2.body.data.invite.id}/accept`)
        .set('Authorization', `Bearer ${memberToken}`);

      const transferRes = await request(app)
        .post(`/api/projects/${projectId}/transfer`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: member._id.toString() });
      expect(transferRes.status).toBe(200);

      const roomAfterTransfer = await Room.findById(roomId).lean();
      expect(roomAfterTransfer.owner.toString()).toBe(member._id.toString());

      // Former owner can now leave cleanly
      const formerOwnerLeave = await request(app)
        .post(`/api/projects/${projectId}/leave`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(formerOwnerLeave.status).toBe(200);

      // Completed project is read-only; Archive -> Active restores linked room
      const compRes = await request(app)
        .post(`/api/projects/${projectId}/status`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ status: 'completed' });
      expect(compRes.status).toBe(200);
      expect(compRes.body.data.project.completedAt).toBeTruthy();

      const blockedTask = await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ title: 'Should Fail On Completed' });
      expect(blockedTask.status).toBe(409);
      expect(blockedTask.body.error.code).toBe('PROJECT_NOT_ACTIVE');

      const restoreRes = await request(app)
        .post(`/api/projects/${projectId}/status`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ status: 'active' });
      expect(restoreRes.status).toBe(200);

      const archiveRes = await request(app)
        .post(`/api/projects/${projectId}/status`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ status: 'archived' });
      expect(archiveRes.status).toBe(200);
      const archivedRoom = await Room.findById(roomId).lean();
      expect(archivedRoom.status).toBe('archived');

      // Delete rejects wrong confirmTitle, succeeds with exact match & cleans up tasks/invites
      const badDelete = await request(app)
        .delete(`/api/projects/${projectId}`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ confirmTitle: 'Wrong Title' });
      expect(badDelete.status).toBe(422);

      const okDelete = await request(app)
        .delete(`/api/projects/${projectId}`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ confirmTitle: 'Lifecycle Board' });
      expect(okDelete.status).toBe(200);
      expect(await Project.findById(projectId)).toBeNull();
      expect(await Task.countDocuments({ project: projectId })).toBe(0);
    });
  });

  describe('5. Kanban Tasks, Fractional Midpoint Rebalance, Optimistic Lock & /my-tasks', () => {
    it('assigns atomic sequential task numbers, enforces 200-task cap, handles done completedAt & optimistic locks', async () => {
      const { user: owner, token: ownerToken } = await createUser({ name: 'Task Owner' });
      const { user: member, token: memberToken } = await createUser({ name: 'Task Member' });
      const { user: outsider } = await createUser({ name: 'Outsider' });
      await createAcceptedConnection(owner, member);

      const created = await request(app)
        .post('/api/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Task Engine Board' });
      const projectId = created.body.data.project.id;

      const inv = await request(app)
        .post(`/api/projects/${projectId}/invites`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: member._id.toString() });
      await request(app)
        .post(`/api/projects/invites/${inv.body.data.invite.id}/accept`)
        .set('Authorization', `Bearer ${memberToken}`);

      // Non-member assignee rejected
      const badAssignee = await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Bad Assignee', assignee: outsider._id.toString() });
      expect(badAssignee.status).toBe(422);
      expect(badAssignee.body.error.code).toBe('INVALID_ASSIGNEE');

      // Concurrent task creation assigns sequential unique numbers #1, #2, #3
      const batch = await Promise.all([
        request(app)
          .post(`/api/projects/${projectId}/tasks`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ title: 'Concurrent A', assignee: member._id.toString() }),
        request(app)
          .post(`/api/projects/${projectId}/tasks`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ title: 'Concurrent B', assignee: owner._id.toString() }),
        request(app)
          .post(`/api/projects/${projectId}/tasks`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ title: 'Concurrent C' }),
      ]);
      expect(batch.every((r) => r.status === 201)).toBe(true);
      const numbers = batch.map((r) => r.body.data.task.number).sort((a, b) => a - b);
      expect(numbers).toEqual([1, 2, 3]);

      // Self-assignment skipped notification; assigning member created notification
      const memberNotifs = await Notification.find({
        user: member._id,
        type: 'project_task_assigned',
      }).lean();
      const ownerSelfNotifs = await Notification.find({
        user: owner._id,
        type: 'project_task_assigned',
      }).lean();
      expect(memberNotifs).toHaveLength(1);
      expect(ownerSelfNotifs).toHaveLength(0);

      // Update task + stale version conflict + done completedAt transition
      const taskA = batch[0].body.data.task;
      const moveDone = await request(app)
        .post(`/api/projects/${projectId}/tasks/${taskA.id}/move`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ column: 'done', version: 1 });
      expect(moveDone.status).toBe(200);
      expect(moveDone.body.data.task.version).toBe(2);
      expect(moveDone.body.data.task.completedAt).toBeTruthy();

      // Stale version update returns 409 with latest
      const staleUpdate = await request(app)
        .patch(`/api/projects/${projectId}/tasks/${taskA.id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ version: 1, title: 'Stale Title Edit' });
      expect(staleUpdate.status).toBe(409);
      expect(staleUpdate.body.error.code).toBe('VERSION_CONFLICT');
      expect(staleUpdate.body.error.details.latest.version).toBe(2);

      // Moving out of done clears completedAt
      const moveBack = await request(app)
        .post(`/api/projects/${projectId}/tasks/${taskA.id}/move`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ column: 'review', version: 2 });
      expect(moveBack.status).toBe(200);
      expect(moveBack.body.data.task.completedAt).toBeNull();

      // Verify 200-task cap
      const bulkDocs = [];
      for (let i = 4; i <= PROJECT_MAX_TASKS - 1; i += 1) {
        bulkDocs.push({
          project: projectId,
          number: i,
          title: `Seeded Task ${i}`,
          column: 'todo',
          position: i * TASK_POSITION_STEP,
          createdBy: owner._id,
        });
      }
      await Task.insertMany(bulkDocs);
      await Project.updateOne({ _id: projectId }, { $set: { taskCounter: PROJECT_MAX_TASKS - 1 } });

      const task200 = await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Task 200 Allowed' });
      expect(task200.status).toBe(201);

      const task201 = await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Task 201 Blocked' });
      expect(task201.status).toBe(429);
      expect(task201.body.error.code).toBe('TASK_LIMIT_REACHED');
    });

    it('calculates fractional midpoint positions and triggers bulk column rebalance when gap <= epsilon', async () => {
      const { token: ownerToken } = await createUser({ name: 'Rebalance Owner' });

      const created = await request(app)
        .post('/api/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Positioning Board' });
      const projectId = created.body.data.project.id;

      const t1 = (
        await request(app)
          .post(`/api/projects/${projectId}/tasks`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ title: 'First Card' })
      ).body.data.task;
      const t2 = (
        await request(app)
          .post(`/api/projects/${projectId}/tasks`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ title: 'Second Card' })
      ).body.data.task;
      const t3 = (
        await request(app)
          .post(`/api/projects/${projectId}/tasks`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ title: 'Third Card' })
      ).body.data.task;

      // Move Third between First (1024) and Second (2048) -> midpoint 1536
      const midMove = await request(app)
        .post(`/api/projects/${projectId}/tasks/${t3.id}/move`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          column: 'todo',
          beforeTaskId: t1.id,
          afterTaskId: t2.id,
          version: t3.version,
        });
      expect(midMove.status).toBe(200);
      expect(midMove.body.data.task.position).toBe(1536);

      // Force near-epsilon gap between t1 and t2 so moving t3 between them triggers rebalance
      await Task.updateOne({ _id: t1.id }, { $set: { position: 1000 } });
      await Task.updateOne({ _id: t2.id }, { $set: { position: 1000.0005 } });

      const rebalancedMove = await request(app)
        .post(`/api/projects/${projectId}/tasks/${t3.id}/move`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          column: 'todo',
          beforeTaskId: t1.id,
          afterTaskId: t2.id,
          version: midMove.body.data.task.version,
        });
      expect(rebalancedMove.status).toBe(200);
      expect(rebalancedMove.body.data.rebalancedPositions).toEqual([
        { id: t1.id, position: TASK_POSITION_STEP },
        { id: t2.id, position: TASK_POSITION_STEP * 2 },
      ]);
      expect(rebalancedMove.body.data.task.position).toBe(
        (TASK_POSITION_STEP + TASK_POSITION_STEP * 2) / 2,
      );
    });

    it('returns /api/projects/my-tasks sorted by dueDate asc (nulls last) -> priority -> updatedAt, excluding done and non-active projects', async () => {
      const { user, token } = await createUser({ name: 'Assignee Worker' });

      const activeProj = await Project.create({
        title: 'Active App',
        owner: user._id,
        status: 'active',
        members: [{ user: user._id, role: 'owner' }],
      });
      const archivedProj = await Project.create({
        title: 'Archived App',
        owner: user._id,
        status: 'archived',
        members: [{ user: user._id, role: 'owner' }],
      });

      const tomorrow = new Date(Date.now() + 86_400_000);
      const nextWeek = new Date(Date.now() + 7 * 86_400_000);

      await Task.insertMany([
        {
          project: activeProj._id,
          number: 1,
          title: 'Low Later',
          column: 'todo',
          position: 1024,
          priority: 'low',
          dueDate: nextWeek,
          assignee: user._id,
          createdBy: user._id,
        },
        {
          project: activeProj._id,
          number: 2,
          title: 'High Urgent',
          column: 'in_progress',
          position: 1024,
          priority: 'high',
          dueDate: tomorrow,
          assignee: user._id,
          createdBy: user._id,
        },
        {
          project: activeProj._id,
          number: 3,
          title: 'No Due High',
          column: 'review',
          position: 1024,
          priority: 'high',
          dueDate: null,
          assignee: user._id,
          createdBy: user._id,
        },
        {
          project: activeProj._id,
          number: 4,
          title: 'No Due Low',
          column: 'todo',
          position: 2048,
          priority: 'low',
          dueDate: null,
          assignee: user._id,
          createdBy: user._id,
        },
        {
          project: activeProj._id,
          number: 5,
          title: 'Done Excluded',
          column: 'done',
          position: 1024,
          priority: 'high',
          dueDate: tomorrow,
          assignee: user._id,
          createdBy: user._id,
        },
        {
          project: archivedProj._id,
          number: 1,
          title: 'Archived Excluded',
          column: 'todo',
          position: 1024,
          priority: 'high',
          dueDate: tomorrow,
          assignee: user._id,
          createdBy: user._id,
        },
      ]);

      const res = await request(app)
        .get('/api/projects/my-tasks')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.tasks.map((t) => t.title)).toEqual([
        'High Urgent',
        'Low Later',
        'No Due High',
        'No Due Low',
      ]);
      expect(res.body.data.tasks[0].projectTitle).toBe('Active App');
      assertNoSensitiveFields(res.body.data);
    });
  });

  describe('6. Socket.io Real-Time Channel Isolation & Board Sync', () => {
    it('isolates project channels to members, broadcasts task lifecycle, and kicks removed members', async () => {
      const { user: owner, token: ownerToken } = await createUser({ name: 'WS Owner' });
      const { user: member, token: memberToken } = await createUser({ name: 'WS Member' });
      const { token: outsiderToken } = await createUser({ name: 'WS Outsider' });
      await createAcceptedConnection(owner, member);

      const created = await request(app)
        .post('/api/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Realtime Kanban' });
      const projectId = created.body.data.project.id;

      const inv = await request(app)
        .post(`/api/projects/${projectId}/invites`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: member._id.toString() });
      await request(app)
        .post(`/api/projects/invites/${inv.body.data.invite.id}/accept`)
        .set('Authorization', `Bearer ${memberToken}`);

      const ownerSock = await connectSocket(baseUrl, ownerToken, openSockets);
      const memberSock = await connectSocket(baseUrl, memberToken, openSockets);
      const outsiderSock = await connectSocket(baseUrl, outsiderToken, openSockets);

      // Outsider cannot join project socket room
      const outsiderJoin = await emitAck(outsiderSock, 'project:join', { projectId });
      expect(outsiderJoin.ok).toBe(false);
      expect(outsiderJoin.error.code).toBe('PROJECT_FORBIDDEN');

      expect((await emitAck(ownerSock, 'project:join', { projectId })).ok).toBe(true);
      expect((await emitAck(memberSock, 'project:join', { projectId })).ok).toBe(true);

      // Task created broadcasts to member socket
      const taskCreatedPromise = waitForEvent(memberSock, 'task:created');
      const taskCreateRes = await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Live Card' });
      const createdPayload = await taskCreatedPromise;
      expect(createdPayload.projectId).toBe(projectId);
      expect(createdPayload.task.title).toBe('Live Card');
      assertNoSensitiveFields(createdPayload);

      // Task moved broadcasts to owner socket
      const taskId = taskCreateRes.body.data.task.id;
      const taskMovedPromise = waitForEvent(ownerSock, 'task:moved');
      await request(app)
        .post(`/api/projects/${projectId}/tasks/${taskId}/move`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ column: 'in_progress', version: 1 });
      const movedPayload = await taskMovedPromise;
      expect(movedPayload.task.column).toBe('in_progress');
      assertNoSensitiveFields(movedPayload);

      // Kick member -> receives project:removed AND stops receiving future task:created
      const removedPromise = waitForEvent(memberSock, 'project:removed');
      const leftPromise = waitForEvent(ownerSock, 'member:left');
      await request(app)
        .delete(`/api/projects/${projectId}/members/${member._id}`)
        .set('Authorization', `Bearer ${ownerToken}`);
      const removedPayload = await removedPromise;
      const leftPayload = await leftPromise;
      expect(removedPayload).toEqual({ projectId, reason: 'removed' });
      expect(leftPayload.userId).toBe(member._id.toString());

      let leakedAfterKick = false;
      memberSock.on('task:created', () => {
        leakedAfterKick = true;
      });
      await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'After Kick Private' });
      await new Promise((r) => setTimeout(r, 150));
      expect(leakedAfterKick).toBe(false);
    });
  });
});
