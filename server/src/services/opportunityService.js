import mongoose from 'mongoose';
import {
  KNOWN_URL_SHORTENERS,
  OPPORTUNITY_APPLICATION_STATUSES,
  OPPORTUNITY_BROWSE_LIMIT,
  OPPORTUNITY_DAILY_CREATE_LIMIT,
  OPPORTUNITY_MAX_OPEN_PER_MENTOR,
  OPPORTUNITY_MAX_SKILLS,
  OPPORTUNITY_MAX_URLS,
  OPPORTUNITY_REPORT_DAILY_LIMIT,
  PAYMENT_GUARD_REGEX,
} from '../config/opportunities.js';
import Application from '../models/Application.js';
import Block from '../models/Block.js';
import Opportunity from '../models/Opportunity.js';
import Report from '../models/Report.js';
import Resume from '../models/Resume.js';
import ResumeAnalysis from '../models/ResumeAnalysis.js';
import Skill from '../models/Skill.js';
import AppError from '../utils/AppError.js';
import {
  escapeRegex,
  sanitizeMultilineText,
  sanitizeText,
  slugifySkill,
} from '../utils/sanitize.js';
import { scoreJob } from './jobs/fit.js';
import { notify } from './notifications/notify.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const SHORTENER_HOSTS_PATTERN = Array.from(KNOWN_URL_SHORTENERS)
  .map((host) => host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join('|');

const URL_EXTRACT_REGEX = new RegExp(
  `(?:https?:\\/\\/[^\\s<>"{}|\\\\^\\x60\\[\\]]+|www\\.[^\\s<>"{}|\\\\^\\x60\\[\\]]+|\\b(?:${SHORTENER_HOSTS_PATTERN})\\/[^\\s<>"{}|\\\\^\\x60\\[\\]]*)`,
  'gi',
);

export function extractUrlsFromText(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const matches = text.match(URL_EXTRACT_REGEX);
  return matches ? matches.map((m) => m.trim()) : [];
}

function getNormalizedUrlHost(rawUrl) {
  try {
    const withProtocol = /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : `https://${rawUrl}`;
    const parsed = new URL(withProtocol);
    return parsed.hostname.toLowerCase();
  } catch {
    return '';
  }
}

export function validateOpportunityContent({
  title = '',
  organization = '',
  description = '',
  location = '',
}) {
  const combined = [title, organization, description, location]
    .filter(Boolean)
    .join('\n');

  const urls = extractUrlsFromText(combined);
  if (urls.length > OPPORTUNITY_MAX_URLS) {
    throw new AppError(
      `Opportunity text cannot contain more than ${OPPORTUNITY_MAX_URLS} URLs.`,
      422,
      'TOO_MANY_URLS',
    );
  }

  for (const rawUrl of urls) {
    const host = getNormalizedUrlHost(rawUrl);
    if (!host) continue;
    const bareHost = host.replace(/^www\./, '');
    if (
      KNOWN_URL_SHORTENERS.has(host) ||
      KNOWN_URL_SHORTENERS.has(bareHost)
    ) {
      throw new AppError(
        'Shortened links are not allowed. Please use full destination URLs.',
        422,
        'SHORTENED_URL_NOT_ALLOWED',
      );
    }
  }

  const guardTarget = `${title}\n${description}`;
  if (PAYMENT_GUARD_REGEX.test(guardTarget)) {
    throw new AppError(
      'Opportunities cannot ask applicants for a registration fee, deposit, or payment to apply.',
      422,
      'PAYMENT_NOT_ALLOWED',
    );
  }
}

function assertMentorPostingEligibility(user) {
  if (!user || user.role !== 'mentor') {
    throw new AppError(
      'Only verified mentors can post opportunities.',
      403,
      'MENTOR_REQUIRED',
    );
  }

  const headline = sanitizeText(user.profile?.headline || '');
  const bio = sanitizeMultilineText(user.profile?.bio || '');
  const expertise = Array.isArray(user.profile?.mentor?.expertise)
    ? user.profile.mentor.expertise.filter(Boolean)
    : [];

  if (!headline || !bio || expertise.length === 0) {
    throw new AppError(
      'Complete your profile headline, bio, and at least one mentor expertise before posting an opportunity.',
      422,
      'PROFILE_INCOMPLETE',
    );
  }
}

async function normalizeRequiredSkills(rawSkills = []) {
  if (!Array.isArray(rawSkills) || rawSkills.length === 0) return [];
  const catalogDocs = await Skill.find({}).select('name key').lean();
  const catalogByKey = new Map(catalogDocs.map((s) => [s.key, s.name]));

  const seen = new Set();
  const normalized = [];
  for (const raw of rawSkills) {
    const cleaned = sanitizeText(raw).slice(0, 40);
    if (!cleaned) continue;
    const key = slugifySkill(cleaned);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    normalized.push(catalogByKey.get(key) || cleaned);
    if (normalized.length >= OPPORTUNITY_MAX_SKILLS) break;
  }
  return normalized;
}

export async function getBlockedPeerIdsSet(userId) {
  const blocks = await Block.find({
    $or: [{ blocker: userId }, { blocked: userId }],
  })
    .select('blocker blocked')
    .lean();

  const blockedIds = new Set();
  const uidStr = userId.toString();
  for (const b of blocks) {
    const blockerStr = b.blocker?.toString();
    const blockedStr = b.blocked?.toString();
    if (blockerStr && blockerStr !== uidStr) blockedIds.add(blockerStr);
    if (blockedStr && blockedStr !== uidStr) blockedIds.add(blockedStr);
  }
  return blockedIds;
}

export async function isBlockedBetween(userA, userB) {
  if (!userA || !userB) return false;
  const exists = await Block.exists({
    $or: [
      { blocker: userA, blocked: userB },
      { blocker: userB, blocked: userA },
    ],
  });
  return Boolean(exists);
}

export function formatSafePoster(posterDoc) {
  if (!posterDoc || typeof posterDoc !== 'object') return null;
  return {
    id: posterDoc._id.toString(),
    name: posterDoc.name,
    role: posterDoc.role,
    avatar: {
      url: posterDoc.profile?.avatar?.url || '',
    },
    headline: posterDoc.profile?.headline || '',
    mentor: {
      expertise: Array.isArray(posterDoc.profile?.mentor?.expertise)
        ? [...posterDoc.profile.mentor.expertise]
        : [],
      yearsOfExperience: posterDoc.profile?.mentor?.yearsOfExperience ?? null,
    },
  };
}

function emptyStatusCounts() {
  const counts = {};
  for (const s of OPPORTUNITY_APPLICATION_STATUSES) {
    counts[s] = 0;
  }
  counts.total = 0;
  counts.active = 0;
  return counts;
}

async function getStatusCountsMap(opportunityIds) {
  const result = new Map();
  if (!Array.isArray(opportunityIds) || opportunityIds.length === 0) {
    return result;
  }

  for (const id of opportunityIds) {
    result.set(id.toString(), emptyStatusCounts());
  }

  const rows = await Application.aggregate([
    {
      $match: {
        kind: 'opportunity',
        opportunity: { $in: opportunityIds },
      },
    },
    {
      $group: {
        _id: { opportunity: '$opportunity', status: '$status' },
        count: { $sum: 1 },
      },
    },
  ]);

  for (const row of rows) {
    const oppId = row._id?.opportunity?.toString();
    const status = row._id?.status;
    if (!oppId || !status) continue;
    const bucket = result.get(oppId) || emptyStatusCounts();
    if (Object.prototype.hasOwnProperty.call(bucket, status)) {
      bucket[status] = row.count;
    }
    bucket.total += row.count;
    if (status !== 'withdrawn' && status !== 'rejected') {
      bucket.active += row.count;
    }
    result.set(oppId, bucket);
  }

  return result;
}

async function loadViewerFitContext(user) {
  const primaryResume = await Resume.findOne({
    user: user._id,
    isPrimary: true,
  })
    .select('_id')
    .lean();

  let resumeAnalysis = null;
  if (primaryResume?._id) {
    resumeAnalysis = await ResumeAnalysis.findOne({
      resume: primaryResume._id,
      user: user._id,
    }).lean();
  }

  return {
    user,
    resumeAnalysis,
  };
}

function computeOpportunityFit(opportunityDoc, viewer, resumeAnalysis) {
  const reqSkills = Array.isArray(opportunityDoc.requiredSkills)
    ? opportunityDoc.requiredSkills
    : [];
  const jobSkills = reqSkills
    .map((name) => ({ name, key: slugifySkill(name) }))
    .filter((s) => s.key);

  const pseudoJob = {
    title: opportunityDoc.title,
    snippet: opportunityDoc.description,
    category: opportunityDoc.type,
  };

  return scoreJob(viewer, resumeAnalysis, pseudoJob, jobSkills);
}

async function getQuotaSummary(mentorId) {
  const now = new Date();
  const dayAgo = new Date(now.getTime() - MS_PER_DAY);
  const [openCount, createdTodayCount] = await Promise.all([
    Opportunity.countDocuments({ poster: mentorId, status: 'open' }),
    Opportunity.countDocuments({
      poster: mentorId,
      createdAt: { $gte: dayAgo },
    }),
  ]);

  return {
    openCount,
    maxOpen: OPPORTUNITY_MAX_OPEN_PER_MENTOR,
    remainingOpen: Math.max(0, OPPORTUNITY_MAX_OPEN_PER_MENTOR - openCount),
    createdTodayCount,
    maxDailyCreate: OPPORTUNITY_DAILY_CREATE_LIMIT,
    remainingDailyCreate: Math.max(
      0,
      OPPORTUNITY_DAILY_CREATE_LIMIT - createdTodayCount,
    ),
  };
}

export async function browseOpportunities(viewer, query = {}) {
  const {
    q = '',
    type = '',
    workMode = '',
    skill = '',
    location = '',
    page = 1,
  } = query;

  const now = new Date();
  const blockedIds = await getBlockedPeerIdsSet(viewer._id);
  const blockedObjectIds = Array.from(blockedIds)
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  const filter = {
    status: 'open',
    $or: [{ applyDeadline: null }, { applyDeadline: { $gt: now } }],
  };

  if (blockedObjectIds.length > 0) {
    filter.poster = { $nin: blockedObjectIds };
  }
  if (type) filter.type = type;
  if (workMode) filter.workMode = workMode;
  if (location) {
    filter.location = new RegExp(escapeRegex(location), 'i');
  }
  if (skill) {
    filter.requiredSkills = new RegExp(escapeRegex(skill), 'i');
  }
  if (q) {
    const qRegex = new RegExp(escapeRegex(q), 'i');
    filter.$and = [
      {
        $or: [
          { title: qRegex },
          { organization: qRegex },
          { description: qRegex },
          { requiredSkills: qRegex },
        ],
      },
    ];
  }

  const safePage = Math.max(1, Number(page) || 1);
  const limit = OPPORTUNITY_BROWSE_LIMIT;
  const skip = (safePage - 1) * limit;

  const [total, docs, fitCtx] = await Promise.all([
    Opportunity.countDocuments(filter),
    Opportunity.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate(
        'poster',
        '_id name role profile.avatar.url profile.headline profile.mentor.expertise profile.mentor.yearsOfExperience',
      ),
    loadViewerFitContext(viewer),
  ]);

  const oppIds = docs.map((d) => d._id);
  const viewerApps =
    oppIds.length > 0
      ? await Application.find({
          applicant: viewer._id,
          kind: 'opportunity',
          opportunity: { $in: oppIds },
          status: { $ne: 'withdrawn' },
        })
          .select('_id opportunity status')
          .lean()
      : [];

  const appByOppId = new Map(
    viewerApps.map((a) => [a.opportunity.toString(), a]),
  );

  const items = docs.map((doc) => {
    const pub = doc.toPublicJSON();
    const oppId = pub.id;
    const myApp = appByOppId.get(oppId);
    const fit = computeOpportunityFit(doc, fitCtx.user, fitCtx.resumeAnalysis);

    return {
      ...pub,
      poster: formatSafePoster(doc.poster),
      fit,
      hasApplied: Boolean(myApp),
      myApplicationId: myApp ? myApp._id.toString() : null,
      myApplicationStatus: myApp ? myApp.status : null,
    };
  });

  return {
    items,
    pagination: {
      page: safePage,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getMyOpportunities(user) {
  assertMentorPostingEligibilityRequiredForMine(user);

  const docs = await Opportunity.find({
    poster: user._id,
    status: { $ne: 'removed' },
  }).sort({ createdAt: -1 });

  const oppIds = docs.map((d) => d._id);
  const [countsMap, quota] = await Promise.all([
    getStatusCountsMap(oppIds),
    getQuotaSummary(user._id),
  ]);

  const items = docs.map((doc) => {
    const pub = doc.toPublicJSON();
    const statusCounts = countsMap.get(pub.id) || emptyStatusCounts();
    return {
      ...pub,
      applicantCount: doc.applicantCount || 0,
      statusCounts,
    };
  });

  return {
    items,
    quota,
  };
}

function assertMentorPostingEligibilityRequiredForMine(user) {
  if (!user || user.role !== 'mentor') {
    throw new AppError(
      'Only mentors can manage posted opportunities.',
      403,
      'MENTOR_REQUIRED',
    );
  }
}

export async function getOpportunityDetail(viewer, opportunityId) {
  const doc = await Opportunity.findById(opportunityId).populate(
    'poster',
    '_id name role profile.avatar.url profile.headline profile.mentor.expertise profile.mentor.yearsOfExperience',
  );

  if (!doc || doc.status === 'removed') {
    throw new AppError('Opportunity not found.', 404, 'OPPORTUNITY_NOT_FOUND');
  }

  const posterId = doc.poster?._id?.toString() || doc.poster?.toString();
  const isOwner = posterId === viewer._id.toString();

  if (!isOwner) {
    const blocked = await isBlockedBetween(viewer._id, posterId);
    if (blocked) {
      throw new AppError('Opportunity not found.', 404, 'OPPORTUNITY_NOT_FOUND');
    }
    if (doc.status === 'draft') {
      throw new AppError('Opportunity not found.', 404, 'OPPORTUNITY_NOT_FOUND');
    }
  }

  const [fitCtx, myApp, hasReported] = await Promise.all([
    loadViewerFitContext(viewer),
    !isOwner
      ? Application.findOne({
          applicant: viewer._id,
          kind: 'opportunity',
          opportunity: doc._id,
          status: { $ne: 'withdrawn' },
        })
          .select('_id status')
          .lean()
      : null,
    !isOwner
      ? Report.exists({
          reporter: viewer._id,
          targetId: doc._id,
        })
      : false,
  ]);

  const pub = doc.toPublicJSON();
  const result = {
    ...pub,
    poster: formatSafePoster(doc.poster),
    isOwner,
    fit: computeOpportunityFit(doc, fitCtx.user, fitCtx.resumeAnalysis),
    hasApplied: Boolean(myApp),
    myApplicationId: myApp ? myApp._id.toString() : null,
    myApplicationStatus: myApp ? myApp.status : null,
    hasReported: Boolean(hasReported),
  };

  if (isOwner) {
    const countsMap = await getStatusCountsMap([doc._id]);
    result.applicantCount = doc.applicantCount || 0;
    result.statusCounts = countsMap.get(pub.id) || emptyStatusCounts();
  }

  return { opportunity: result };
}

export async function createOpportunity(user, payload) {
  assertMentorPostingEligibility(user);

  const now = new Date();
  const dayAgo = new Date(now.getTime() - MS_PER_DAY);

  const [createdToday, openCount] = await Promise.all([
    Opportunity.countDocuments({
      poster: user._id,
      createdAt: { $gte: dayAgo },
    }),
    Opportunity.countDocuments({
      poster: user._id,
      status: 'open',
    }),
  ]);

  if (createdToday >= OPPORTUNITY_DAILY_CREATE_LIMIT) {
    throw new AppError(
      `Daily posting limit reached (${OPPORTUNITY_DAILY_CREATE_LIMIT} opportunities per day). Please try again tomorrow.`,
      429,
      'DAILY_OPPORTUNITY_LIMIT',
    );
  }

  const desiredStatus = payload.status === 'draft' ? 'draft' : 'open';
  if (desiredStatus === 'open' && openCount >= OPPORTUNITY_MAX_OPEN_PER_MENTOR) {
    throw new AppError(
      `You can have at most ${OPPORTUNITY_MAX_OPEN_PER_MENTOR} open opportunities at a time. Close or mark an existing post as filled first, or save as a draft.`,
      409,
      'OPEN_OPPORTUNITY_LIMIT',
    );
  }

  validateOpportunityContent({
    title: payload.title,
    organization: payload.organization,
    description: payload.description,
    location: payload.location,
  });

  const requiredSkills = await normalizeRequiredSkills(payload.requiredSkills);
  const applyDeadline = payload.applyDeadline
    ? new Date(payload.applyDeadline)
    : null;
  if (applyDeadline && applyDeadline.getTime() <= now.getTime()) {
    throw new AppError(
      'Apply deadline must be in the future.',
      422,
      'DEADLINE_IN_PAST',
    );
  }

  const created = await Opportunity.create({
    poster: user._id,
    title: payload.title,
    organization: payload.organization || '',
    description: payload.description,
    type: payload.type,
    workMode: payload.workMode,
    location: payload.workMode === 'remote' ? payload.location || '' : payload.location,
    requiredSkills,
    experienceLevel: payload.experienceLevel,
    stipendMin: payload.stipendMin ?? null,
    stipendMax: payload.stipendMax ?? null,
    currency: payload.currency || '',
    applyDeadline,
    openings: payload.openings ?? 1,
    status: desiredStatus,
    applicantCount: 0,
    version: 1,
  });

  const quota = await getQuotaSummary(user._id);

  return {
    opportunity: {
      ...created.toPublicJSON(),
      poster: formatSafePoster(user),
      applicantCount: 0,
      statusCounts: emptyStatusCounts(),
    },
    quota,
  };
}

export async function updateOpportunity(user, opportunityId, payload) {
  assertMentorPostingEligibility(user);

  const existing = await Opportunity.findOne({
    _id: opportunityId,
    poster: user._id,
    status: { $ne: 'removed' },
  });

  if (!existing) {
    throw new AppError('Opportunity not found.', 404, 'OPPORTUNITY_NOT_FOUND');
  }

  if (existing.status !== 'draft' && existing.status !== 'open') {
    throw new AppError(
      'Only draft or open opportunities can be edited.',
      409,
      'OPPORTUNITY_NOT_EDITABLE',
    );
  }

  if (existing.version !== payload.version) {
    throw new AppError(
      'This opportunity was updated elsewhere. Refresh to load the latest version.',
      409,
      'VERSION_CONFLICT',
      { latest: existing.toPublicJSON() },
    );
  }

  const nextTitle = payload.title !== undefined ? payload.title : existing.title;
  const nextOrganization =
    payload.organization !== undefined
      ? payload.organization
      : existing.organization;
  const nextDescription =
    payload.description !== undefined
      ? payload.description
      : existing.description;
  const nextWorkMode =
    payload.workMode !== undefined ? payload.workMode : existing.workMode;
  const nextLocation =
    payload.location !== undefined ? payload.location : existing.location;

  if (nextWorkMode !== 'remote' && !sanitizeText(nextLocation)) {
    throw new AppError(
      'Location is required for hybrid and onsite opportunities.',
      422,
      'VALIDATION_ERROR',
    );
  }

  validateOpportunityContent({
    title: nextTitle,
    organization: nextOrganization,
    description: nextDescription,
    location: nextLocation,
  });

  const nextStipendMin =
    payload.stipendMin !== undefined ? payload.stipendMin : existing.stipendMin;
  const nextStipendMax =
    payload.stipendMax !== undefined ? payload.stipendMax : existing.stipendMax;
  if (
    typeof nextStipendMin === 'number' &&
    typeof nextStipendMax === 'number' &&
    nextStipendMax < nextStipendMin
  ) {
    throw new AppError(
      'Maximum stipend must be greater than or equal to minimum stipend.',
      422,
      'VALIDATION_ERROR',
    );
  }

  const now = new Date();
  let nextDeadline = existing.applyDeadline;
  if (payload.applyDeadline !== undefined) {
    nextDeadline = payload.applyDeadline ? new Date(payload.applyDeadline) : null;
    if (nextDeadline && nextDeadline.getTime() <= now.getTime()) {
      throw new AppError(
        'Apply deadline must be in the future.',
        422,
        'DEADLINE_IN_PAST',
      );
    }
  }

  const nextSkills =
    payload.requiredSkills !== undefined
      ? await normalizeRequiredSkills(payload.requiredSkills)
      : existing.requiredSkills;

  const updated = await Opportunity.findOneAndUpdate(
    {
      _id: existing._id,
      poster: user._id,
      version: payload.version,
      status: { $in: ['draft', 'open'] },
    },
    {
      $set: {
        title: nextTitle,
        organization: nextOrganization,
        description: nextDescription,
        type: payload.type !== undefined ? payload.type : existing.type,
        workMode: nextWorkMode,
        location: nextLocation,
        requiredSkills: nextSkills,
        experienceLevel:
          payload.experienceLevel !== undefined
            ? payload.experienceLevel
            : existing.experienceLevel,
        stipendMin: nextStipendMin,
        stipendMax: nextStipendMax,
        currency:
          payload.currency !== undefined ? payload.currency : existing.currency,
        applyDeadline: nextDeadline,
        openings:
          payload.openings !== undefined ? payload.openings : existing.openings,
      },
      $inc: { version: 1 },
    },
    { returnDocument: 'after', runValidators: true },
  );

  if (!updated) {
    throw new AppError(
      'This opportunity changed concurrently. Please refresh and retry.',
      409,
      'VERSION_CONFLICT',
    );
  }

  const countsMap = await getStatusCountsMap([updated._id]);

  return {
    opportunity: {
      ...updated.toPublicJSON(),
      poster: formatSafePoster(user),
      applicantCount: updated.applicantCount || 0,
      statusCounts: countsMap.get(updated._id.toString()) || emptyStatusCounts(),
    },
  };
}

export async function updateOpportunityStatus(
  user,
  opportunityId,
  nextStatus,
) {
  assertMentorPostingEligibilityRequiredForMine(user);

  const existing = await Opportunity.findOne({
    _id: opportunityId,
    poster: user._id,
    status: { $ne: 'removed' },
  });

  if (!existing) {
    throw new AppError('Opportunity not found.', 404, 'OPPORTUNITY_NOT_FOUND');
  }

  if (existing.status === nextStatus) {
    const countsMap = await getStatusCountsMap([existing._id]);
    return {
      opportunity: {
        ...existing.toPublicJSON(),
        poster: formatSafePoster(user),
        applicantCount: existing.applicantCount || 0,
        statusCounts: countsMap.get(existing._id.toString()) || emptyStatusCounts(),
      },
    };
  }

  const now = new Date();
  if (nextStatus === 'open') {
    assertMentorPostingEligibility(user);
    const openCount = await Opportunity.countDocuments({
      poster: user._id,
      status: 'open',
      _id: { $ne: existing._id },
    });
    if (openCount >= OPPORTUNITY_MAX_OPEN_PER_MENTOR) {
      throw new AppError(
        `You already have ${OPPORTUNITY_MAX_OPEN_PER_MENTOR} open opportunities.`,
        409,
        'OPEN_OPPORTUNITY_LIMIT',
      );
    }
    if (existing.applyDeadline && new Date(existing.applyDeadline) <= now) {
      throw new AppError(
        'Cannot publish an opportunity with a past apply deadline.',
        422,
        'DEADLINE_IN_PAST',
      );
    }
  }

  const updates = {
    status: nextStatus,
  };
  if (nextStatus === 'open') {
    updates.closedAt = null;
  } else if (nextStatus === 'closed' || nextStatus === 'filled' || nextStatus === 'removed') {
    updates.closedAt = existing.closedAt || now;
  }

  const updated = await Opportunity.findOneAndUpdate(
    { _id: existing._id, poster: user._id },
    { $set: updates },
    { returnDocument: 'after' },
  );

  // Fire-and-forget in-app notifications when closed or removed for active applicants
  if (nextStatus === 'closed' || nextStatus === 'removed') {
    const activeApps = await Application.find({
      kind: 'opportunity',
      opportunity: existing._id,
      status: { $in: ['submitted', 'under_review', 'shortlisted', 'interview'] },
    })
      .select('applicant')
      .lean();

    for (const app of activeApps) {
      notify({
        type: 'opportunity_closed',
        userId: app.applicant,
        actor: user._id,
        data: {
          opportunityId: existing._id,
          opportunityTitle: existing.title,
        },
      }).catch(() => {});
    }
  }

  const countsMap = await getStatusCountsMap([updated._id]);

  return {
    opportunity: {
      ...updated.toPublicJSON(),
      poster: formatSafePoster(user),
      applicantCount: updated.applicantCount || 0,
      statusCounts: countsMap.get(updated._id.toString()) || emptyStatusCounts(),
    },
  };
}

export async function reportOpportunity(user, opportunityId, { reason, details }) {
  const opp = await Opportunity.findById(opportunityId)
    .select('_id poster status')
    .lean();

  if (!opp || opp.status === 'removed' || opp.status === 'draft') {
    throw new AppError('Opportunity not found.', 404, 'OPPORTUNITY_NOT_FOUND');
  }

  const posterId = opp.poster?.toString();
  if (posterId === user._id.toString()) {
    throw new AppError(
      'You cannot report your own opportunity.',
      422,
      'CANNOT_REPORT_OWN',
    );
  }

  const blocked = await isBlockedBetween(user._id, posterId);
  if (blocked) {
    throw new AppError('Opportunity not found.', 404, 'OPPORTUNITY_NOT_FOUND');
  }

  const dayAgo = new Date(Date.now() - MS_PER_DAY);
  const recentCount = await Report.countDocuments({
    reporter: user._id,
    createdAt: { $gte: dayAgo },
  });
  if (recentCount >= OPPORTUNITY_REPORT_DAILY_LIMIT) {
    throw new AppError(
      `Daily report limit reached (${OPPORTUNITY_REPORT_DAILY_LIMIT} per day).`,
      429,
      'DAILY_REPORT_LIMIT',
    );
  }

  try {
    const created = await Report.create({
      reporter: user._id,
      targetType: 'opportunity',
      targetId: opp._id,
      reason,
      details: details || '',
      status: 'open',
    });

    return {
      report: {
        id: created._id.toString(),
        targetType: created.targetType,
        targetId: created.targetId.toString(),
        reason: created.reason,
        status: created.status,
        createdAt: created.createdAt,
      },
    };
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(
        'You have already reported this opportunity.',
        409,
        'ALREADY_REPORTED',
      );
    }
    throw err;
  }
}

export async function closeOpenOpportunitiesForSuspendedUser(
  userId,
  { now = new Date() } = {},
) {
  const openOpps = await Opportunity.find({
    poster: userId,
    status: 'open',
  })
    .select('_id title')
    .lean();

  if (openOpps.length === 0) {
    return 0;
  }

  const oppIds = openOpps.map((o) => o._id);
  await Opportunity.updateMany(
    { _id: { $in: oppIds }, status: 'open' },
    { $set: { status: 'closed', closedAt: now } },
  );

  const activeApps = await Application.find({
    kind: 'opportunity',
    opportunity: { $in: oppIds },
    status: { $in: ['submitted', 'under_review', 'shortlisted', 'interview'] },
  })
    .select('applicant opportunity')
    .lean();

  const titleById = new Map(openOpps.map((o) => [o._id.toString(), o.title]));
  for (const app of activeApps) {
    const oppIdStr = app.opportunity?.toString();
    notify({
      type: 'opportunity_closed',
      userId: app.applicant,
      actor: null,
      data: {
        opportunityId: oppIdStr,
        opportunityTitle: titleById.get(oppIdStr) || 'an opportunity',
      },
    }).catch(() => {});
  }

  return openOpps.length;
}

export default {
  browseOpportunities,
  getMyOpportunities,
  getOpportunityDetail,
  createOpportunity,
  updateOpportunity,
  updateOpportunityStatus,
  reportOpportunity,
  closeOpenOpportunitiesForSuspendedUser,
};
