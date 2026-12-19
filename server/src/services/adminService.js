import mongoose from 'mongoose';
import {
  ADMIN_PAGE_LIMIT_DEFAULT,
  ADMIN_PAGE_LIMIT_MAX,
  AUDIT_SUMMARY_MAX,
} from '../config/admin.js';
import Application from '../models/Application.js';
import AuditLog from '../models/AuditLog.js';
import Connection from '../models/Connection.js';
import Opportunity from '../models/Opportunity.js';
import Project from '../models/Project.js';
import Report from '../models/Report.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { escapeRegex, sanitizeText } from '../utils/sanitize.js';
import { disconnectUserSockets } from './chat/realtime.js';
import defaultEmailService from './email/emailService.js';
import { closeOpenOpportunitiesForSuspendedUser } from './opportunityService.js';
import { calculateCompleteness } from './profileService.js';
import { cancelUpcomingSessionsForSuspendedUser } from './sessionService.js';
import { notify } from './notifications/notify.js';

function clampLimit(limit) {
  const n = Number(limit) || ADMIN_PAGE_LIMIT_DEFAULT;
  return Math.max(1, Math.min(ADMIN_PAGE_LIMIT_MAX, Math.floor(n)));
}

function clampSummary(text) {
  return sanitizeText(String(text || '')).slice(0, AUDIT_SUMMARY_MAX);
}

function formatAdminUserRow(userDoc) {
  return {
    id: userDoc._id.toString(),
    name: userDoc.name,
    email: userDoc.email,
    role: userDoc.role,
    isActive: Boolean(userDoc.isActive),
    emailVerified: Boolean(userDoc.emailVerified),
    acceptingMentees:
      userDoc.role === 'mentor'
        ? userDoc.profile?.mentor?.acceptingMentees !== false
        : null,
    createdAt: userDoc.createdAt || null,
    lastLoginAt: userDoc.lastLoginAt || null,
  };
}

function formatAuditEntry(doc) {
  const actorObj =
    doc.actor && typeof doc.actor === 'object' && doc.actor.name
      ? {
          id: doc.actor._id.toString(),
          name: doc.actor.name,
          email: doc.actor.email || '',
          role: doc.actor.role || 'admin',
        }
      : {
          id: doc.actor?.toString?.() || String(doc.actor || ''),
        };

  return {
    id: doc._id.toString(),
    actor: actorObj,
    action: doc.action,
    targetType: doc.targetType,
    targetId: doc.targetId?.toString?.() || String(doc.targetId || ''),
    summary: doc.summary,
    reasonText: doc.reasonText || '',
    metadata: doc.metadata || {},
    createdAt: doc.createdAt,
  };
}

async function createAuditEntry(
  { actorId, action, targetType, targetId, summary, reasonText, metadata = {} },
  { auditWriter } = {},
) {
  const payload = {
    actor: actorId,
    action,
    targetType,
    targetId,
    summary: clampSummary(summary),
    reasonText: sanitizeText(reasonText || ''),
    metadata,
    createdAt: new Date(),
  };

  if (typeof auditWriter === 'function') {
    return auditWriter(payload);
  }
  return AuditLog.create(payload);
}

function assertModerationTargetAllowed(adminUser, targetUser) {
  if (!targetUser) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }
  if (targetUser._id.toString() === adminUser._id.toString()) {
    throw new AppError(
      'Admins cannot perform moderation actions on their own account.',
      403,
      'ADMIN_SELF_ACTION_FORBIDDEN',
    );
  }
  if (targetUser.role === 'admin') {
    throw new AppError(
      'Admins cannot perform moderation actions on other admin accounts.',
      403,
      'ADMIN_TARGET_FORBIDDEN',
    );
  }
}

export async function getAdminOverview() {
  const [
    totalUsers,
    activeUsers,
    verifiedUsers,
    mentorsCount,
    suspendedUsers,
    openOpportunities,
    openReports,
    activeProjects,
  ] = await Promise.all([
    User.countDocuments({}),
    User.countDocuments({ isActive: true }),
    User.countDocuments({ emailVerified: true }),
    User.countDocuments({ role: 'mentor', isActive: true }),
    User.countDocuments({ isActive: false }),
    Opportunity.countDocuments({ status: 'open' }),
    Report.countDocuments({ status: 'open' }),
    Project.countDocuments({ status: 'active' }),
  ]);

  return {
    counts: {
      totalUsers,
      activeUsers,
      verifiedUsers,
      mentorsCount,
      suspendedUsers,
      openOpportunities,
      openReports,
      activeProjects,
    },
  };
}

export async function listAdminUsers({ q = '', role = '', status = '', page = 1, limit = 20 }) {
  const safeLimit = clampLimit(limit);
  const safePage = Math.max(1, Number(page) || 1);
  const filter = {};

  if (role) {
    filter.role = role;
  }

  if (status === 'active') {
    filter.isActive = true;
    filter.emailVerified = true;
  } else if (status === 'suspended') {
    filter.isActive = false;
  } else if (status === 'unverified') {
    filter.isActive = true;
    filter.emailVerified = false;
  }

  if (q) {
    const regex = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: regex }, { email: regex }];
  }

  const [total, docs] = await Promise.all([
    User.countDocuments(filter),
    User.find(filter)
      .select(
        '_id name email role isActive emailVerified createdAt lastLoginAt profile.mentor.acceptingMentees',
      )
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
  ]);

  return {
    items: docs.map(formatAdminUserRow),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

export async function getAdminUserDetail(userId) {
  const userDoc = await User.findById(userId).lean();
  if (!userDoc) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }

  const completeness = calculateCompleteness(userDoc);
  const userOppIds = await Opportunity.find({ poster: userDoc._id }).distinct('_id');

  const [
    connectionsCount,
    projectsCount,
    reportsFiledCount,
    reportsAgainstUserOppsCount,
    applicationsCount,
    auditDocs,
  ] = await Promise.all([
    Connection.countDocuments({
      $or: [{ requester: userDoc._id }, { recipient: userDoc._id }],
      status: 'accepted',
    }),
    Project.countDocuments({ 'members.user': userDoc._id }),
    Report.countDocuments({ reporter: userDoc._id }),
    userOppIds.length > 0
      ? Report.countDocuments({ targetId: { $in: userOppIds } })
      : Promise.resolve(0),
    Application.countDocuments({ applicant: userDoc._id }),
    AuditLog.find({ targetType: 'user', targetId: userDoc._id })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('actor', '_id name email role')
      .lean(),
  ]);

  return {
    user: {
      ...formatAdminUserRow(userDoc),
      tokenVersion: userDoc.tokenVersion ?? 0,
      avatarUrl: userDoc.profile?.avatar?.url || '',
      headline: userDoc.profile?.headline || '',
      completenessPercent: completeness.percent,
      skillsCount: Array.isArray(userDoc.profile?.skills)
        ? userDoc.profile.skills.length
        : 0,
    },
    stats: {
      connectionsCount,
      projectsCount,
      reportsFiledCount,
      reportsAgainstUserOpportunitiesCount: reportsAgainstUserOppsCount,
      applicationsCount,
    },
    recentAudit: auditDocs.map(formatAuditEntry),
  };
}

export async function suspendUser(
  adminUser,
  targetUserId,
  { reason },
  {
    emailService = defaultEmailService,
    auditWriter,
    now = new Date(),
  } = {},
) {
  const target = await User.findById(targetUserId);
  assertModerationTargetAllowed(adminUser, target);

  if (!target.isActive) {
    throw new AppError('User account is already suspended.', 409, 'ALREADY_SUSPENDED');
  }

  const prevIsActive = target.isActive;
  const prevTokenVersion = target.tokenVersion;

  const updatedUser = await User.findOneAndUpdate(
    { _id: target._id, isActive: true },
    { $set: { isActive: false }, $inc: { tokenVersion: 1 } },
    { returnDocument: 'after' },
  );

  if (!updatedUser) {
    throw new AppError('User account is already suspended.', 409, 'ALREADY_SUSPENDED');
  }

  let auditDoc;
  try {
    auditDoc = await createAuditEntry(
      {
        actorId: adminUser._id,
        action: 'user_suspended',
        targetType: 'user',
        targetId: updatedUser._id,
        summary: `Suspended user ${updatedUser.name} (${updatedUser.email})`,
        reasonText: reason,
        metadata: {
          previousTokenVersion: prevTokenVersion,
          newTokenVersion: updatedUser.tokenVersion,
        },
      },
      { auditWriter },
    );
  } catch (auditErr) {
    await User.updateOne(
      { _id: updatedUser._id },
      { $set: { isActive: prevIsActive, tokenVersion: prevTokenVersion } },
    ).catch(() => {});
    throw auditErr;
  }

  const [closedOpportunities, cancelledSessions] = await Promise.all([
    closeOpenOpportunitiesForSuspendedUser(updatedUser._id, { now }),
    cancelUpcomingSessionsForSuspendedUser(updatedUser._id, {
      reason: 'account suspended',
      now,
    }),
  ]);

  disconnectUserSockets(updatedUser._id);
  await emailService.sendAccountSuspendedNotice({ user: updatedUser }).catch(() => {});

  return {
    user: formatAdminUserRow(updatedUser),
    sideEffects: {
      closedOpportunities,
      cancelledSessions,
    },
    audit: formatAuditEntry(auditDoc),
  };
}

export async function reactivateUser(
  adminUser,
  targetUserId,
  { reason },
  { auditWriter } = {},
) {
  const target = await User.findById(targetUserId);
  assertModerationTargetAllowed(adminUser, target);

  if (target.isActive) {
    throw new AppError('User account is already active.', 409, 'ALREADY_ACTIVE');
  }

  const prevIsActive = target.isActive;
  const updatedUser = await User.findOneAndUpdate(
    { _id: target._id, isActive: false },
    { $set: { isActive: true } },
    { returnDocument: 'after' },
  );

  if (!updatedUser) {
    throw new AppError('User account is already active.', 409, 'ALREADY_ACTIVE');
  }

  let auditDoc;
  try {
    auditDoc = await createAuditEntry(
      {
        actorId: adminUser._id,
        action: 'user_reactivated',
        targetType: 'user',
        targetId: updatedUser._id,
        summary: `Reactivated user ${updatedUser.name} (${updatedUser.email})`,
        reasonText: reason,
      },
      { auditWriter },
    );
  } catch (auditErr) {
    await User.updateOne(
      { _id: updatedUser._id },
      { $set: { isActive: prevIsActive } },
    ).catch(() => {});
    throw auditErr;
  }

  return {
    user: formatAdminUserRow(updatedUser),
    audit: formatAuditEntry(auditDoc),
  };
}

export async function revokeUserSessions(
  adminUser,
  targetUserId,
  { reason },
  { auditWriter } = {},
) {
  const target = await User.findById(targetUserId);
  assertModerationTargetAllowed(adminUser, target);

  const prevTokenVersion = target.tokenVersion;
  const updatedUser = await User.findOneAndUpdate(
    { _id: target._id },
    { $inc: { tokenVersion: 1 } },
    { returnDocument: 'after' },
  );

  let auditDoc;
  try {
    auditDoc = await createAuditEntry(
      {
        actorId: adminUser._id,
        action: 'user_sessions_revoked',
        targetType: 'user',
        targetId: updatedUser._id,
        summary: `Revoked active sessions for ${updatedUser.name}`,
        reasonText: reason,
        metadata: {
          previousTokenVersion: prevTokenVersion,
          newTokenVersion: updatedUser.tokenVersion,
        },
      },
      { auditWriter },
    );
  } catch (auditErr) {
    await User.updateOne(
      { _id: updatedUser._id },
      { $set: { tokenVersion: prevTokenVersion } },
    ).catch(() => {});
    throw auditErr;
  }

  disconnectUserSockets(updatedUser._id);

  return {
    user: formatAdminUserRow(updatedUser),
    tokenVersion: updatedUser.tokenVersion,
    audit: formatAuditEntry(auditDoc),
  };
}

export async function disableMentorStatus(
  adminUser,
  targetUserId,
  { reason },
  { auditWriter } = {},
) {
  const target = await User.findById(targetUserId);
  assertModerationTargetAllowed(adminUser, target);

  if (target.role !== 'mentor') {
    throw new AppError(
      'Only mentor accounts have mentor availability status.',
      422,
      'NOT_A_MENTOR',
    );
  }

  const prevAccepting = target.profile?.mentor?.acceptingMentees !== false;
  if (!prevAccepting) {
    throw new AppError(
      'Mentor is already not accepting mentees.',
      409,
      'ALREADY_DISABLED',
    );
  }

  const updatedUser = await User.findOneAndUpdate(
    { _id: target._id, role: 'mentor' },
    { $set: { 'profile.mentor.acceptingMentees': false } },
    { returnDocument: 'after' },
  );

  let auditDoc;
  try {
    auditDoc = await createAuditEntry(
      {
        actorId: adminUser._id,
        action: 'mentor_disabled',
        targetType: 'user',
        targetId: updatedUser._id,
        summary: `Disabled mentee intake for mentor ${updatedUser.name}`,
        reasonText: reason,
      },
      { auditWriter },
    );
  } catch (auditErr) {
    await User.updateOne(
      { _id: updatedUser._id },
      { $set: { 'profile.mentor.acceptingMentees': prevAccepting } },
    ).catch(() => {});
    throw auditErr;
  }

  return {
    user: formatAdminUserRow(updatedUser),
    audit: formatAuditEntry(auditDoc),
  };
}

export async function listReportedOpportunities({ status = 'open', page = 1, limit = 20 }) {
  const safeLimit = clampLimit(limit);
  const safePage = Math.max(1, Number(page) || 1);
  const skip = (safePage - 1) * safeLimit;

  const matchStage = status === 'all' ? {} : { status };

  const pipeline = [
    ...(Object.keys(matchStage).length > 0 ? [{ $match: matchStage }] : []),
    {
      $group: {
        _id: '$targetId',
        reportCount: { $sum: 1 },
        openReportCount: {
          $sum: { $cond: [{ $eq: ['$status', 'open'] }, 1, 0] },
        },
        latestReportAt: { $max: '$createdAt' },
        reasons: { $addToSet: '$reason' },
      },
    },
    { $sort: { latestReportAt: -1 } },
    {
      $facet: {
        totalRows: [{ $count: 'count' }],
        paged: [{ $skip: skip }, { $limit: safeLimit }],
      },
    },
  ];

  const [agg] = await Report.aggregate(pipeline);
  const total = agg?.totalRows?.[0]?.count || 0;
  const groups = agg?.paged || [];

  const oppIds = groups.map((g) => g._id);
  const opps = await Opportunity.find({ _id: { $in: oppIds } })
    .populate('poster', '_id name email role isActive')
    .lean();
  const oppMap = new Map(opps.map((o) => [o._id.toString(), o]));

  const items = groups.map((g) => {
    const opp = oppMap.get(g._id.toString());
    return {
      opportunityId: g._id.toString(),
      reportCount: g.reportCount,
      openReportCount: g.openReportCount,
      latestReportAt: g.latestReportAt,
      reasons: g.reasons || [],
      status: g.openReportCount > 0 ? 'open' : 'reviewed',
      opportunity: opp
        ? {
            id: opp._id.toString(),
            title: opp.title,
            organization: opp.organization || '',
            type: opp.type,
            workMode: opp.workMode,
            status: opp.status,
            createdAt: opp.createdAt,
            poster: opp.poster
              ? {
                  id: opp.poster._id.toString(),
                  name: opp.poster.name,
                  email: opp.poster.email,
                  role: opp.poster.role,
                  isActive: Boolean(opp.poster.isActive),
                }
              : null,
          }
        : null,
    };
  });

  return {
    items,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

export async function getReportDetailForOpportunity(opportunityId) {
  const opp = await Opportunity.findById(opportunityId)
    .populate('poster', '_id name email role isActive')
    .lean();
  if (!opp) {
    throw new AppError('Opportunity not found.', 404, 'OPPORTUNITY_NOT_FOUND');
  }

  const reports = await Report.find({ targetId: opp._id })
    .sort({ createdAt: -1 })
    .populate('reporter', '_id name role')
    .lean();

  return {
    opportunity: {
      id: opp._id.toString(),
      title: opp.title,
      organization: opp.organization || '',
      description: opp.description,
      type: opp.type,
      workMode: opp.workMode,
      location: opp.location || '',
      requiredSkills: opp.requiredSkills || [],
      experienceLevel: opp.experienceLevel,
      status: opp.status,
      applicantCount: opp.applicantCount || 0,
      applyDeadline: opp.applyDeadline || null,
      createdAt: opp.createdAt,
      closedAt: opp.closedAt || null,
      poster: opp.poster
        ? {
            id: opp.poster._id.toString(),
            name: opp.poster.name,
            email: opp.poster.email,
            role: opp.poster.role,
            isActive: Boolean(opp.poster.isActive),
          }
        : null,
    },
    reports: reports.map((r) => ({
      id: r._id.toString(),
      reason: r.reason,
      details: r.details || '',
      status: r.status,
      createdAt: r.createdAt,
      reporter: r.reporter
        ? {
            id: r.reporter._id.toString(),
            name: r.reporter.name,
            role: r.reporter.role,
          }
        : null,
    })),
  };
}

export async function moderateOpportunity(
  adminUser,
  opportunityId,
  { action, reason },
  { auditWriter, now = new Date() } = {},
) {
  const opp = await Opportunity.findById(opportunityId);
  if (!opp) {
    throw new AppError('Opportunity not found.', 404, 'OPPORTUNITY_NOT_FOUND');
  }

  const openReportIds = await Report.find({
    targetId: opp._id,
    status: 'open',
  }).distinct('_id');

  if (action === 'dismiss') {
    if (openReportIds.length === 0) {
      throw new AppError(
        'No open reports found for this opportunity.',
        409,
        'NO_OPEN_REPORTS',
      );
    }

    await Report.updateMany(
      { _id: { $in: openReportIds } },
      { $set: { status: 'reviewed' } },
    );

    let auditDoc;
    try {
      auditDoc = await createAuditEntry(
        {
          actorId: adminUser._id,
          action: 'opportunity_reports_dismissed',
          targetType: 'opportunity',
          targetId: opp._id,
          summary: `Dismissed ${openReportIds.length} report(s) on "${opp.title}"`,
          reasonText: reason,
          metadata: {
            reviewedReportCount: openReportIds.length,
          },
        },
        { auditWriter },
      );
    } catch (auditErr) {
      await Report.updateMany(
        { _id: { $in: openReportIds } },
        { $set: { status: 'open' } },
      ).catch(() => {});
      throw auditErr;
    }

    return {
      opportunity: opp.toPublicJSON(),
      reviewedReportCount: openReportIds.length,
      audit: formatAuditEntry(auditDoc),
    };
  }

  // action === 'remove'
  if (opp.status === 'removed') {
    throw new AppError('Opportunity has already been removed.', 409, 'ALREADY_REMOVED');
  }

  const prevStatus = opp.status;
  const prevClosedAt = opp.closedAt || null;

  const updatedOpp = await Opportunity.findOneAndUpdate(
    { _id: opp._id, status: { $ne: 'removed' } },
    { $set: { status: 'removed', closedAt: prevClosedAt || now } },
    { returnDocument: 'after' },
  );

  if (!updatedOpp) {
    throw new AppError('Opportunity has already been removed.', 409, 'ALREADY_REMOVED');
  }

  if (openReportIds.length > 0) {
    await Report.updateMany(
      { _id: { $in: openReportIds } },
      { $set: { status: 'reviewed' } },
    );
  }

  let auditDoc;
  try {
    auditDoc = await createAuditEntry(
      {
        actorId: adminUser._id,
        action: 'opportunity_removed',
        targetType: 'opportunity',
        targetId: updatedOpp._id,
        summary: `Removed opportunity "${updatedOpp.title}"`,
        reasonText: reason,
        metadata: {
          previousStatus: prevStatus,
          reviewedReportCount: openReportIds.length,
        },
      },
      { auditWriter },
    );
  } catch (auditErr) {
    await Opportunity.updateOne(
      { _id: updatedOpp._id },
      { $set: { status: prevStatus, closedAt: prevClosedAt } },
    ).catch(() => {});
    if (openReportIds.length > 0) {
      await Report.updateMany(
        { _id: { $in: openReportIds } },
        { $set: { status: 'open' } },
      ).catch(() => {});
    }
    throw auditErr;
  }

  const activeApps = await Application.find({
    kind: 'opportunity',
    opportunity: updatedOpp._id,
    status: { $in: ['submitted', 'under_review', 'shortlisted', 'interview'] },
  })
    .select('applicant')
    .lean();

  await Promise.all(
    activeApps.map((app) =>
      notify({
        type: 'opportunity_closed',
        userId: app.applicant,
        actor: null,
        data: {
          opportunityId: updatedOpp._id.toString(),
          opportunityTitle: updatedOpp.title,
        },
      }).catch(() => {}),
    ),
  );

  return {
    opportunity: updatedOpp.toPublicJSON(),
    reviewedReportCount: openReportIds.length,
    notifiedApplicantsCount: activeApps.length,
    audit: formatAuditEntry(auditDoc),
  };
}

export async function listAdminOpportunities({
  status = 'all',
  q = '',
  page = 1,
  limit = 20,
}) {
  const safeLimit = clampLimit(limit);
  const safePage = Math.max(1, Number(page) || 1);
  const filter = {};

  if (status && status !== 'all') {
    filter.status = status;
  }
  if (q) {
    const regex = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: regex }, { organization: regex }];
  }

  const [total, docs] = await Promise.all([
    Opportunity.countDocuments(filter),
    Opportunity.find(filter)
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .populate('poster', '_id name email role isActive')
      .lean(),
  ]);

  const oppIds = docs.map((d) => d._id);
  const openReportRows =
    oppIds.length > 0
      ? await Report.aggregate([
          { $match: { targetId: { $in: oppIds }, status: 'open' } },
          { $group: { _id: '$targetId', count: { $sum: 1 } } },
        ])
      : [];
  const openReportMap = new Map(
    openReportRows.map((r) => [r._id.toString(), r.count]),
  );

  return {
    items: docs.map((opp) => ({
      id: opp._id.toString(),
      title: opp.title,
      organization: opp.organization || '',
      type: opp.type,
      workMode: opp.workMode,
      status: opp.status,
      applicantCount: opp.applicantCount || 0,
      openReportCount: openReportMap.get(opp._id.toString()) || 0,
      createdAt: opp.createdAt,
      poster: opp.poster
        ? {
            id: opp.poster._id.toString(),
            name: opp.poster.name,
            email: opp.poster.email,
            role: opp.poster.role,
            isActive: Boolean(opp.poster.isActive),
          }
        : null,
    })),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

export async function listAuditLogs({
  action = '',
  targetId = '',
  actorId = '',
  page = 1,
  limit = 20,
}) {
  const safeLimit = clampLimit(limit);
  const safePage = Math.max(1, Number(page) || 1);
  const filter = {};

  if (action) filter.action = action;
  if (targetId) filter.targetId = new mongoose.Types.ObjectId(targetId);
  if (actorId) filter.actor = new mongoose.Types.ObjectId(actorId);

  const [total, docs] = await Promise.all([
    AuditLog.countDocuments(filter),
    AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .populate('actor', '_id name email role')
      .lean(),
  ]);

  return {
    items: docs.map(formatAuditEntry),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}
