import { SEARCH_TYPES, SEARCH_TYPE_TIMEOUT_MS } from '../config/search.js';
import Block from '../models/Block.js';
import Opportunity from '../models/Opportunity.js';
import Project from '../models/Project.js';
import Roadmap from '../models/Roadmap.js';
import SavedJob from '../models/SavedJob.js';
import User from '../models/User.js';
import { escapeRegex } from '../utils/sanitize.js';

function withTimeout(promise, ms) {
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('Search sub-query timed out');
      err.code = 'SEARCH_TIMEOUT';
      reject(err);
    }, ms);
    if (typeof timer.unref === 'function') timer.unref();
  });

  // Prevent unhandled rejection if race loses after timeout
  promise.catch(() => {});

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export function buildSearchLink(type, doc) {
  const id = doc?._id?.toString?.() || doc?.id || '';
  switch (type) {
    case 'people':
      return `/u/${encodeURIComponent(id)}`;
    case 'projects':
      return `/projects/${encodeURIComponent(id)}`;
    case 'opportunities':
      return `/opportunities/${encodeURIComponent(id)}`;
    case 'roadmaps':
      return `/roadmaps/${encodeURIComponent(id)}`;
    case 'saved':
      return '/jobs?tab=saved';
    default:
      return '/dashboard';
  }
}

async function getBlockedUserIds(viewerId) {
  const rows = await Block.find({
    $or: [{ blocker: viewerId }, { blocked: viewerId }],
  })
    .select('blocker blocked')
    .lean();

  const blocked = new Set();
  const viewerStr = viewerId.toString();
  for (const row of rows) {
    const b1 = row.blocker?.toString();
    const b2 = row.blocked?.toString();
    if (b1 && b1 !== viewerStr) blocked.add(b1);
    if (b2 && b2 !== viewerStr) blocked.add(b2);
  }
  return Array.from(blocked);
}

async function searchPeople({ viewerId, regex, limit, blockedIds }) {
  const excludedIds = [viewerId, ...blockedIds];
  const docs = await User.find({
    _id: { $nin: excludedIds },
    isActive: true,
    emailVerified: true,
    role: { $ne: 'admin' },
    'profile.isDiscoverable': true,
    $or: [
      { name: regex },
      { 'profile.headline': regex },
      { 'profile.skills.name': regex },
      { 'profile.skills.key': regex },
    ],
  })
    .select('_id name role profile.headline profile.avatar.url profile.skills')
    .sort({ name: 1 })
    .limit(limit)
    .lean();

  return docs.map((u) => ({
    id: u._id.toString(),
    name: u.name,
    role: u.role,
    headline: u.profile?.headline || '',
    avatarUrl: u.profile?.avatar?.url || '',
    skills: Array.isArray(u.profile?.skills)
      ? u.profile.skills.slice(0, 3).map((s) => s.name)
      : [],
    link: buildSearchLink('people', u),
  }));
}

async function searchProjects({ viewerId, regex, limit }) {
  const docs = await Project.find({
    $and: [
      {
        $or: [
          { visibility: 'public', status: 'active' },
          { 'members.user': viewerId },
        ],
      },
      {
        $or: [
          { title: regex },
          { description: regex },
          { lookingFor: regex },
        ],
      },
    ],
  })
    .select('_id title status visibility lookingFor members')
    .sort({ updatedAt: -1 })
    .limit(limit)
    .lean();

  return docs.map((p) => ({
    id: p._id.toString(),
    title: p.title,
    status: p.status,
    visibility: p.visibility,
    lookingFor: Array.isArray(p.lookingFor) ? p.lookingFor.slice(0, 3) : [],
    memberCount: Array.isArray(p.members) ? p.members.length : 0,
    link: buildSearchLink('projects', p),
  }));
}

async function searchOpportunities({ regex, limit, blockedIds, now }) {
  const docs = await Opportunity.find({
    status: 'open',
    ...(blockedIds.length > 0 ? { poster: { $nin: blockedIds } } : {}),
    $and: [
      {
        $or: [{ applyDeadline: null }, { applyDeadline: { $gt: now } }],
      },
      {
        $or: [
          { title: regex },
          { organization: regex },
          { description: regex },
          { requiredSkills: regex },
        ],
      },
    ],
  })
    .select(
      '_id title organization type workMode requiredSkills applyDeadline',
    )
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  return docs.map((o) => ({
    id: o._id.toString(),
    title: o.title,
    organization: o.organization || '',
    type: o.type,
    workMode: o.workMode,
    requiredSkills: Array.isArray(o.requiredSkills)
      ? o.requiredSkills.slice(0, 3)
      : [],
    applyDeadline: o.applyDeadline || null,
    link: buildSearchLink('opportunities', o),
  }));
}

async function searchRoadmaps({ viewerId, regex, limit }) {
  const docs = await Roadmap.find({
    user: viewerId,
    $or: [{ title: regex }, { goal: regex }],
  })
    .select('_id title goal status progress.percent')
    .sort({ updatedAt: -1 })
    .limit(limit)
    .lean();

  return docs.map((r) => ({
    id: r._id.toString(),
    title: r.title,
    goal: r.goal,
    status: r.status,
    percent: r.progress?.percent ?? 0,
    link: buildSearchLink('roadmaps', r),
  }));
}

async function searchSavedJobs({ viewerId, regex, limit }) {
  const docs = await SavedJob.find({
    user: viewerId,
    $or: [
      { 'snapshot.title': regex },
      { 'snapshot.company': regex },
      { 'snapshot.location': regex },
    ],
  })
    .select('_id job snapshot.title snapshot.company snapshot.location savedAt')
    .sort({ savedAt: -1 })
    .limit(limit)
    .lean();

  return docs.map((s) => ({
    id: s._id.toString(),
    jobId: s.job ? s.job.toString() : null,
    title: s.snapshot?.title || 'Saved job',
    company: s.snapshot?.company || '',
    location: s.snapshot?.location || '',
    savedAt: s.savedAt || null,
    link: buildSearchLink('saved', s),
  }));
}

export async function runGlobalSearch(
  user,
  { q, types = SEARCH_TYPES, limit = 5 },
  {
    typeTimeoutMs = SEARCH_TYPE_TIMEOUT_MS,
    now = new Date(),
    typeRunners = null,
  } = {},
) {
  const escaped = escapeRegex(q);
  const regex = new RegExp(escaped, 'i');

  const needsBlocks =
    types.includes('people') || types.includes('opportunities');
  let blockedIds = [];
  if (needsBlocks) {
    try {
      blockedIds = await withTimeout(getBlockedUserIds(user._id), typeTimeoutMs);
    } catch {
      blockedIds = [];
    }
  }

  const runners = {
    people: () =>
      searchPeople({ viewerId: user._id, regex, limit, blockedIds }),
    projects: () => searchProjects({ viewerId: user._id, regex, limit }),
    opportunities: () =>
      searchOpportunities({ regex, limit, blockedIds, now }),
    roadmaps: () => searchRoadmaps({ viewerId: user._id, regex, limit }),
    saved: () => searchSavedJobs({ viewerId: user._id, regex, limit }),
    ...(typeRunners || {}),
  };

  const results = {};
  for (const type of SEARCH_TYPES) {
    if (!types.includes(type)) {
      results[type] = { items: [], partial: false };
    }
  }

  await Promise.all(
    types.map(async (type) => {
      const fn = runners[type];
      if (typeof fn !== 'function') {
        results[type] = { items: [], partial: false };
        return;
      }
      try {
        const items = await withTimeout(
          Promise.resolve().then(() => fn({ user, q, regex, limit })),
          typeTimeoutMs,
        );
        results[type] = {
          items: Array.isArray(items) ? items.slice(0, limit) : [],
          partial: false,
        };
      } catch {
        results[type] = { items: [], partial: true };
      }
    }),
  );

  return {
    query: q,
    types,
    limit,
    results,
  };
}
