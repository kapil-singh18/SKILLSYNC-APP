import { Router } from 'express';
import {
  PROJECT_MAX_DAILY_CREATE,
  PROJECT_READ_RATE_LIMIT,
} from '../config/projects.js';
import {
  deleteProjectMember,
  getExploreProjects,
  getInvitations,
  getMyProjects,
  getMyTasks,
  getProjectById,
  getProjectPending,
  patchProject,
  patchTask,
  postAcceptInvite,
  postCancelInvite,
  postDeclineInvite,
  postJoinRequest,
  postLeaveProject,
  postMoveTask,
  postProject,
  postProjectInvite,
  postProjectStatus,
  postProjectTransfer,
  postTask,
  removeProject,
  removeTask,
} from '../controllers/projectController.js';
import { protect, requireVerified } from '../middleware/auth.js';
import {
  createProjectDailyLimiter,
  createProjectReadLimiter,
} from '../middleware/rateLimiter.js';
import validate from '../middleware/validate.js';
import {
  createJoinRequestSchema,
  createProjectInviteSchema,
  createProjectSchema,
  createTaskSchema,
  deleteProjectSchema,
  exploreProjectsSchema,
  inviteIdParamSchema,
  listMyProjectsSchema,
  moveTaskSchema,
  projectIdParamSchema,
  projectMemberParamsSchema,
  taskParamsSchema,
  transferProjectSchema,
  updateProjectSchema,
  updateProjectStatusSchema,
  updateTaskSchema,
} from '../validators/projectValidator.js';

export function createProjectRoutes({
  projectDailyRateLimitMax = PROJECT_MAX_DAILY_CREATE,
} = {}) {
  const router = Router();
  const projectLimiter = createProjectReadLimiter(PROJECT_READ_RATE_LIMIT);
  const dailyCreateLimiter = createProjectDailyLimiter(projectDailyRateLimitMax);

  router.use(protect, requireVerified);

  // Static routes must precede /:id
  router.get('/mine', projectLimiter, validate(listMyProjectsSchema), getMyProjects);
  router.get(
    '/explore',
    projectLimiter,
    validate(exploreProjectsSchema),
    getExploreProjects,
  );
  router.get('/invitations', projectLimiter, getInvitations);
  router.get('/my-tasks', projectLimiter, getMyTasks);

  router.post(
    '/',
    dailyCreateLimiter,
    validate(createProjectSchema),
    postProject,
  );

  router.post(
    '/invites/:inviteId/accept',
    projectLimiter,
    validate(inviteIdParamSchema),
    postAcceptInvite,
  );
  router.post(
    '/invites/:inviteId/decline',
    projectLimiter,
    validate(inviteIdParamSchema),
    postDeclineInvite,
  );
  router.post(
    '/invites/:inviteId/cancel',
    projectLimiter,
    validate(inviteIdParamSchema),
    postCancelInvite,
  );

  router.get('/:id', projectLimiter, validate(projectIdParamSchema), getProjectById);
  router.patch('/:id', projectLimiter, validate(updateProjectSchema), patchProject);
  router.delete('/:id', projectLimiter, validate(deleteProjectSchema), removeProject);

  router.post(
    '/:id/status',
    projectLimiter,
    validate(updateProjectStatusSchema),
    postProjectStatus,
  );
  router.post(
    '/:id/transfer',
    projectLimiter,
    validate(transferProjectSchema),
    postProjectTransfer,
  );
  router.post(
    '/:id/leave',
    projectLimiter,
    validate(projectIdParamSchema),
    postLeaveProject,
  );
  router.delete(
    '/:id/members/:userId',
    projectLimiter,
    validate(projectMemberParamsSchema),
    deleteProjectMember,
  );

  router.post(
    '/:id/requests',
    projectLimiter,
    validate(createJoinRequestSchema),
    postJoinRequest,
  );
  router.post(
    '/:id/invites',
    projectLimiter,
    validate(createProjectInviteSchema),
    postProjectInvite,
  );
  router.get(
    '/:id/pending',
    projectLimiter,
    validate(projectIdParamSchema),
    getProjectPending,
  );

  // Nested task endpoints
  router.post('/:id/tasks', projectLimiter, validate(createTaskSchema), postTask);
  router.patch(
    '/:id/tasks/:taskId',
    projectLimiter,
    validate(updateTaskSchema),
    patchTask,
  );
  router.post(
    '/:id/tasks/:taskId/move',
    projectLimiter,
    validate(moveTaskSchema),
    postMoveTask,
  );
  router.delete(
    '/:id/tasks/:taskId',
    projectLimiter,
    validate(taskParamsSchema),
    removeTask,
  );

  return router;
}

export default createProjectRoutes;
