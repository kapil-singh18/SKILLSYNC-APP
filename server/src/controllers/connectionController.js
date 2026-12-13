import {
  acceptConnectionRequest,
  cancelConnectionRequest,
  declineConnectionRequest,
  getConnectionCounts,
  getRelationshipStatus,
  listAcceptedConnections,
  listIncomingRequests,
  listOutgoingRequests,
  removeAcceptedConnection,
  sendConnectionRequest,
} from '../services/connectionService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const createConnection = asyncHandler(async (req, res) => {
  const data = await sendConnectionRequest(req.user, req.body);
  return sendSuccess(res, data, 201);
});

export const listConnections = asyncHandler(async (req, res) => {
  const data = await listAcceptedConnections(req.user._id, req.query);
  return sendSuccess(res, data);
});

export const listIncoming = asyncHandler(async (req, res) => {
  const data = await listIncomingRequests(req.user._id, req.query);
  return sendSuccess(res, data);
});

export const listOutgoing = asyncHandler(async (req, res) => {
  const data = await listOutgoingRequests(req.user._id, req.query);
  return sendSuccess(res, data);
});

export const getCounts = asyncHandler(async (req, res) => {
  const data = await getConnectionCounts(req.user._id);
  return sendSuccess(res, data);
});

export const getStatus = asyncHandler(async (req, res) => {
  const data = await getRelationshipStatus(req.user._id, req.params.userId);
  return sendSuccess(res, data);
});

export const acceptRequest = asyncHandler(async (req, res) => {
  const data = await acceptConnectionRequest(req.user._id, req.params.id);
  return sendSuccess(res, data);
});

export const declineRequest = asyncHandler(async (req, res) => {
  const data = await declineConnectionRequest(req.user._id, req.params.id);
  return sendSuccess(res, data);
});

export const cancelRequest = asyncHandler(async (req, res) => {
  const data = await cancelConnectionRequest(req.user._id, req.params.id);
  return sendSuccess(res, data);
});

export const removeConnection = asyncHandler(async (req, res) => {
  const data = await removeAcceptedConnection(req.user._id, req.params.id);
  return sendSuccess(res, data);
});
