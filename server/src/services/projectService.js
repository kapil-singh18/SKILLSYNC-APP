import mongoose from 'mongoose';
import {
  EXPLORE_PROJECTS_DEFAULT_LIMIT,
  EXPLORE_PROJECTS_MAX_LIMIT,
  PROJECT_DECLINE_COOLDOWN_DAYS,
  PROJECT_MAX_ACTIVE_MEMBER,
  PROJECT_MAX_OWNED_ACTIVE,
  PROJECT_MAX_PENDING_REQUESTS_USER,
} from '../config/projects.js';
import Block from '../models/Block.js';
import Connection from '../models/Connection.js';
import Project from '../models/Project.js';
import ProjectInvite from '../models/ProjectInvite.js';
import Task from '../models/Task.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { escapeRegex, slugifySkill } from '../utils/sanitize.js';
import {
  emitToProject,
  emitToUser,
  forceLeaveProjectChannel,
  isUserOnline,
} from './chat/realtime.js';
import {
  createLinkedProjectRoom,
  syncLinkedRoomMemberAdded,
  syncLinkedRoomMemberRemoved,
  syncLinkedRoomMetadata,
  syncLinkedRoomOwnerTransferred,
  syncLinkedRoomStatus,
} from './chat/roomService.js';
import { notify } from './notifications/notify.js';
import {
  assertProjectActive,
  assertProjectMember,
  assertProjectOwner,
  computeSkillOverlap,
  formatProjectUser,
  formatTask,
  getBlockedPairKeysBetweenUsers,
  hasBlockWithAnyUser,
  isProjectMember,
  normalizeLookingForSkills,
  PROJECT_USER_PROJECTION,
  toIdString,
} from './projects/helpers.js';

function formatProjectSummary(project, viewerIdStr, taskStats = null) {
  const ownerId = toIdString(project.owner);
  const myMember = (project.members || []).find(
    (m) => toIdString(m.user) === viewerIdStr,
  );
  return {
    id: toIdString(project),
    title: project.title,
    description: project.description || '',
    status: project.status,
    visibility: project.visibility,
    owner:
      project.owner && project.owner.name
        ? formatProjectUser(project.owner)
        : ownerId,
    ownerId,
    memberCount: Array.isArray(project.members) ? project.members.length : 0,
    maxMembers: project.maxMembers,
    lookingFor: Array.isArray(project.lookingFor) ? [...project.lookingFor] : [],
    chatRoom: project.chatRoom ? toIdString(project.chatRoom) : null,
    taskCounter: project.taskCounter || 0,
    version: project.version || 1,
    completedAt: project.completedAt || null,
    myRole: myMember?.role || (ownerId === viewerIdStr ? 'owner' : 'member'),
    taskStats: taskStats || undefined,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

function formatProjectMemberDetail(project, viewerIdStr, blockedPairKeys = new Set()) {
  const ownerId = toIdString(project.owner);
  const viewerIsOwner = ownerId === viewerIdStr;

  const blockedMemberIds = new Set();
  if (viewerIsOwner && blockedPairKeys.size > 0) {
    for (const pairKey of blockedPairKeys) {
      const [a, b] = pairKey.split(':');
      if (a) blockedMemberIds.add(a);
      if (b) blockedMemberIds.add(b);
    }
  }

  const members = (project.members || [])
    .filter((m) => m.user)
    .map((m) => {
      const uid = toIdString(m.user);
      const userObj = formatProjectUser(m.user);
      return {
        user: {
          ...userObj,
          online: isUserOnline(uid),
        },
        role: m.role,
        joinedAt: m.joinedAt,
        ...(viewerIsOwner
          ? { hasBlockWarning: blockedMemberIds.has(uid) }
          : {}),
      };
    });

  return {
    id: toIdString(project),
    title: project.title,
    description: project.description || '',
    status: project.status,
    visibility: project.visibility,
    owner: ownerId,
    ownerUser:
      members.find((m) => m.user.id === ownerId)?.user ||
      (project.owner?.name ? formatProjectUser(project.owner) : null),
    members,
    memberCount: members.length,
    maxMembers: project.maxMembers,
    lookingFor: Array.isArray(project.lookingFor) ? [...project.lookingFor] : [],
    chatRoom: project.chatRoom ? toIdString(project.chatRoom) : null,
    taskCounter: project.taskCounter || 0,
    version: project.version || 1,
    completedAt: project.completedAt || null,
    myRole:
      members.find((m) => m.user.id === viewerIdStr)?.role ||
      (viewerIsOwner ? 'owner' : 'member'),
    isMember: true,
    ...(viewerIsOwner
      ? { hasBlockConflicts: blockedPairKeys.size > 0 }
      : {}),
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

function formatProjectPublicOverview(project, viewerInvite = null) {
  return {
    id: toIdString(project),
    title: project.title,
    description: project.description || '',
    status: project.status,
    visibility: project.visibility,
    owner: formatProjectUser(project.owner),
    ownerId: toIdString(project.owner),
    memberCount: Array.isArray(project.members) ? project.members.length : 0,
    maxMembers: project.maxMembers,
    lookingFor: Array.isArray(project.lookingFor) ? [...project.lookingFor] : [],
    isMember: false,
    myRole: null,
    viewerInvite: viewerInvite
      ? {
          id: toIdString(viewerInvite),
          kind: viewerInvite.kind,
          status: viewerInvite.status,
          createdAt: viewerInvite.createdAt,
        }
      : null,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

function formatProjectUpdatePayload(project) {
  return {
    projectId: toIdString(project),
    title: project.title,
    description: project.description || '',
    status: project.status,
    visibility: project.visibility,
    owner: toIdString(project.owner),
    memberCount: Array.isArray(project.members) ? project.members.length : 0,
    maxMembers: project.maxMembers,
    lookingFor: Array.isArray(project.lookingFor) ? [...project.lookingFor] : [],
    version: project.version,
    completedAt: project.completedAt || null,
    updatedAt: project.updatedAt,
  };
}

async function loadPopulatedMemberProject(projectId) {
  return Project.findById(projectId)
    .populate('members.user', PROJECT_USER_PROJECTION)
    .populate('owner', PROJECT_USER_PROJECTION)
    .lean();
}

export async function createProject(
  user,
  {
    title,
    description = '',
    visibility = 'private',
    lookingFor = [],
    maxMembers = 8,
  },
) {
  const userId = user._id;

  const [ownedActiveCount, memberActiveCount] = await Promise.all([
    Project.countDocuments({
      owner: userId,
      status: 'active',
    }),
    Project.countDocuments({
      'members.user': userId,
      status: 'active',
    }),
  ]);

  if (ownedActiveCount >= PROJECT_MAX_OWNED_ACTIVE) {
    throw new AppError(
      `You can own at most ${PROJECT_MAX_OWNED_ACTIVE} active projects.`,
      429,
      'PROJECT_OWNERSHIP_LIMIT',
    );
  }

  if (memberActiveCount >= PROJECT_MAX_ACTIVE_MEMBER) {
    throw new AppError(
      `You can belong to at most ${PROJECT_MAX_ACTIVE_MEMBER} active projects.`,
      429,
      'PROJECT_MEMBERSHIP_LIMIT',
    );
  }

  const cleanLookingFor = normalizeLookingForSkills(lookingFor);
  const now = new Date();

  const project = await Project.create({
    title,
    description,
    status: 'active',
    visibility,
    owner: userId,
    members: [
      {
        user: userId,
        role: 'owner',
        joinedAt: now,
      },
    ],
    lookingFor: cleanLookingFor,
    maxMembers,
    chatRoom: null,
    taskCounter: 0,
    version: 1,
  });

  try {
    const room = await createLinkedProjectRoom({
      projectId: project._id,
      title,
      ownerId: userId,
      maxMembers,
    });
    project.chatRoom = room._id;
    await project.save();
  } catch (err) {
    await Project.deleteOne({ _id: project._id }).catch(() => {});
    throw err;
  }

  const populated = await loadPopulatedMemberProject(project._id);
  return {
    project: formatProjectMemberDetail(populated, userId.toString()),
  };
}

export async function listMyProjects(user, { status = 'active' } = {}) {
  const viewerIdStr = user._id.toString();
  const filter = {
    'members.user': user._id,
    ...(status !== 'all' ? { status } : {}),
  };

  const projects = await Project.find(filter)
    .sort({ updatedAt: -1 })
    .populate('owner', PROJECT_USER_PROJECTION)
    .lean();

  const projectIds = projects.map((p) => p._id);
  const statsMap = new Map();

  if (projectIds.length > 0) {
    const agg = await Task.aggregate([
      { $match: { project: { $in: projectIds } } },
      {
        $group: {
          _id: '$project',
          total: { $sum: 1 },
          done: {
            $sum: { $cond: [{ $eq: ['$column', 'done'] }, 1, 0] },
          },
        },
      },
    ]);
    for (const row of agg) {
      statsMap.set(row._id.toString(), {
        total: row.total,
        done: row.done,
      });
    }
  }

  return {
    projects: projects.map((p) =>
      formatProjectSummary(
        p,
        viewerIdStr,
        statsMap.get(p._id.toString()) || { total: 0, done: 0 },
      ),
    ),
  };
}

export async function exploreProjects(
  viewer,
  {
    q = '',
    skill = '',
    page = 1,
    limit = EXPLORE_PROJECTS_DEFAULT_LIMIT,
  } = {},
) {
  const viewerIdStr = viewer._id.toString();
  const safeLimit = Math.min(
    EXPLORE_PROJECTS_MAX_LIMIT,
    Math.max(1, Number(limit) || EXPLORE_PROJECTS_DEFAULT_LIMIT),
  );

  const blocks = await Block.find({
    $or: [{ blocker: viewer._id }, { blocked: viewer._id }],
  })
    .select('blocker blocked')
    .lean();

  const blockedUserIds = blocks.map((b) =>
    b.blocker.toString() === viewerIdStr ? b.blocked : b.blocker,
  );

  const filter = {
    visibility: 'public',
    status: 'active',
    'members.user': { $ne: viewer._id },
    $expr: { $lt: [{ $size: '$members' }, '$maxMembers'] },
    ...(blockedUserIds.length > 0
      ? { owner: { $nin: blockedUserIds } }
      : {}),
  };

  const trimmedQ = String(q || '').trim();
  if (trimmedQ) {
    const regex = new RegExp(escapeRegex(trimmedQ), 'i');
    filter.$or = [
      { title: regex },
      { description: regex },
      { lookingFor: regex },
    ];
  }

  const candidates = await Project.find(filter)
    .sort({ updatedAt: -1 })
    .limit(500)
    .populate('owner', PROJECT_USER_PROJECTION)
    .lean();

  const targetSkillSlug = slugifySkill(skill);
  const targetSkillLower = String(skill || '').trim().toLowerCase();

  const filteredCandidates = targetSkillLower
    ? candidates.filter((p) =>
        (p.lookingFor || []).some((lf) => {
          const slug = slugifySkill(lf);
          return (
            (targetSkillSlug && slug === targetSkillSlug) ||
            lf.toLowerCase() === targetSkillLower
          );
        }),
      )
    : candidates;

  const scored = filteredCandidates.map((project) => {
    const skillOverlap = computeSkillOverlap(viewer, project.lookingFor);
    return {
      project,
      skillOverlap,
      overlapCount: skillOverlap.length,
      updatedMs: new Date(project.updatedAt || 0).getTime(),
    };
  });

  scored.sort((a, b) => {
    if (b.overlapCount !== a.overlapCount) {
      return b.overlapCount - a.overlapCount;
    }
    return b.updatedMs - a.updatedMs;
  });

  const total = scored.length;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * safeLimit;
  const pageItems = scored.slice(start, start + safeLimit);

  const pageProjectIds = pageItems.map((entry) => entry.project._id);
  const inviteByProject = new Map();

  if (pageProjectIds.length > 0) {
    const invites = await ProjectInvite.find({
      project: { $in: pageProjectIds },
      user: viewer._id,
      status: { $in: ['pending', 'declined'] },
    })
      .sort({ updatedAt: -1 })
      .lean();

    for (const inv of invites) {
      const pid = inv.project.toString();
      if (!inviteByProject.has(pid) || inv.status === 'pending') {
        inviteByProject.set(pid, inv);
      }
    }
  }

  const cooldownMs = PROJECT_DECLINE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
  const nowMs = Date.now();

  return {
    items: pageItems.map(({ project, skillOverlap }) => {
      const inv = inviteByProject.get(project._id.toString());
      let viewerRelationship = 'none';
      let cooldownUntil = null;
      if (inv?.status === 'pending') {
        viewerRelationship =
          inv.kind === 'invite' ? 'pending_invite' : 'pending_request';
      } else if (inv?.status === 'declined' && inv.kind === 'request' && inv.declinedAt) {
        const untilMs = new Date(inv.declinedAt).getTime() + cooldownMs;
        if (untilMs > nowMs) {
          viewerRelationship = 'cooldown';
          cooldownUntil = new Date(untilMs).toISOString();
        }
      }

      return {
        id: project._id.toString(),
        title: project.title,
        description: project.description || '',
        status: project.status,
        visibility: 'public',
        owner: formatProjectUser(project.owner),
        memberCount: Array.isArray(project.members) ? project.members.length : 0,
        maxMembers: project.maxMembers,
        lookingFor: Array.isArray(project.lookingFor)
          ? [...project.lookingFor]
          : [],
        skillOverlap,
        viewerRelationship,
        ...(cooldownUntil ? { cooldownUntil } : {}),
        updatedAt: project.updatedAt,
      };
    }),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages,
    },
  };
}

export async function getProjectDetail(viewer, projectId) {
  const viewerIdStr = viewer._id.toString();
  const project = await loadPopulatedMemberProject(projectId);

  if (!project) {
    throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND');
  }

  if (isProjectMember(project, viewerIdStr)) {
    const memberIds = (project.members || []).map((m) => toIdString(m.user));
    const viewerIsOwner = toIdString(project.owner) === viewerIdStr;

    const [tasks, blockedPairs] = await Promise.all([
      Task.find({ project: project._id })
        .sort({ column: 1, position: 1, number: 1 })
        .populate('assignee', PROJECT_USER_PROJECTION)
        .populate('createdBy', PROJECT_USER_PROJECTION)
        .lean(),
      viewerIsOwner
        ? getBlockedPairKeysBetweenUsers(memberIds)
        : Promise.resolve(new Set()),
    ]);

    return {
      project: formatProjectMemberDetail(project, viewerIdStr, blockedPairs),
      tasks: tasks.map(formatTask),
    };
  }

  const ownerBlocked = await hasBlockWithAnyUser(viewerIdStr, [project.owner]);
  if (ownerBlocked) {
    throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND');
  }

  const pendingInvite = await ProjectInvite.findOne({
    project: project._id,
    user: viewer._id,
    status: 'pending',
  }).lean();

  if (project.visibility === 'private') {
    if (!pendingInvite || pendingInvite.kind !== 'invite') {
      throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND');
    }
  }

  return {
    project: formatProjectPublicOverview(project, pendingInvite),
    tasks: null,
  };
}

export async function updateProject(user, projectId, updates) {
  const userIdStr = user._id.toString();
  const project = await Project.findById(projectId);
  assertProjectOwner(project, userIdStr);
  assertProjectActive(project);

  if (project.version !== updates.version) {
    const latestPopulated = await loadPopulatedMemberProject(project._id);
    throw new AppError(
      'This project was updated by someone else. Please reload and try again.',
      409,
      'VERSION_CONFLICT',
      {
        latest: formatProjectMemberDetail(latestPopulated, userIdStr),
      },
    );
  }

  if (
    updates.maxMembers !== undefined &&
    updates.maxMembers < project.members.length
  ) {
    throw new AppError(
      `Maximum members cannot be lower than the current member count (${project.members.length}).`,
      422,
      'MAX_MEMBERS_TOO_LOW',
    );
  }

  const set = {};
  if (updates.title !== undefined) set.title = updates.title;
  if (updates.description !== undefined) set.description = updates.description;
  if (updates.visibility !== undefined) set.visibility = updates.visibility;
  if (updates.lookingFor !== undefined) {
    set.lookingFor = normalizeLookingForSkills(updates.lookingFor);
  }
  if (updates.maxMembers !== undefined) set.maxMembers = updates.maxMembers;

  const updated = await Project.findOneAndUpdate(
    { _id: project._id, version: updates.version, status: 'active' },
    { $set: set, $inc: { version: 1 } },
    { returnDocument: 'after' },
  );

  if (!updated) {
    const latestPopulated = await loadPopulatedMemberProject(project._id);
    throw new AppError(
      'This project was updated concurrently. Please reload and try again.',
      409,
      'VERSION_CONFLICT',
      {
        latest: formatProjectMemberDetail(latestPopulated, userIdStr),
      },
    );
  }

  if (updated.chatRoom && (set.title !== undefined || set.maxMembers !== undefined)) {
    await syncLinkedRoomMetadata(updated.chatRoom, {
      title: set.title,
      maxMembers: set.maxMembers,
    });
  }

  const populated = await loadPopulatedMemberProject(updated._id);
  const blockedPairs = await getBlockedPairKeysBetweenUsers(
    (populated.members || []).map((m) => toIdString(m.user)),
  );

  emitToProject(updated._id, 'project:updated', formatProjectUpdatePayload(updated));

  return {
    project: formatProjectMemberDetail(populated, userIdStr, blockedPairs),
  };
}

export async function updateProjectStatus(user, projectId, { status }) {
  const userIdStr = user._id.toString();
  const project = await Project.findById(projectId);
  assertProjectOwner(project, userIdStr);

  if (project.status === status) {
    const populated = await loadPopulatedMemberProject(project._id);
    return {
      project: formatProjectMemberDetail(populated, userIdStr),
    };
  }

  const prevStatus = project.status;
  const now = new Date();

  if (status === 'active') {
    const [ownedActiveCount, memberActiveCount] = await Promise.all([
      Project.countDocuments({
        owner: user._id,
        status: 'active',
        _id: { $ne: project._id },
      }),
      Project.countDocuments({
        'members.user': user._id,
        status: 'active',
        _id: { $ne: project._id },
      }),
    ]);

    if (ownedActiveCount >= PROJECT_MAX_OWNED_ACTIVE) {
      throw new AppError(
        `You already own ${PROJECT_MAX_OWNED_ACTIVE} active projects.`,
        429,
        'PROJECT_OWNERSHIP_LIMIT',
      );
    }

    if (memberActiveCount >= PROJECT_MAX_ACTIVE_MEMBER) {
      throw new AppError(
        `You already belong to ${PROJECT_MAX_ACTIVE_MEMBER} active projects.`,
        429,
        'PROJECT_MEMBERSHIP_LIMIT',
      );
    }

    project.status = 'active';
    project.completedAt = null;
    project.version += 1;
    await project.save();

    if (prevStatus === 'archived' && project.chatRoom) {
      await syncLinkedRoomStatus(project.chatRoom, 'active');
    }
  } else if (status === 'completed') {
    if (prevStatus === 'archived') {
      throw new AppError(
        'Restore an archived project to active before marking it completed.',
        422,
        'INVALID_STATUS_TRANSITION',
      );
    }
    project.status = 'completed';
    project.completedAt = now;
    project.version += 1;
    await project.save();
  } else if (status === 'archived') {
    project.status = 'archived';
    project.completedAt = null;
    project.version += 1;
    await project.save();

    await ProjectInvite.updateMany(
      { project: project._id, status: 'pending' },
      { $set: { status: 'cancelled', respondedAt: now } },
    );

    if (project.chatRoom) {
      await syncLinkedRoomStatus(project.chatRoom, 'archived');
    }

    emitToProject(project._id, 'project:removed', {
      projectId: project._id.toString(),
      reason: 'archived',
    });
  }

  emitToProject(project._id, 'project:updated', formatProjectUpdatePayload(project));

  const populated = await loadPopulatedMemberProject(project._id);
  const blockedPairs = await getBlockedPairKeysBetweenUsers(
    (populated.members || []).map((m) => toIdString(m.user)),
  );

  return {
    project: formatProjectMemberDetail(populated, userIdStr, blockedPairs),
  };
}

export async function transferProjectOwnership(user, projectId, { userId: targetUserId }) {
  const userIdStr = user._id.toString();
  const project = await Project.findById(projectId);
  assertProjectOwner(project, userIdStr);
  assertProjectActive(project);

  if (targetUserId === userIdStr) {
    throw new AppError(
      'You already own this project.',
      422,
      'CANNOT_TRANSFER_SELF',
    );
  }

  const targetMember = project.members.find(
    (m) => m.user.toString() === targetUserId,
  );
  if (!targetMember) {
    throw new AppError(
      'Target user must already be a member of the project.',
      422,
      'TARGET_NOT_MEMBER',
    );
  }

  const targetUser = await User.findById(targetUserId)
    .select('isActive emailVerified role')
    .lean();
  if (!targetUser || !targetUser.isActive || !targetUser.emailVerified || targetUser.role === 'admin') {
    throw new AppError('Target user is unavailable.', 404, 'USER_NOT_FOUND');
  }

  const [targetOwnedCount, targetMemberActiveCount] = await Promise.all([
    Project.countDocuments({
      owner: targetUserId,
      status: 'active',
    }),
    Project.countDocuments({
      'members.user': targetUserId,
      status: 'active',
      _id: { $ne: project._id },
    }),
  ]);

  if (targetOwnedCount >= PROJECT_MAX_OWNED_ACTIVE) {
    throw new AppError(
      `Target member already owns the maximum of ${PROJECT_MAX_OWNED_ACTIVE} active projects.`,
      429,
      'TARGET_OWNERSHIP_LIMIT',
    );
  }

  if (targetMemberActiveCount >= PROJECT_MAX_ACTIVE_MEMBER) {
    throw new AppError(
      `Target member has reached the maximum of ${PROJECT_MAX_ACTIVE_MEMBER} active projects.`,
      429,
      'PROJECT_MEMBERSHIP_LIMIT',
    );
  }

  project.owner = new mongoose.Types.ObjectId(targetUserId);
  for (const m of project.members) {
    m.role = m.user.toString() === targetUserId ? 'owner' : 'member';
  }
  project.version += 1;
  await project.save();

  if (project.chatRoom) {
    await syncLinkedRoomOwnerTransferred(project.chatRoom, targetUserId);
  }

  emitToProject(project._id, 'project:updated', formatProjectUpdatePayload(project));

  const populated = await loadPopulatedMemberProject(project._id);
  return {
    project: formatProjectMemberDetail(populated, userIdStr),
  };
}

async function unassignOpenTasksForMember(projectId, memberId) {
  const openTasks = await Task.find({
    project: projectId,
    assignee: memberId,
    column: { $ne: 'done' },
  }).lean();

  if (openTasks.length === 0) return;

  await Task.updateMany(
    {
      _id: { $in: openTasks.map((t) => t._id) },
    },
    {
      $set: { assignee: null },
      $inc: { version: 1 },
    },
  );

  const refreshedTasks = await Task.find({
    _id: { $in: openTasks.map((t) => t._id) },
  })
    .populate('assignee', PROJECT_USER_PROJECTION)
    .populate('createdBy', PROJECT_USER_PROJECTION)
    .lean();

  for (const t of refreshedTasks) {
    emitToProject(projectId, 'task:updated', {
      projectId: projectId.toString(),
      task: formatTask(t),
    });
  }
}

export async function leaveProject(user, projectId) {
  const userIdStr = user._id.toString();
  const project = await Project.findById(projectId);
  assertProjectMember(project, userIdStr);

  if (project.owner.toString() === userIdStr) {
    throw new AppError(
      'Transfer project ownership to another member before leaving, or archive/delete the project.',
      409,
      'OWNER_MUST_TRANSFER',
    );
  }

  await unassignOpenTasksForMember(project._id, user._id);

  project.members = project.members.filter((m) => m.user.toString() !== userIdStr);
  project.version += 1;
  await project.save();

  if (project.chatRoom) {
    await syncLinkedRoomMemberRemoved(project.chatRoom, user._id, 'left');
  }

  emitToUser(userIdStr, 'project:removed', {
    projectId: project._id.toString(),
    reason: 'left',
  });
  await forceLeaveProjectChannel(project._id, [userIdStr]);
  emitToProject(project._id, 'member:left', {
    projectId: project._id.toString(),
    userId: userIdStr,
    reason: 'left',
    memberCount: project.members.length,
  });

  return {
    left: true,
    projectId: project._id.toString(),
  };
}

export async function removeProjectMember(user, projectId, targetUserId) {
  const userIdStr = user._id.toString();
  const project = await Project.findById(projectId);
  assertProjectOwner(project, userIdStr);
  assertProjectActive(project);

  if (targetUserId === userIdStr) {
    throw new AppError(
      'You cannot remove yourself from a project you own.',
      422,
      'CANNOT_REMOVE_SELF',
    );
  }

  const exists = project.members.some((m) => m.user.toString() === targetUserId);
  if (!exists) {
    throw new AppError(
      'Member not found in this project.',
      404,
      'MEMBER_NOT_FOUND',
    );
  }

  await unassignOpenTasksForMember(project._id, targetUserId);

  project.members = project.members.filter(
    (m) => m.user.toString() !== targetUserId,
  );
  project.version += 1;
  await project.save();

  if (project.chatRoom) {
    await syncLinkedRoomMemberRemoved(project.chatRoom, targetUserId, 'removed');
  }

  emitToUser(targetUserId, 'project:removed', {
    projectId: project._id.toString(),
    reason: 'removed',
  });
  await forceLeaveProjectChannel(project._id, [targetUserId]);
  emitToProject(project._id, 'member:left', {
    projectId: project._id.toString(),
    userId: targetUserId,
    reason: 'removed',
    memberCount: project.members.length,
  });

  await notify({
    type: 'project_member_removed',
    userId: targetUserId,
    actor: user._id,
    data: {
      projectId: project._id.toString(),
      projectTitle: project.title,
    },
  });

  return {
    removed: true,
    projectId: project._id.toString(),
    userId: targetUserId,
  };
}

export async function deleteProject(user, projectId, { confirmTitle }) {
  const userIdStr = user._id.toString();
  const project = await Project.findById(projectId);
  assertProjectOwner(project, userIdStr);

  if (confirmTitle.trim() !== project.title.trim()) {
    throw new AppError(
      'Confirmation title does not match the project title.',
      422,
      'TITLE_CONFIRMATION_MISMATCH',
    );
  }

  const memberIds = (project.members || []).map((m) => m.user.toString());
  const chatRoomId = project.chatRoom;

  await Promise.all([
    Task.deleteMany({ project: project._id }),
    ProjectInvite.deleteMany({ project: project._id }),
    Project.deleteOne({ _id: project._id }),
  ]);

  if (chatRoomId) {
    await syncLinkedRoomStatus(chatRoomId, 'archived');
  }

  for (const uid of memberIds) {
    emitToUser(uid, 'project:removed', {
      projectId: project._id.toString(),
      reason: 'deleted',
    });
  }
  emitToProject(project._id, 'project:removed', {
    projectId: project._id.toString(),
    reason: 'deleted',
  });
  await forceLeaveProjectChannel(project._id, memberIds);

  return {
    deleted: true,
    projectId: project._id.toString(),
  };
}

// --- Invitations & Join Requests ---

export async function createJoinRequest(user, projectId, { message = '' } = {}) {
  const userIdStr = user._id.toString();
  const project = await Project.findById(projectId).lean();

  if (!project) {
    throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND');
  }

  if (project.visibility !== 'public') {
    throw new AppError(
      'You can only request to join public projects.',
      403,
      'PROJECT_PRIVATE',
    );
  }

  if (project.status !== 'active') {
    throw new AppError(
      'This project is no longer accepting new members.',
      409,
      'PROJECT_NOT_ACTIVE',
    );
  }

  if (isProjectMember(project, userIdStr)) {
    throw new AppError(
      'You are already a member of this project.',
      409,
      'ALREADY_MEMBER',
    );
  }

  if ((project.members || []).length >= project.maxMembers) {
    throw new AppError(
      'This project team is already full.',
      409,
      'PROJECT_FULL',
    );
  }

  const blocked = await hasBlockWithAnyUser(
    userIdStr,
    (project.members || []).map((m) => m.user),
  );
  if (blocked) {
    throw new AppError(
      'You cannot request to join this project.',
      403,
      'USER_BLOCKED',
    );
  }

  const [pendingUserRequests, activeMemberCount, existingPending, lastDeclined] =
    await Promise.all([
      ProjectInvite.countDocuments({
        user: user._id,
        kind: 'request',
        status: 'pending',
      }),
      Project.countDocuments({
        'members.user': user._id,
        status: 'active',
      }),
      ProjectInvite.findOne({
        project: project._id,
        user: user._id,
        status: 'pending',
      }).lean(),
      ProjectInvite.findOne({
        project: project._id,
        user: user._id,
        kind: 'request',
        status: 'declined',
      })
        .sort({ declinedAt: -1 })
        .lean(),
    ]);

  if (existingPending) {
    throw new AppError(
      existingPending.kind === 'invite'
        ? 'You already have a pending invitation to this project.'
        : 'You already have a pending join request for this project.',
      409,
      'REQUEST_ALREADY_EXISTS',
    );
  }

  if (activeMemberCount >= PROJECT_MAX_ACTIVE_MEMBER) {
    throw new AppError(
      `You can belong to at most ${PROJECT_MAX_ACTIVE_MEMBER} active projects.`,
      429,
      'PROJECT_MEMBERSHIP_LIMIT',
    );
  }

  if (pendingUserRequests >= PROJECT_MAX_PENDING_REQUESTS_USER) {
    throw new AppError(
      `You can have at most ${PROJECT_MAX_PENDING_REQUESTS_USER} pending join requests at a time.`,
      429,
      'PENDING_REQUEST_LIMIT',
    );
  }

  if (lastDeclined?.declinedAt) {
    const cooldownEnd = new Date(
      new Date(lastDeclined.declinedAt).getTime() +
        PROJECT_DECLINE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000,
    );
    if (cooldownEnd.getTime() > Date.now()) {
      throw new AppError(
        `Please wait until ${cooldownEnd.toISOString().slice(0, 10)} before requesting to join this project again.`,
        429,
        'REQUEST_COOLDOWN',
        { retryAt: cooldownEnd.toISOString() },
      );
    }
  }

  const invite = await ProjectInvite.create({
    project: project._id,
    user: user._id,
    kind: 'request',
    invitedBy: null,
    message,
    status: 'pending',
  });

  await notify({
    type: 'project_join_request',
    userId: project.owner,
    actor: user._id,
    data: {
      projectId: project._id.toString(),
      projectTitle: project.title,
    },
  });

  return {
    invite: {
      id: invite._id.toString(),
      project: project._id.toString(),
      kind: invite.kind,
      status: invite.status,
      message: invite.message,
      createdAt: invite.createdAt,
    },
  };
}

export async function createProjectInvite(
  user,
  projectId,
  { userId: targetUserId, message = '' },
) {
  const userIdStr = user._id.toString();
  const project = await Project.findById(projectId).lean();
  assertProjectOwner(project, userIdStr);
  assertProjectActive(project);

  if (targetUserId === userIdStr) {
    throw new AppError(
      'You cannot invite yourself to your own project.',
      422,
      'CANNOT_INVITE_SELF',
    );
  }

  if ((project.members || []).length >= project.maxMembers) {
    throw new AppError(
      'This project team is already full.',
      409,
      'PROJECT_FULL',
    );
  }

  if (isProjectMember(project, targetUserId)) {
    throw new AppError(
      'That user is already a member of this project.',
      409,
      'ALREADY_MEMBER',
    );
  }

  const [targetUser, acceptedConnection, blocked, existingPending] =
    await Promise.all([
      User.findById(targetUserId)
        .select('_id name isActive emailVerified role')
        .lean(),
      Connection.exists({
        $or: [
          { requester: user._id, recipient: targetUserId },
          { requester: targetUserId, recipient: user._id },
        ],
        status: 'accepted',
      }),
      hasBlockWithAnyUser(
        targetUserId,
        (project.members || []).map((m) => m.user),
      ),
      ProjectInvite.findOne({
        project: project._id,
        user: targetUserId,
        status: 'pending',
      }).lean(),
    ]);

  if (
    !targetUser ||
    !targetUser.isActive ||
    !targetUser.emailVerified ||
    targetUser.role === 'admin'
  ) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }

  if (blocked) {
    throw new AppError(
      'You cannot invite this user because a block exists with a project member.',
      403,
      'USER_BLOCKED',
    );
  }

  if (!acceptedConnection) {
    throw new AppError(
      'You can only invite accepted connections to your project.',
      403,
      'NOT_CONNECTED',
    );
  }

  if (existingPending) {
    throw new AppError(
      existingPending.kind === 'request'
        ? 'This user already has a pending join request you can accept.'
        : 'An invitation is already pending for this user.',
      409,
      'INVITE_ALREADY_EXISTS',
    );
  }

  const invite = await ProjectInvite.create({
    project: project._id,
    user: targetUserId,
    kind: 'invite',
    invitedBy: user._id,
    message,
    status: 'pending',
  });

  await notify({
    type: 'project_invite',
    userId: targetUserId,
    actor: user._id,
    data: {
      projectId: project._id.toString(),
      projectTitle: project.title,
    },
  });

  return {
    invite: {
      id: invite._id.toString(),
      project: project._id.toString(),
      user: formatProjectUser(targetUser),
      kind: invite.kind,
      status: invite.status,
      message: invite.message,
      createdAt: invite.createdAt,
    },
  };
}

export async function listMyInvitations(user) {
  const userId = user._id;
  const rows = await ProjectInvite.find({
    user: userId,
    status: 'pending',
  })
    .sort({ createdAt: -1 })
    .populate({
      path: 'project',
      select:
        'title description status visibility owner members maxMembers lookingFor',
      populate: { path: 'owner', select: PROJECT_USER_PROJECTION },
    })
    .populate('invitedBy', PROJECT_USER_PROJECTION)
    .lean();

  const receivedInvites = [];
  const sentRequests = [];

  for (const row of rows) {
    if (!row.project) continue;
    const item = {
      id: row._id.toString(),
      kind: row.kind,
      status: row.status,
      message: row.message || '',
      createdAt: row.createdAt,
      invitedBy: row.invitedBy ? formatProjectUser(row.invitedBy) : null,
      project: {
        id: row.project._id.toString(),
        title: row.project.title,
        description: row.project.description || '',
        status: row.project.status,
        visibility: row.project.visibility,
        owner: formatProjectUser(row.project.owner),
        memberCount: Array.isArray(row.project.members)
          ? row.project.members.length
          : 0,
        maxMembers: row.project.maxMembers,
        lookingFor: Array.isArray(row.project.lookingFor)
          ? [...row.project.lookingFor]
          : [],
      },
    };
    if (row.kind === 'invite') {
      receivedInvites.push(item);
    } else {
      sentRequests.push(item);
    }
  }

  return {
    invitations: receivedInvites,
    requests: sentRequests,
  };
}

export async function listProjectPending(user, projectId) {
  const userIdStr = user._id.toString();
  const project = await Project.findById(projectId).lean();
  assertProjectOwner(project, userIdStr);

  const rows = await ProjectInvite.find({
    project: project._id,
    status: 'pending',
  })
    .sort({ createdAt: -1 })
    .populate('user', PROJECT_USER_PROJECTION)
    .lean();

  const requests = [];
  const invites = [];
  for (const row of rows) {
    if (!row.user) continue;
    const entry = {
      id: row._id.toString(),
      kind: row.kind,
      status: row.status,
      message: row.message || '',
      createdAt: row.createdAt,
      user: formatProjectUser(row.user),
    };
    if (row.kind === 'request') {
      requests.push(entry);
    } else {
      invites.push(entry);
    }
  }

  return { requests, invites };
}

export async function acceptProjectInvite(user, inviteId) {
  const actorIdStr = user._id.toString();
  const invite = await ProjectInvite.findById(inviteId).lean();

  if (!invite) {
    throw new AppError('Invitation or request not found.', 404, 'INVITE_NOT_FOUND');
  }

  if (invite.status !== 'pending') {
    throw new AppError(
      'This invitation or request is no longer pending.',
      409,
      'INVITE_NOT_PENDING',
    );
  }

  const project = await Project.findById(invite.project).lean();
  if (!project) {
    throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND');
  }

  if (invite.kind === 'invite') {
    if (invite.user.toString() !== actorIdStr) {
      throw new AppError(
        'Only the invited user can accept this invitation.',
        403,
        'FORBIDDEN',
      );
    }
  } else if (project.owner.toString() !== actorIdStr) {
    throw new AppError(
      'Only the project owner can accept join requests.',
      403,
      'PROJECT_OWNER_REQUIRED',
    );
  }

  assertProjectActive(project);

  const targetUserId = invite.user.toString();
  if (isProjectMember(project, targetUserId)) {
    throw new AppError(
      'User is already a member of this project.',
      409,
      'ALREADY_MEMBER',
    );
  }

  if ((project.members || []).length >= project.maxMembers) {
    throw new AppError(
      'This project team is already full.',
      409,
      'PROJECT_FULL',
    );
  }

  const checks = [
    User.findById(targetUserId)
      .select('_id name role isActive emailVerified')
      .lean(),
    Project.countDocuments({
      'members.user': targetUserId,
      status: 'active',
    }),
    hasBlockWithAnyUser(
      targetUserId,
      (project.members || []).map((m) => m.user),
    ),
  ];

  if (invite.kind === 'invite') {
    checks.push(
      Connection.exists({
        $or: [
          { requester: project.owner, recipient: targetUserId },
          { requester: targetUserId, recipient: project.owner },
        ],
        status: 'accepted',
      }),
    );
  }

  const [targetUser, targetActiveCount, blocked, acceptedConnection] =
    await Promise.all(checks);

  if (
    !targetUser ||
    !targetUser.isActive ||
    !targetUser.emailVerified ||
    targetUser.role === 'admin'
  ) {
    throw new AppError('User account is unavailable.', 404, 'USER_NOT_FOUND');
  }

  if (blocked) {
    throw new AppError(
      'Cannot join project because a block exists with a team member.',
      403,
      'USER_BLOCKED',
    );
  }

  if (invite.kind === 'invite' && !acceptedConnection) {
    throw new AppError(
      'An accepted connection with the project owner is required to accept this invitation.',
      403,
      'NOT_CONNECTED',
    );
  }

  if (targetActiveCount >= PROJECT_MAX_ACTIVE_MEMBER) {
    throw new AppError(
      `This user has reached the limit of ${PROJECT_MAX_ACTIVE_MEMBER} active projects.`,
      429,
      'PROJECT_MEMBERSHIP_LIMIT',
    );
  }

  const now = new Date();
  // Atomically claim the pending invite first so double-accept races cannot run twice
  const claimedInvite = await ProjectInvite.findOneAndUpdate(
    { _id: invite._id, status: 'pending' },
    { $set: { status: 'accepted', respondedAt: now } },
    { returnDocument: 'after' },
  ).lean();

  if (!claimedInvite) {
    throw new AppError(
      'This invitation or request has already been processed.',
      409,
      'INVITE_NOT_PENDING',
    );
  }

  // Atomically reserve team slot enforcing capacity and uniqueness
  const updatedProject = await Project.findOneAndUpdate(
    {
      _id: project._id,
      status: 'active',
      'members.user': { $ne: invite.user },
      $expr: { $lt: [{ $size: '$members' }, '$maxMembers'] },
    },
    {
      $push: {
        members: {
          user: invite.user,
          role: 'member',
          joinedAt: now,
        },
      },
      $inc: { version: 1 },
    },
    { returnDocument: 'after' },
  )
    .populate('members.user', PROJECT_USER_PROJECTION)
    .lean();

  if (!updatedProject) {
    // Roll back invite status if capacity was lost in a concurrent race
    await ProjectInvite.updateOne(
      { _id: invite._id, status: 'accepted' },
      { $set: { status: 'pending', respondedAt: null } },
    );
    throw new AppError(
      'This project team has reached capacity.',
      409,
      'PROJECT_FULL',
    );
  }

  if (updatedProject.chatRoom) {
    await syncLinkedRoomMemberAdded(updatedProject.chatRoom, invite.user);
  }

  const joinedMember = (updatedProject.members || []).find(
    (m) => toIdString(m.user) === targetUserId,
  );
  const formattedMember = joinedMember
    ? {
        user: {
          ...formatProjectUser(joinedMember.user),
          online: isUserOnline(targetUserId),
        },
        role: joinedMember.role,
        joinedAt: joinedMember.joinedAt,
      }
    : null;

  emitToProject(updatedProject._id, 'member:joined', {
    projectId: updatedProject._id.toString(),
    member: formattedMember,
    memberCount: updatedProject.members.length,
  });

  if (invite.kind === 'request') {
    await notify({
      type: 'project_request_accepted',
      userId: targetUserId,
      actor: user._id,
      data: {
        projectId: updatedProject._id.toString(),
        projectTitle: updatedProject.title,
      },
    });
  }

  return {
    accepted: true,
    projectId: updatedProject._id.toString(),
    memberCount: updatedProject.members.length,
    ...(formattedMember ? { member: formattedMember } : {}),
  };
}

export async function declineProjectInvite(user, inviteId) {
  const actorIdStr = user._id.toString();
  const invite = await ProjectInvite.findById(inviteId).lean();

  if (!invite) {
    throw new AppError('Invitation or request not found.', 404, 'INVITE_NOT_FOUND');
  }

  if (invite.status !== 'pending') {
    throw new AppError(
      'This invitation or request is no longer pending.',
      409,
      'INVITE_NOT_PENDING',
    );
  }

  const project = await Project.findById(invite.project).select('owner').lean();
  if (!project) {
    throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND');
  }

  if (invite.kind === 'invite') {
    if (invite.user.toString() !== actorIdStr) {
      throw new AppError(
        'Only the invited user can decline this invitation.',
        403,
        'FORBIDDEN',
      );
    }
  } else if (project.owner.toString() !== actorIdStr) {
    throw new AppError(
      'Only the project owner can decline join requests.',
      403,
      'PROJECT_OWNER_REQUIRED',
    );
  }

  const now = new Date();
  await ProjectInvite.updateOne(
    { _id: invite._id, status: 'pending' },
    { $set: { status: 'declined', respondedAt: now, declinedAt: now } },
  );

  return {
    declined: true,
    inviteId: invite._id.toString(),
  };
}

export async function cancelProjectInvite(user, inviteId) {
  const actorIdStr = user._id.toString();
  const invite = await ProjectInvite.findById(inviteId).lean();

  if (!invite) {
    throw new AppError('Invitation or request not found.', 404, 'INVITE_NOT_FOUND');
  }

  if (invite.status !== 'pending') {
    throw new AppError(
      'This invitation or request is no longer pending.',
      409,
      'INVITE_NOT_PENDING',
    );
  }

  const project = await Project.findById(invite.project).select('owner').lean();
  if (!project) {
    throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND');
  }

  if (invite.kind === 'invite') {
    if (project.owner.toString() !== actorIdStr) {
      throw new AppError(
        'Only the project owner can cancel this invitation.',
        403,
        'PROJECT_OWNER_REQUIRED',
      );
    }
  } else if (invite.user.toString() !== actorIdStr) {
    throw new AppError(
      'Only the requester can cancel this join request.',
      403,
      'FORBIDDEN',
    );
  }

  const now = new Date();
  await ProjectInvite.updateOne(
    { _id: invite._id, status: 'pending' },
    { $set: { status: 'cancelled', respondedAt: now } },
  );

  return {
    cancelled: true,
    inviteId: invite._id.toString(),
  };
}
