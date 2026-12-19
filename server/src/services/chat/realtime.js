import { getAuthorizedPresencePeerIds } from './access.js';

/**
 * Single-instance real-time bridge and in-memory presence registry.
 *
 * LIMITATION: Presence counts (userId -> active socket count) are tracked in
 * process memory and work accurately on a single Node.js instance. Multi-instance
 * horizontal scaling would require a shared Socket.io Redis adapter and shared store.
 */
const presenceCounts = new Map();
let ioInstance = null;

export function setSocketIoInstance(io) {
  ioInstance = io || null;
}

export function getSocketIoInstance() {
  return ioInstance;
}

export function clearRealtimeState() {
  ioInstance = null;
  presenceCounts.clear();
}

export function isUserOnline(userId) {
  if (!userId) return false;
  return (presenceCounts.get(userId.toString()) || 0) > 0;
}

export function getOnlineUserCount(userId) {
  if (!userId) return 0;
  return presenceCounts.get(userId.toString()) || 0;
}

export function registerUserSocket(userId) {
  const id = userId.toString();
  const prev = presenceCounts.get(id) || 0;
  const next = prev + 1;
  presenceCounts.set(id, next);
  return { count: next, becameOnline: prev === 0 };
}

export function unregisterUserSocket(userId) {
  const id = userId.toString();
  const prev = presenceCounts.get(id) || 0;
  if (prev <= 1) {
    presenceCounts.delete(id);
    return { count: 0, becameOffline: prev > 0 };
  }
  const next = prev - 1;
  presenceCounts.set(id, next);
  return { count: next, becameOffline: false };
}

export function emitToUser(userId, event, payload) {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${userId.toString()}`).emit(event, payload);
}

export function emitToRoom(roomId, event, payload) {
  if (!ioInstance || !roomId) return;
  ioInstance.to(`room:${roomId.toString()}`).emit(event, payload);
}

export async function forceLeaveRoomChannel(roomId, userIds = []) {
  if (!ioInstance || !roomId) return;
  const roomChannel = `room:${roomId.toString()}`;
  if (!Array.isArray(userIds) || userIds.length === 0) {
    ioInstance.in(roomChannel).socketsLeave(roomChannel);
    return;
  }
  await Promise.all(
    userIds.map((uid) =>
      ioInstance.in(`user:${uid.toString()}`).socketsLeave(roomChannel),
    ),
  );
}

export async function emitRoomRemoved(roomId, affectedUserIds = [], reason = 'removed') {
  const roomIdStr = roomId.toString();
  const uniqueIds = Array.from(
    new Set(affectedUserIds.map((id) => id.toString())),
  );

  for (const uid of uniqueIds) {
    emitToUser(uid, 'room:removed', {
      roomId: roomIdStr,
      reason,
    });
  }

  await forceLeaveRoomChannel(roomIdStr, uniqueIds);
}

export function emitToProject(projectId, event, payload) {
  if (!ioInstance || !projectId) return;
  ioInstance.to(`project:${projectId.toString()}`).emit(event, payload);
}

export async function forceLeaveProjectChannel(projectId, userIds = []) {
  if (!ioInstance || !projectId) return;
  const projectChannel = `project:${projectId.toString()}`;
  if (!Array.isArray(userIds) || userIds.length === 0) {
    ioInstance.in(projectChannel).socketsLeave(projectChannel);
    return;
  }
  await Promise.all(
    userIds.map((uid) =>
      ioInstance.in(`user:${uid.toString()}`).socketsLeave(projectChannel),
    ),
  );
}

export function emitConnectionEnded(userAId, userBId, reason = 'connection_removed') {
  if (!ioInstance || !userAId || !userBId) return;
  const idA = userAId.toString();
  const idB = userBId.toString();
  emitToUser(idA, 'connection:ended', { userId: idB, reason });
  emitToUser(idB, 'connection:ended', { userId: idA, reason });
}

export async function emitPresenceUpdate(userId, online) {
  if (!ioInstance || !userId) return;
  const userIdStr = userId.toString();
  const peerIds = await getAuthorizedPresencePeerIds(userIdStr);
  for (const peerId of peerIds) {
    emitToUser(peerId, 'presence:update', {
      userId: userIdStr,
      online: Boolean(online),
    });
  }
}

export function disconnectUserSockets(userId) {
  if (!ioInstance || !userId) return false;
  ioInstance.in(`user:${userId.toString()}`).disconnectSockets(true);
  return true;
}
