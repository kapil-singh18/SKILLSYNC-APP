import {
  PROJECT_LOOKING_FOR_MAX_LEN,
  PROJECT_MAX_LOOKING_FOR,
  TASK_LABEL_MAX_LEN,
  TASK_MAX_LABELS,
} from '../../config/projects.js';
import Block from '../../models/Block.js';
import AppError from '../../utils/AppError.js';
import { sanitizeText, slugifySkill } from '../../utils/sanitize.js';

export const PROJECT_USER_PROJECTION =
  '_id name role isActive emailVerified profile.headline profile.avatar.url';

export function toIdString(val) {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (val._id) return val._id.toString();
  return String(val);
}

export function formatProjectUser(userDoc) {
  if (!userDoc) return null;
  if (typeof userDoc === 'string') {
    return {
      id: userDoc,
      name: 'Member',
      role: 'learner',
      avatar: { url: '' },
      headline: '',
    };
  }
  const id = toIdString(userDoc);
  if (!userDoc.name) {
    return {
      id,
      name: 'Member',
      role: 'learner',
      avatar: { url: '' },
      headline: '',
    };
  }
  return {
    id,
    name: userDoc.name,
    role: userDoc.role || 'learner',
    avatar: {
      url: userDoc.profile?.avatar?.url || '',
    },
    headline: userDoc.profile?.headline || '',
  };
}

export function normalizeLookingForSkills(items = []) {
  const seen = new Set();
  const out = [];
  for (const raw of items) {
    const cleaned = sanitizeText(raw).slice(0, PROJECT_LOOKING_FOR_MAX_LEN).trim();
    if (!cleaned || !/[a-zA-Z0-9]/.test(cleaned)) continue;
    const slug = slugifySkill(cleaned) || cleaned.toLowerCase();
    if (seen.has(slug)) continue;
    seen.add(slug);
    out.push(cleaned);
    if (out.length >= PROJECT_MAX_LOOKING_FOR) break;
  }
  return out;
}

export function normalizeTaskLabels(items = []) {
  const seen = new Set();
  const out = [];
  for (const raw of items) {
    const cleaned = sanitizeText(raw).slice(0, TASK_LABEL_MAX_LEN).trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= TASK_MAX_LABELS) break;
  }
  return out;
}

export function computeSkillOverlap(viewerUser, lookingFor = []) {
  const viewerSkills = Array.isArray(viewerUser?.profile?.skills)
    ? viewerUser.profile.skills
    : [];
  const viewerSlugs = new Set();
  for (const s of viewerSkills) {
    const slug = slugifySkill(s?.key || s?.name || '');
    if (slug) viewerSlugs.add(slug);
    const lower = String(s?.name || '').trim().toLowerCase();
    if (lower) viewerSlugs.add(lower);
  }

  if (viewerSlugs.size === 0 || !Array.isArray(lookingFor)) return [];

  const matched = [];
  for (const item of lookingFor) {
    const slug = slugifySkill(item);
    const lower = String(item || '').trim().toLowerCase();
    if ((slug && viewerSlugs.has(slug)) || (lower && viewerSlugs.has(lower))) {
      matched.push(item);
    }
  }
  return matched;
}

export function formatTask(taskDoc) {
  if (!taskDoc) return null;
  const assigneeIsPopulated =
    taskDoc.assignee && typeof taskDoc.assignee === 'object' && taskDoc.assignee.name;
  const assigneeId = taskDoc.assignee ? toIdString(taskDoc.assignee) : null;

  return {
    id: toIdString(taskDoc),
    project: toIdString(taskDoc.project),
    number: taskDoc.number,
    title: taskDoc.title,
    description: taskDoc.description || '',
    column: taskDoc.column,
    position: taskDoc.position,
    priority: taskDoc.priority,
    assigneeId,
    assignee: assigneeIsPopulated
      ? formatProjectUser(taskDoc.assignee)
      : assigneeId
        ? formatProjectUser(taskDoc.assignee)
        : null,
    labels: Array.isArray(taskDoc.labels) ? [...taskDoc.labels] : [],
    dueDate: taskDoc.dueDate || null,
    createdBy: taskDoc.createdBy?._id || taskDoc.createdBy?.name
      ? formatProjectUser(taskDoc.createdBy)
      : toIdString(taskDoc.createdBy),
    completedAt: taskDoc.completedAt || null,
    version: taskDoc.version,
    createdAt: taskDoc.createdAt,
    updatedAt: taskDoc.updatedAt,
  };
}

export function isProjectMember(project, userId) {
  const uid = toIdString(userId);
  if (!uid || !project) return false;
  return (project.members || []).some((m) => toIdString(m.user) === uid);
}

export function assertProjectMember(project, userId) {
  if (!project) {
    throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND');
  }
  if (!isProjectMember(project, userId)) {
    throw new AppError(
      'You must be a member of this project to access it.',
      403,
      'PROJECT_FORBIDDEN',
    );
  }
}

export function assertProjectOwner(project, userId) {
  assertProjectMember(project, userId);
  if (toIdString(project.owner) !== toIdString(userId)) {
    throw new AppError(
      'Only the project owner can perform this action.',
      403,
      'PROJECT_OWNER_REQUIRED',
    );
  }
}

export function assertProjectActive(project) {
  if (!project) {
    throw new AppError('Project not found.', 404, 'PROJECT_NOT_FOUND');
  }
  if (project.status !== 'active') {
    throw new AppError(
      'Completed or archived projects are read-only.',
      409,
      'PROJECT_NOT_ACTIVE',
    );
  }
}

export async function getBlockedPairKeysBetweenUsers(userIds = []) {
  const uniqueIds = Array.from(new Set(userIds.map(toIdString).filter(Boolean)));
  if (uniqueIds.length < 2) return new Set();

  const blocks = await Block.find({
    blocker: { $in: uniqueIds },
    blocked: { $in: uniqueIds },
  })
    .select('blocker blocked')
    .lean();

  const pairKeys = new Set();
  for (const b of blocks) {
    const a = b.blocker.toString();
    const c = b.blocked.toString();
    pairKeys.add(a < c ? `${a}:${c}` : `${c}:${a}`);
  }
  return pairKeys;
}

export async function hasBlockWithAnyUser(targetUserId, otherUserIds = []) {
  const targetStr = toIdString(targetUserId);
  const uniqueOthers = Array.from(
    new Set(otherUserIds.map(toIdString).filter((id) => id && id !== targetStr)),
  );
  if (!targetStr || uniqueOthers.length === 0) return false;

  return Boolean(
    await Block.exists({
      $or: [
        { blocker: targetStr, blocked: { $in: uniqueOthers } },
        { blocker: { $in: uniqueOthers }, blocked: targetStr },
      ],
    }),
  );
}
