import {
  acceptProjectInvite,
  cancelProjectInvite,
  createJoinRequest,
  createProject,
  createProjectInvite,
  declineProjectInvite,
  deleteProject,
  exploreProjects,
  getProjectDetail,
  leaveProject,
  listMyInvitations,
  listMyProjects,
  listProjectPending,
  removeProjectMember,
  transferProjectOwnership,
  updateProject,
  updateProjectStatus,
} from '../services/projectService.js';
import {
  createTask,
  deleteTask,
  listMyAssignedTasks,
  moveTask,
  updateTask,
} from '../services/taskService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const getMyProjects = asyncHandler(async (req, res) => {
  const data = await listMyProjects(req.user, req.query);
  return sendSuccess(res, data);
});

export const getExploreProjects = asyncHandler(async (req, res) => {
  const data = await exploreProjects(req.user, req.query);
  return sendSuccess(res, data);
});

export const getInvitations = asyncHandler(async (req, res) => {
  const data = await listMyInvitations(req.user);
  return sendSuccess(res, data);
});

export const getMyTasks = asyncHandler(async (req, res) => {
  const data = await listMyAssignedTasks(req.user);
  return sendSuccess(res, data);
});

export const postProject = asyncHandler(async (req, res) => {
  const data = await createProject(req.user, req.body);
  return sendSuccess(res, data, 201);
});

export const getProjectById = asyncHandler(async (req, res) => {
  const data = await getProjectDetail(req.user, req.params.id);
  return sendSuccess(res, data);
});

export const patchProject = asyncHandler(async (req, res) => {
  const data = await updateProject(req.user, req.params.id, req.body);
  return sendSuccess(res, data);
});

export const postProjectStatus = asyncHandler(async (req, res) => {
  const data = await updateProjectStatus(req.user, req.params.id, req.body);
  return sendSuccess(res, data);
});

export const postProjectTransfer = asyncHandler(async (req, res) => {
  const data = await transferProjectOwnership(req.user, req.params.id, req.body);
  return sendSuccess(res, data);
});

export const postLeaveProject = asyncHandler(async (req, res) => {
  const data = await leaveProject(req.user, req.params.id);
  return sendSuccess(res, data);
});

export const deleteProjectMember = asyncHandler(async (req, res) => {
  const data = await removeProjectMember(
    req.user,
    req.params.id,
    req.params.userId,
  );
  return sendSuccess(res, data);
});

export const removeProject = asyncHandler(async (req, res) => {
  const data = await deleteProject(req.user, req.params.id, req.body);
  return sendSuccess(res, data);
});

export const postJoinRequest = asyncHandler(async (req, res) => {
  const data = await createJoinRequest(req.user, req.params.id, req.body);
  return sendSuccess(res, data, 201);
});

export const postProjectInvite = asyncHandler(async (req, res) => {
  const data = await createProjectInvite(req.user, req.params.id, req.body);
  return sendSuccess(res, data, 201);
});

export const getProjectPending = asyncHandler(async (req, res) => {
  const data = await listProjectPending(req.user, req.params.id);
  return sendSuccess(res, data);
});

export const postAcceptInvite = asyncHandler(async (req, res) => {
  const data = await acceptProjectInvite(req.user, req.params.inviteId);
  return sendSuccess(res, data);
});

export const postDeclineInvite = asyncHandler(async (req, res) => {
  const data = await declineProjectInvite(req.user, req.params.inviteId);
  return sendSuccess(res, data);
});

export const postCancelInvite = asyncHandler(async (req, res) => {
  const data = await cancelProjectInvite(req.user, req.params.inviteId);
  return sendSuccess(res, data);
});

export const postTask = asyncHandler(async (req, res) => {
  const data = await createTask(req.user, req.params.id, req.body);
  return sendSuccess(res, data, 201);
});

export const patchTask = asyncHandler(async (req, res) => {
  const data = await updateTask(
    req.user,
    req.params.id,
    req.params.taskId,
    req.body,
  );
  return sendSuccess(res, data);
});

export const postMoveTask = asyncHandler(async (req, res) => {
  const data = await moveTask(
    req.user,
    req.params.id,
    req.params.taskId,
    req.body,
  );
  return sendSuccess(res, data);
});

export const removeTask = asyncHandler(async (req, res) => {
  const data = await deleteTask(req.user, req.params.id, req.params.taskId);
  return sendSuccess(res, data);
});
