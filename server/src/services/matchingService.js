import {
  DISCOVER_DEFAULT_LIMIT,
  DISCOVER_POOL_CAP,
} from '../config/matching.js';
import Block from '../models/Block.js';
import Connection from '../models/Connection.js';
import Dismissal from '../models/Dismissal.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { escapeRegex, sanitizeText, slugifySkill } from '../utils/sanitize.js';
import defaultGeminiClient from './ai/geminiClient.js';
import { createMatchInsightsService } from './matching/insights.js';
import { MATCH_WEIGHTS, scoreMentor, scorePeer } from './matching/score.js';

const CANDIDATE_PROJECTION =
  '_id name role lastLoginAt updatedAt profile.headline profile.timezone profile.skills profile.interests profile.learningGoals profile.availability profile.avatar.url profile.mentor';

function formatCandidateSkills(skills = []) {
  return (skills || []).map((s) => ({
    name: s.name,
    key: s.key,
    level: s.level,
    verified: Boolean(s.verified),
  }));
}

function candidateMatchesSkillFilter(candidate, filterRaw, filterSlug) {
  const skills = candidate?.profile?.skills || [];
  const matchesProfileSkill = skills.some(
    (s) =>
      (filterSlug && s.key?.includes(filterSlug)) ||
      s.name?.toLowerCase().includes(filterRaw),
  );
  if (matchesProfileSkill) return true;

  if (candidate.role === 'mentor') {
    const expertise = candidate?.profile?.mentor?.expertise || [];
    return expertise.some((topic) =>
      topic.toLowerCase().includes(filterRaw),
    );
  }
  return false;
}

function formatDiscoverItem(entry) {
  const { candidate, match, insight, insightSource } = entry;
  const profile = candidate.profile || {};

  const item = {
    id: candidate._id.toString(),
    name: candidate.name,
    role: candidate.role,
    avatar: {
      url: profile.avatar?.url || '',
    },
    headline: profile.headline || '',
    skills: formatCandidateSkills(profile.skills),
    interests: Array.isArray(profile.interests) ? [...profile.interests] : [],
    score: match.score,
    breakdown: match.breakdown,
    sharedSkills: match.sharedSkills,
    canHelpMe: match.canHelpMe,
    iCanHelp: match.iCanHelp,
    sharedInterests: match.sharedInterests,
    overlappingSlots: match.overlappingSlots,
    timezoneOffsetDiffHours: match.timezoneOffsetDiffHours,
    insight,
    insightSource,
  };

  if (candidate.role === 'mentor') {
    const mentor = profile.mentor || {};
    item.mentor = {
      expertise: Array.isArray(mentor.expertise) ? [...mentor.expertise] : [],
      yearsOfExperience: mentor.yearsOfExperience ?? null,
      acceptingMentees:
        typeof mentor.acceptingMentees === 'boolean'
          ? mentor.acceptingMentees
          : true,
    };
  }

  return item;
}

function getActivityTimestamp(candidate) {
  const ts = candidate.lastLoginAt || candidate.updatedAt;
  return ts ? new Date(ts).getTime() : 0;
}

export function createMatchingService(geminiClient = defaultGeminiClient) {
  const insightsService = createMatchInsightsService(geminiClient);

  async function discoverMatches(
    viewer,
    {
      type = 'peer',
      skill = '',
      page = 1,
      limit = DISCOVER_DEFAULT_LIMIT,
      insights = 'true',
    } = {},
  ) {
    const viewerProfile = viewer?.profile || {};
    const hiddenFromMatching =
      typeof viewerProfile.isDiscoverable === 'boolean'
        ? !viewerProfile.isDiscoverable
        : false;

    const hasSkills =
      Array.isArray(viewerProfile.skills) && viewerProfile.skills.length > 0;
    const hasInterests =
      Array.isArray(viewerProfile.interests) &&
      viewerProfile.interests.length > 0;

    if (!hasSkills && !hasInterests) {
      return {
        data: {
          needsProfile: true,
          items: [],
          pagination: {
            page,
            limit,
            total: 0,
            totalPages: 1,
          },
        },
        meta: { hiddenFromMatching },
      };
    }

    const viewerId = viewer._id;
    const [blocks, dismissals, activeConnections] = await Promise.all([
      Block.find({ $or: [{ blocker: viewerId }, { blocked: viewerId }] })
        .select('blocker blocked')
        .lean(),
      Dismissal.find({ user: viewerId }).select('dismissedUser').lean(),
      Connection.find({
        $or: [{ requester: viewerId }, { recipient: viewerId }],
        status: { $in: ['pending', 'accepted'] },
      })
        .select('requester recipient')
        .lean(),
    ]);

    const excludedIdStrings = new Set([viewerId.toString()]);
    for (const b of blocks) {
      excludedIdStrings.add(b.blocker.toString());
      excludedIdStrings.add(b.blocked.toString());
    }
    for (const d of dismissals) {
      excludedIdStrings.add(d.dismissedUser.toString());
    }
    for (const c of activeConnections) {
      excludedIdStrings.add(c.requester.toString());
      excludedIdStrings.add(c.recipient.toString());
    }

    const filter = {
      _id: { $nin: Array.from(excludedIdStrings) },
      isActive: true,
      emailVerified: true,
      role: type === 'mentor' ? 'mentor' : { $ne: 'admin' },
      'profile.isDiscoverable': { $ne: false },
    };

    if (type === 'mentor') {
      filter['profile.mentor.acceptingMentees'] = true;
    }

    const cleanSkillFilter = sanitizeText(skill).toLowerCase();
    const skillSlug = slugifySkill(cleanSkillFilter);
    if (cleanSkillFilter) {
      const regex = new RegExp(escapeRegex(cleanSkillFilter), 'i');
      const skillOr = [
        { 'profile.skills.name': regex },
        ...(skillSlug
          ? [{ 'profile.skills.key': new RegExp(escapeRegex(skillSlug), 'i') }]
          : []),
      ];
      if (type === 'mentor') {
        skillOr.push({ 'profile.mentor.expertise': regex });
      }
      filter.$or = skillOr;
    }

    const candidates = await User.find(filter)
      .select(CANDIDATE_PROJECTION)
      .sort({ lastLoginAt: -1, updatedAt: -1 })
      .limit(DISCOVER_POOL_CAP)
      .lean();

    const scorer = type === 'mentor' ? scoreMentor : scorePeer;
    const scored = [];

    for (const candidate of candidates) {
      if (
        cleanSkillFilter &&
        !candidateMatchesSkillFilter(candidate, cleanSkillFilter, skillSlug)
      ) {
        continue;
      }
      const match = scorer(viewer, candidate);
      if (match.score >= MATCH_WEIGHTS.minCandidateScore) {
        scored.push({ candidate, match });
      }
    }

    scored.sort((a, b) => {
      if (b.match.score !== a.match.score) {
        return b.match.score - a.match.score;
      }
      return (
        getActivityTimestamp(b.candidate) - getActivityTimestamp(a.candidate)
      );
    });

    const total = scored.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    const pageSlice = scored.slice(offset, offset + limit);

    const withInsights = await insightsService.attachInsights({
      viewer,
      scoredCandidates: pageSlice,
      type,
      skipAi: insights === 'false',
    });

    return {
      data: {
        needsProfile: false,
        items: withInsights.map(formatDiscoverItem),
        pagination: {
          page,
          limit,
          total,
          totalPages,
        },
      },
      meta: { hiddenFromMatching },
    };
  }

  async function dismissCandidate(viewerId, targetUserId) {
    if (viewerId.toString() === targetUserId.toString()) {
      throw new AppError(
        'You cannot dismiss your own profile.',
        422,
        'CANNOT_DISMISS_SELF',
      );
    }

    const targetExists = await User.exists({ _id: targetUserId });
    if (!targetExists) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    await Dismissal.updateOne(
      { user: viewerId, dismissedUser: targetUserId },
      { $setOnInsert: { user: viewerId, dismissedUser: targetUserId } },
      { upsert: true },
    );

    return {
      dismissed: true,
      userId: targetUserId.toString(),
    };
  }

  async function resetDismissed(viewerId) {
    const result = await Dismissal.deleteMany({ user: viewerId });
    return {
      cleared: result.deletedCount || 0,
    };
  }

  return {
    discoverMatches,
    dismissCandidate,
    resetDismissed,
  };
}

const defaultMatchingService = createMatchingService();

export default defaultMatchingService;
