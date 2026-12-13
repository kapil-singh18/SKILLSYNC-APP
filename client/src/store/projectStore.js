import { create } from 'zustand';
import {
  acceptProjectInviteApi,
  cancelProjectInviteApi,
  createJoinRequestApi,
  createProjectApi,
  createProjectInviteApi,
  createTaskApi,
  declineProjectInviteApi,
  deleteProjectApi,
  deleteTaskApi,
  exploreProjectsApi,
  getProjectDetailApi,
  getProjectPendingApi,
  leaveProjectApi,
  listInvitationsApi,
  listMyProjectsApi,
  listMyTasksApi,
  moveTaskApi,
  removeProjectMemberApi,
  transferProjectOwnershipApi,
  updateProjectApi,
  updateProjectStatusApi,
  updateTaskApi,
} from '../api/projects';
import { emitWithAck, getSocket } from '../lib/socket';
import { useAuthStore } from './authStore';

function upsertTaskIdempotent(tasks = [], incoming) {
  if (!incoming?.id) return tasks;
  const idx = tasks.findIndex((t) => t.id === incoming.id);
  if (idx === -1) {
    return [...tasks, incoming];
  }
  const existing = tasks[idx];
  if ((incoming.version ?? 0) < (existing.version ?? 0)) {
    return tasks;
  }
  const next = [...tasks];
  next[idx] = incoming;
  return next;
}

function applyRebalancedPositions(tasks = [], rebalancedPositions = []) {
  if (!Array.isArray(rebalancedPositions) || rebalancedPositions.length === 0) {
    return tasks;
  }
  const posMap = new Map(rebalancedPositions.map((r) => [r.id, r.position]));
  return tasks.map((t) =>
    posMap.has(t.id) ? { ...t, position: posMap.get(t.id) } : t,
  );
}

let boundSocket = null;
let socketHandlers = null;
let joinedProjectId = null;

const INITIAL_STATE = {
  myProjects: [],
  myProjectsStatus: 'idle',
  myProjectsFilter: 'active',

  exploreItems: [],
  explorePagination: { page: 1, limit: 12, total: 0, totalPages: 1 },
  exploreStatus: 'idle',

  invitations: [],
  sentRequests: [],
  invitationsStatus: 'idle',

  activeProject: null,
  activeProjectTasks: [],
  activeProjectStatus: 'idle',
  activeProjectError: null,
  activeRemovedReason: null,
  activePending: { requests: [], invites: [] },
  activePendingStatus: 'idle',

  myTasks: [],
  myTasksStatus: 'idle',
};

export const useProjectStore = create((set, get) => ({
  ...INITIAL_STATE,

  setMyProjectsFilter: (myProjectsFilter) => set({ myProjectsFilter }),

  fetchMyProjects: async (status = get().myProjectsFilter) => {
    set((s) => ({
      myProjectsFilter: status,
      myProjectsStatus: s.myProjectsStatus === 'idle' ? 'loading' : s.myProjectsStatus,
    }));
    try {
      const data = await listMyProjectsApi({ status });
      set({
        myProjects: data.projects || [],
        myProjectsStatus: 'ready',
      });
      return data.projects || [];
    } catch (err) {
      set({ myProjectsStatus: 'error' });
      throw err;
    }
  },

  fetchExploreProjects: async (params = {}) => {
    set((s) => ({
      exploreStatus: s.exploreStatus === 'idle' ? 'loading' : 'refreshing',
    }));
    try {
      const data = await exploreProjectsApi(params);
      set({
        exploreItems: data.items || [],
        explorePagination: data.pagination || {
          page: 1,
          limit: 12,
          total: 0,
          totalPages: 1,
        },
        exploreStatus: 'ready',
      });
      return data;
    } catch (err) {
      set({ exploreStatus: 'error' });
      throw err;
    }
  },

  fetchInvitations: async () => {
    set((s) => ({
      invitationsStatus:
        s.invitationsStatus === 'idle' ? 'loading' : s.invitationsStatus,
    }));
    try {
      const data = await listInvitationsApi();
      set({
        invitations: data.invitations || [],
        sentRequests: data.requests || [],
        invitationsStatus: 'ready',
      });
      return data;
    } catch (err) {
      set({ invitationsStatus: 'error' });
      throw err;
    }
  },

  fetchMyTasks: async () => {
    set((s) => ({
      myTasksStatus: s.myTasksStatus === 'idle' ? 'loading' : s.myTasksStatus,
    }));
    try {
      const data = await listMyTasksApi();
      set({
        myTasks: data.tasks || [],
        myTasksStatus: 'ready',
      });
      return data.tasks || [];
    } catch {
      set({ myTasksStatus: 'error' });
      return [];
    }
  },

  createProject: async (payload) => {
    const data = await createProjectApi(payload);
    const created = data.project;
    if (created) {
      set((s) => ({
        myProjects: [
          {
            ...created,
            ownerId: created.owner,
            taskStats: { total: 0, done: 0 },
          },
          ...s.myProjects.filter((p) => p.id !== created.id),
        ],
      }));
    }
    return created;
  },

  fetchProjectDetail: async (projectId, { silent = false } = {}) => {
    if (!silent) {
      set({
        activeProjectStatus: 'loading',
        activeProjectError: null,
        activeRemovedReason: null,
      });
    }
    try {
      const data = await getProjectDetailApi(projectId);
      set({
        activeProject: data.project,
        activeProjectTasks: Array.isArray(data.tasks) ? data.tasks : [],
        activeProjectStatus: 'ready',
        activeProjectError: null,
      });
      return data;
    } catch (err) {
      set({
        activeProject: null,
        activeProjectTasks: [],
        activeProjectStatus: err?.statusCode === 404 ? 'not_found' : 'error',
        activeProjectError: err?.message || 'Unable to load project.',
      });
      throw err;
    }
  },

  fetchProjectPending: async (projectId) => {
    set((s) => ({
      activePendingStatus:
        s.activePendingStatus === 'idle' ? 'loading' : s.activePendingStatus,
    }));
    try {
      const data = await getProjectPendingApi(projectId);
      set({
        activePending: {
          requests: data.requests || [],
          invites: data.invites || [],
        },
        activePendingStatus: 'ready',
      });
      return data;
    } catch (err) {
      set({ activePendingStatus: 'error' });
      throw err;
    }
  },

  updateProject: async (projectId, payload) => {
    const data = await updateProjectApi(projectId, payload);
    if (data.project) {
      set((s) => ({
        activeProject:
          s.activeProject?.id === projectId ? data.project : s.activeProject,
        myProjects: s.myProjects.map((p) =>
          p.id === projectId ? { ...p, ...data.project } : p,
        ),
      }));
    }
    return data.project;
  },

  updateProjectStatus: async (projectId, status) => {
    const data = await updateProjectStatusApi(projectId, status);
    if (data.project) {
      set((s) => ({
        activeProject:
          s.activeProject?.id === projectId ? data.project : s.activeProject,
        myProjects: s.myProjects.map((p) =>
          p.id === projectId ? { ...p, ...data.project } : p,
        ),
      }));
    }
    return data.project;
  },

  transferOwnership: async (projectId, userId) => {
    const data = await transferProjectOwnershipApi(projectId, userId);
    if (data.project) {
      set((s) => ({
        activeProject:
          s.activeProject?.id === projectId ? data.project : s.activeProject,
      }));
    }
    return data.project;
  },

  leaveProject: async (projectId) => {
    const data = await leaveProjectApi(projectId);
    set((s) => ({
      myProjects: s.myProjects.filter((p) => p.id !== projectId),
      activeProject:
        s.activeProject?.id === projectId ? null : s.activeProject,
      activeProjectTasks:
        s.activeProject?.id === projectId ? [] : s.activeProjectTasks,
    }));
    return data;
  },

  removeMember: async (projectId, userId) => {
    const data = await removeProjectMemberApi(projectId, userId);
    set((s) => {
      if (s.activeProject?.id !== projectId) return {};
      const nextMembers = (s.activeProject.members || []).filter(
        (m) => m.user?.id !== userId,
      );
      return {
        activeProject: {
          ...s.activeProject,
          members: nextMembers,
          memberCount: nextMembers.length,
        },
      };
    });
    return data;
  },

  deleteProject: async (projectId, confirmTitle) => {
    const data = await deleteProjectApi(projectId, confirmTitle);
    set((s) => ({
      myProjects: s.myProjects.filter((p) => p.id !== projectId),
      activeProject:
        s.activeProject?.id === projectId ? null : s.activeProject,
      activeProjectTasks:
        s.activeProject?.id === projectId ? [] : s.activeProjectTasks,
    }));
    return data;
  },

  requestToJoin: async (projectId, message = '') => {
    const data = await createJoinRequestApi(projectId, message);
    set((s) => ({
      exploreItems: s.exploreItems.map((item) =>
        item.id === projectId
          ? { ...item, viewerRelationship: 'pending_request' }
          : item,
      ),
      activeProject:
        s.activeProject?.id === projectId && data.invite
          ? { ...s.activeProject, viewerInvite: data.invite }
          : s.activeProject,
    }));
    return data.invite;
  },

  inviteMember: async (projectId, { userId, message = '' }) => {
    const data = await createProjectInviteApi(projectId, { userId, message });
    if (data.invite && get().activeProject?.id === projectId) {
      set((s) => ({
        activePending: {
          ...s.activePending,
          invites: [data.invite, ...s.activePending.invites],
        },
      }));
    }
    return data.invite;
  },

  acceptInvite: async (inviteId) => {
    const data = await acceptProjectInviteApi(inviteId);
    set((s) => ({
      invitations: s.invitations.filter((inv) => inv.id !== inviteId),
      activePending: {
        requests: s.activePending.requests.filter((r) => r.id !== inviteId),
        invites: s.activePending.invites.filter((i) => i.id !== inviteId),
      },
    }));
    return data;
  },

  declineInvite: async (inviteId) => {
    const data = await declineProjectInviteApi(inviteId);
    set((s) => ({
      invitations: s.invitations.filter((inv) => inv.id !== inviteId),
      activePending: {
        requests: s.activePending.requests.filter((r) => r.id !== inviteId),
        invites: s.activePending.invites.filter((i) => i.id !== inviteId),
      },
    }));
    return data;
  },

  cancelInvite: async (inviteId) => {
    const data = await cancelProjectInviteApi(inviteId);
    set((s) => ({
      sentRequests: s.sentRequests.filter((r) => r.id !== inviteId),
      activePending: {
        requests: s.activePending.requests.filter((r) => r.id !== inviteId),
        invites: s.activePending.invites.filter((i) => i.id !== inviteId),
      },
    }));
    return data;
  },

  createTask: async (projectId, payload) => {
    const data = await createTaskApi(projectId, payload);
    if (data.task && get().activeProject?.id === projectId) {
      set((s) => ({
        activeProjectTasks: upsertTaskIdempotent(
          s.activeProjectTasks,
          data.task,
        ),
      }));
    }
    return data.task;
  },

  updateTask: async (projectId, taskId, payload) => {
    const data = await updateTaskApi(projectId, taskId, payload);
    if (data.task && get().activeProject?.id === projectId) {
      set((s) => ({
        activeProjectTasks: upsertTaskIdempotent(
          s.activeProjectTasks,
          data.task,
        ),
      }));
    }
    return data.task;
  },

  moveTaskOptimistic: async (
    projectId,
    taskId,
    { column, beforeTaskId = null, afterTaskId = null, optimisticPosition, version },
  ) => {
    const prevTasks = get().activeProjectTasks;
    const targetTask = prevTasks.find((t) => t.id === taskId);
    if (!targetTask) return null;

    // Apply optimistic update immediately
    if (get().activeProject?.id === projectId) {
      set((s) => ({
        activeProjectTasks: s.activeProjectTasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                column,
                position:
                  typeof optimisticPosition === 'number'
                    ? optimisticPosition
                    : t.position,
              }
            : t,
        ),
      }));
    }

    try {
      const data = await moveTaskApi(projectId, taskId, {
        column,
        beforeTaskId,
        afterTaskId,
        version,
      });

      if (get().activeProject?.id === projectId && data.task) {
        set((s) => {
          let next = applyRebalancedPositions(
            s.activeProjectTasks,
            data.rebalancedPositions,
          );
          next = upsertTaskIdempotent(next, data.task);
          return { activeProjectTasks: next };
        });
      }
      return data.task;
    } catch (err) {
      // Roll back optimistic move cleanly
      if (get().activeProject?.id === projectId) {
        if (err?.code === 'VERSION_CONFLICT') {
          await get()
            .fetchProjectDetail(projectId, { silent: true })
            .catch(() => set({ activeProjectTasks: prevTasks }));
        } else {
          set({ activeProjectTasks: prevTasks });
        }
      }
      throw err;
    }
  },

  deleteTask: async (projectId, taskId) => {
    const data = await deleteTaskApi(projectId, taskId);
    if (get().activeProject?.id === projectId) {
      set((s) => ({
        activeProjectTasks: s.activeProjectTasks.filter((t) => t.id !== taskId),
      }));
    }
    return data;
  },

  joinProjectChannel: async (projectId) => {
    joinedProjectId = projectId;
    get().initRealtime();
    const socket = getSocket();
    if (!socket?.connected) return;
    try {
      await emitWithAck('project:join', { projectId });
    } catch {
      // Non-members or offline sockets ignore silently
    }
  },

  leaveProjectChannel: async (projectId) => {
    if (joinedProjectId === projectId) {
      joinedProjectId = null;
    }
    const socket = getSocket();
    if (!socket?.connected) return;
    try {
      await emitWithAck('project:leave', { projectId });
    } catch {
      // Ignore cleanup errors
    }
  },

  initRealtime: () => {
    const socket = getSocket();
    if (!socket) return;
    if (boundSocket === socket && socketHandlers) return;

    if (boundSocket && socketHandlers) {
      for (const [ev, fn] of Object.entries(socketHandlers)) {
        boundSocket.off(ev, fn);
      }
    }

    const onConnect = () => {
      if (joinedProjectId && get().activeProject?.id === joinedProjectId) {
        emitWithAck('project:join', { projectId: joinedProjectId })
          .then(() =>
            get()
              .fetchProjectDetail(joinedProjectId, { silent: true })
              .catch(() => {}),
          )
          .catch(() => {});
      }
    };

    const onTaskCreated = (payload) => {
      if (!payload?.task || get().activeProject?.id !== payload.projectId) return;
      set((s) => ({
        activeProjectTasks: upsertTaskIdempotent(
          s.activeProjectTasks,
          payload.task,
        ),
      }));
    };

    const onTaskUpdated = (payload) => {
      if (!payload?.task || get().activeProject?.id !== payload.projectId) return;
      set((s) => ({
        activeProjectTasks: upsertTaskIdempotent(
          s.activeProjectTasks,
          payload.task,
        ),
      }));
    };

    const onTaskMoved = (payload) => {
      if (!payload?.task || get().activeProject?.id !== payload.projectId) return;
      set((s) => {
        let next = applyRebalancedPositions(
          s.activeProjectTasks,
          payload.rebalancedPositions,
        );
        next = upsertTaskIdempotent(next, payload.task);
        return { activeProjectTasks: next };
      });
    };

    const onTaskDeleted = (payload) => {
      if (!payload?.taskId || get().activeProject?.id !== payload.projectId) {
        return;
      }
      set((s) => ({
        activeProjectTasks: s.activeProjectTasks.filter(
          (t) => t.id !== payload.taskId,
        ),
      }));
    };

    const onProjectUpdated = (payload) => {
      if (!payload?.projectId) return;
      const pid = payload.projectId;
      const myUserId = useAuthStore.getState().user?.id;
      const active = get().activeProject;

      if (active?.id === pid) {
        if ((payload.version ?? 0) >= (active.version ?? 0)) {
          const ownerChanged = payload.owner && payload.owner !== active.owner;
          const nextMembers = ownerChanged
            ? (active.members || []).map((m) => ({
                ...m,
                role: m.user?.id === payload.owner ? 'owner' : 'member',
              }))
            : active.members;
          set({
            activeProject: {
              ...active,
              title: payload.title ?? active.title,
              description: payload.description ?? active.description,
              status: payload.status ?? active.status,
              visibility: payload.visibility ?? active.visibility,
              owner: payload.owner ?? active.owner,
              lookingFor: payload.lookingFor ?? active.lookingFor,
              maxMembers: payload.maxMembers ?? active.maxMembers,
              memberCount: payload.memberCount ?? active.memberCount,
              version: payload.version ?? active.version,
              completedAt:
                payload.completedAt !== undefined
                  ? payload.completedAt
                  : active.completedAt,
              updatedAt: payload.updatedAt ?? active.updatedAt,
              members: nextMembers,
              myRole:
                payload.owner === myUserId
                  ? 'owner'
                  : active.isMember
                    ? 'member'
                    : null,
            },
          });
        }
      }

      set((s) => ({
        myProjects: s.myProjects.map((p) =>
          p.id === pid
            ? {
                ...p,
                title: payload.title ?? p.title,
                status: payload.status ?? p.status,
                visibility: payload.visibility ?? p.visibility,
                memberCount: payload.memberCount ?? p.memberCount,
                maxMembers: payload.maxMembers ?? p.maxMembers,
                lookingFor: payload.lookingFor ?? p.lookingFor,
              }
            : p,
        ),
      }));
    };

    const onMemberJoined = (payload) => {
      if (!payload?.projectId || get().activeProject?.id !== payload.projectId) {
        return;
      }
      set((s) => {
        const current = s.activeProject;
        if (!current || !payload.member) return {};
        const exists = (current.members || []).some(
          (m) => m.user?.id === payload.member.user?.id,
        );
        const nextMembers = exists
          ? current.members
          : [...(current.members || []), payload.member];
        return {
          activeProject: {
            ...current,
            members: nextMembers,
            memberCount: payload.memberCount ?? nextMembers.length,
          },
        };
      });
      if (get().activeProject?.myRole === 'owner') {
        get().fetchProjectPending(payload.projectId).catch(() => {});
      }
    };

    const onMemberLeft = (payload) => {
      if (!payload?.projectId || get().activeProject?.id !== payload.projectId) {
        return;
      }
      set((s) => {
        const current = s.activeProject;
        if (!current) return {};
        const nextMembers = (current.members || []).filter(
          (m) => m.user?.id !== payload.userId,
        );
        return {
          activeProject: {
            ...current,
            members: nextMembers,
            memberCount: payload.memberCount ?? nextMembers.length,
          },
        };
      });
    };

    const onProjectRemoved = (payload) => {
      if (!payload?.projectId) return;
      const pid = payload.projectId;
      const reason = payload.reason || 'removed';

      if (reason === 'archived') {
        set((s) => ({
          myProjects: s.myProjects.map((p) =>
            p.id === pid ? { ...p, status: 'archived' } : p,
          ),
          activeProject:
            s.activeProject?.id === pid
              ? { ...s.activeProject, status: 'archived' }
              : s.activeProject,
          activeRemovedReason:
            s.activeProject?.id === pid ? 'archived' : s.activeRemovedReason,
        }));
        return;
      }

      if (joinedProjectId === pid) {
        joinedProjectId = null;
      }

      set((s) => ({
        myProjects: s.myProjects.filter((p) => p.id !== pid),
        activeRemovedReason:
          s.activeProject?.id === pid ? reason : s.activeRemovedReason,
      }));
    };

    socketHandlers = {
      connect: onConnect,
      'task:created': onTaskCreated,
      'task:updated': onTaskUpdated,
      'task:moved': onTaskMoved,
      'task:deleted': onTaskDeleted,
      'project:updated': onProjectUpdated,
      'member:joined': onMemberJoined,
      'member:left': onMemberLeft,
      'project:removed': onProjectRemoved,
    };

    boundSocket = socket;
    for (const [ev, fn] of Object.entries(socketHandlers)) {
      socket.on(ev, fn);
    }
  },

  teardownRealtime: () => {
    if (boundSocket && socketHandlers) {
      for (const [ev, fn] of Object.entries(socketHandlers)) {
        boundSocket.off(ev, fn);
      }
    }
    boundSocket = null;
    socketHandlers = null;
    joinedProjectId = null;
  },

  resetProjectState: () => {
    get().teardownRealtime();
    set({ ...INITIAL_STATE });
  },
}));
