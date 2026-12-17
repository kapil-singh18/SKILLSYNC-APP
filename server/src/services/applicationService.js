import logger from '../config/logger.js';
import {
  APPLICATION_DAILY_LIMIT,
  APPLICATION_LIST_LIMIT,
  APPLICATION_MAX_ACTIVE_PER_USER,
  APPLICATION_RESUME_SIGNED_URL_TTL_SECONDS,
  OPPORTUNITY_APPLICATION_FINAL_STATUSES,
  OPPORTUNITY_APPLICATION_STATUSES,
  OPPORTUNITY_BROWSE_LIMIT,
  TRACKED_APPLICATION_STATUSES,
  canPosterTransitionApplication,
  getAllowedPosterNextStatuses,
} from '../config/opportunities.js';
import Application from '../models/Application.js';
import JobListing from '../models/JobListing.js';
import Opportunity from '../models/Opportunity.js';
import Resume from '../models/Resume.js';
import ResumeAccessLog from '../models/ResumeAccessLog.js';
import SavedJob from '../models/SavedJob.js';
import AppError from '../utils/AppError.js';
import { parseHttpsUrl } from '../utils/sanitize.js';
import { notify } from './notifications/notify.js';
import {
  formatSafePoster,
  getBlockedPeerIdsSet,
  isBlockedBetween,
} from './opportunityService.js';
import defaultUploadService from './uploadService.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function formatTrackedApplication(doc) {
  const job = doc.job || {};
  return {
    id: doc._id.toString(),
    kind: 'tracked',
    status: doc.status,
    job: {
      title: job.title || '',
      company: job.company || '',
      location: job.location || '',
      redirectUrl: job.redirectUrl || '',
      source: job.source || 'manual',
      externalId: job.externalId || '',
      country: job.country || '',
    },
    statusHistory: Array.isArray(doc.statusHistory)
      ? doc.statusHistory.map((h) => ({
          status: h.status,
          at: h.at,
        }))
      : [],
    appliedAt: doc.appliedAt || null,
    notes: doc.notes || '',
    nextActionAt: doc.nextActionAt || null,
    version: doc.version || 1,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function buildFrozenProfileSnapshot(user) {
  const profile = user?.profile || {};
  const education = profile.education || {};
  const links = profile.links || {};
  const skills = Array.isArray(profile.skills) ? profile.skills : [];

  return {
    name: user.name || '',
    headline: profile.headline || '',
    education: {
      institution: education.institution || '',
      fieldOfStudy: education.fieldOfStudy || '',
      graduationYear: education.graduationYear ?? null,
    },
    skills: skills.map((s) => ({
      name: s.name,
      key: s.key,
      level: s.level || 'beginner',
      verified: Boolean(s.verified),
    })),
    links: {
      github: links.github || '',
      linkedin: links.linkedin || '',
      portfolio: links.portfolio || '',
    },
  };
}

function formatApplicantOwnApplication(doc, resumeLabelMap = new Map()) {
  const opp =
    doc.opportunity && typeof doc.opportunity === 'object' && doc.opportunity._id
      ? doc.opportunity
      : null;

  const oppPoster = opp?.poster && typeof opp.poster === 'object' ? opp.poster : null;
  const resumeId = doc.resume ? doc.resume.toString() : null;

  // Deliberately strip posterNotes — applicants must NEVER see posterNotes
  return {
    id: doc._id.toString(),
    kind: 'opportunity',
    opportunityId: opp ? opp._id.toString() : doc.opportunity?.toString() || null,
    opportunity: opp
      ? {
          id: opp._id.toString(),
          title: opp.title,
          organization: opp.organization || '',
          type: opp.type,
          workMode: opp.workMode,
          location: opp.location || '',
          status: opp.status,
          version: opp.version || 1,
          poster: oppPoster ? formatSafePoster(oppPoster) : null,
        }
      : null,
    status: doc.status,
    statusHistory: Array.isArray(doc.statusHistory)
      ? doc.statusHistory.map((h) => ({
          status: h.status,
          at: h.at,
        }))
      : [],
    coverNote: doc.coverNote || '',
    hasResume: Boolean(resumeId),
    resumeLabel: resumeId ? resumeLabelMap.get(resumeId) || 'Attached resume' : '',
    profileSnapshot: doc.profileSnapshot || {},
    appliedAt: doc.appliedAt || doc.createdAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function formatApplicationForPoster(doc) {
  const canDownloadResume =
    Boolean(doc.resume) &&
    doc.status !== 'withdrawn' &&
    doc.status !== 'rejected';

  // Strict privacy projection: ONLY profileSnapshot, coverNote, hasResume, status, history, dates, and poster's own posterNotes.
  // NEVER applicant email, other applications, saved jobs, tracker entries, or applicant private notes.
  return {
    id: doc._id.toString(),
    opportunityId: doc.opportunity?.toString(),
    status: doc.status,
    allowedNextStatuses: getAllowedPosterNextStatuses(doc.status),
    statusHistory: Array.isArray(doc.statusHistory)
      ? doc.statusHistory.map((h) => ({
          status: h.status,
          at: h.at,
        }))
      : [],
    profileSnapshot: doc.profileSnapshot || {},
    coverNote: doc.coverNote || '',
    hasResume: Boolean(doc.resume),
    canDownloadResume,
    posterNotes: doc.posterNotes || '',
    appliedAt: doc.appliedAt || doc.createdAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function createApplicationService({
  uploadService = defaultUploadService,
} = {}) {
  async function createTrackedApplication(user, payload) {
    const now = new Date();
    let jobSnapshot;

    if (payload.savedJobId) {
      const saved = await SavedJob.findOne({
        _id: payload.savedJobId,
        user: user._id,
      }).lean();

      if (!saved) {
        throw new AppError('Saved job not found.', 404, 'SAVED_JOB_NOT_FOUND');
      }

      const snap = saved.snapshot || {};
      const safeRedirect =
        snap.redirectUrl && parseHttpsUrl(snap.redirectUrl)
          ? snap.redirectUrl
          : '';

      jobSnapshot = {
        title: snap.title || 'Untitled job',
        company: snap.company || '',
        location: snap.location || '',
        redirectUrl: safeRedirect,
        source: 'adzuna',
        externalId: snap.externalId || saved.externalId,
        country: snap.country || saved.country || '',
      };
    } else if (payload.jobListingId) {
      const listing = await JobListing.findById(payload.jobListingId).lean();
      if (!listing) {
        throw new AppError('Job listing not found.', 404, 'JOB_NOT_FOUND');
      }

      const safeRedirect =
        listing.redirectUrl && parseHttpsUrl(listing.redirectUrl)
          ? listing.redirectUrl
          : '';

      jobSnapshot = {
        title: listing.title || 'Untitled job',
        company: listing.company || '',
        location: listing.location || '',
        redirectUrl: safeRedirect,
        source: 'adzuna',
        externalId: listing.externalId,
        country: listing.country || '',
      };
    } else {
      jobSnapshot = {
        title: payload.title,
        company: payload.company || '',
        location: payload.location || '',
        redirectUrl: payload.redirectUrl || '',
        source: 'manual',
        country: '',
      };
    }

    if (jobSnapshot.source === 'adzuna' && jobSnapshot.externalId) {
      const duplicate = await Application.exists({
        applicant: user._id,
        kind: 'tracked',
        'job.source': jobSnapshot.source,
        'job.country': jobSnapshot.country,
        'job.externalId': jobSnapshot.externalId,
      });

      if (duplicate) {
        throw new AppError(
          'This job is already in your application tracker.',
          409,
          'DUPLICATE_TRACKED_JOB',
        );
      }
    }

    const status = payload.status || 'saved';
    const nextActionAt = payload.nextActionAt
      ? new Date(payload.nextActionAt)
      : null;

    try {
      const created = await Application.create({
        applicant: user._id,
        kind: 'tracked',
        opportunity: null,
        job: jobSnapshot,
        status,
        statusHistory: [{ status, at: now, by: user._id }],
        appliedAt: status === 'applied' ? now : null,
        notes: payload.notes || '',
        nextActionAt,
      });

      return {
        application: formatTrackedApplication(created),
      };
    } catch (err) {
      if (err?.code === 11000) {
        throw new AppError(
          'This job is already in your application tracker.',
          409,
          'DUPLICATE_TRACKED_JOB',
        );
      }
      throw err;
    }
  }

  async function listApplications(user, { kind, status = '', page = 1 }) {
    const safePage = Math.max(1, Number(page) || 1);
    const limit = APPLICATION_LIST_LIMIT;
    const skip = (safePage - 1) * limit;

    const filter = {
      applicant: user._id,
      kind,
    };
    if (status) {
      filter.status = status;
    }

    if (kind === 'tracked') {
      const [total, docs] = await Promise.all([
        Application.countDocuments(filter),
        Application.find(filter)
          .sort({ updatedAt: -1 })
          .skip(skip)
          .limit(limit),
      ]);

      return {
        items: docs.map(formatTrackedApplication),
        pagination: {
          page: safePage,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      };
    }

    // kind === 'opportunity'
    const [total, docs] = await Promise.all([
      Application.countDocuments(filter),
      Application.find(filter)
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate({
          path: 'opportunity',
          select:
            '_id title organization type workMode location status version poster',
          populate: {
            path: 'poster',
            select:
              '_id name role profile.avatar.url profile.headline profile.mentor.expertise profile.mentor.yearsOfExperience',
          },
        }),
    ]);

    const resumeIds = docs.map((d) => d.resume).filter(Boolean);
    const resumes =
      resumeIds.length > 0
        ? await Resume.find({ _id: { $in: resumeIds }, user: user._id })
            .select('_id label')
            .lean()
        : [];
    const resumeLabelMap = new Map(
      resumes.map((r) => [r._id.toString(), r.label]),
    );

    return {
      items: docs.map((d) => formatApplicantOwnApplication(d, resumeLabelMap)),
      pagination: {
        page: safePage,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async function updateTrackedApplication(user, applicationId, payload) {
    const existing = await Application.findOne({
      _id: applicationId,
      applicant: user._id,
      kind: 'tracked',
    });

    if (!existing) {
      throw new AppError(
        'Tracked application not found.',
        404,
        'APPLICATION_NOT_FOUND',
      );
    }

    const now = new Date();
    const updates = {};

    if (payload.notes !== undefined) {
      updates.notes = payload.notes;
    }
    if (payload.nextActionAt !== undefined) {
      updates.nextActionAt = payload.nextActionAt
        ? new Date(payload.nextActionAt)
        : null;
    }

    const statusChanged =
      payload.status !== undefined && payload.status !== existing.status;

    if (statusChanged) {
      updates.status = payload.status;
      if (payload.status === 'applied' && !existing.appliedAt) {
        updates.appliedAt = now;
      }
    }

    const mongoUpdate = {
      $set: updates,
      $inc: { version: 1 },
    };
    if (statusChanged) {
      mongoUpdate.$push = {
        statusHistory: { status: payload.status, at: now, by: user._id },
      };
    }

    const updated = await Application.findOneAndUpdate(
      { _id: existing._id, applicant: user._id, kind: 'tracked' },
      mongoUpdate,
      { returnDocument: 'after', runValidators: true },
    );

    return {
      application: formatTrackedApplication(updated),
    };
  }

  async function deleteTrackedApplication(user, applicationId) {
    const deleted = await Application.findOneAndDelete({
      _id: applicationId,
      applicant: user._id,
      kind: 'tracked',
    });

    if (!deleted) {
      throw new AppError(
        'Tracked application not found.',
        404,
        'APPLICATION_NOT_FOUND',
      );
    }

    return {
      deleted: true,
      id: deleted._id.toString(),
    };
  }

  async function applyToOpportunity(
    user,
    opportunityId,
    { coverNote = '', resumeId = null } = {},
  ) {
    if (user.role !== 'learner') {
      throw new AppError(
        'Mentors cannot apply to opportunities. Switch to learner or track external jobs instead.',
        403,
        'LEARNERS_ONLY',
      );
    }

    const opp = await Opportunity.findById(opportunityId);
    if (!opp || opp.status === 'removed' || opp.status === 'draft') {
      throw new AppError('Opportunity not found.', 404, 'OPPORTUNITY_NOT_FOUND');
    }

    const posterId = opp.poster.toString();
    if (posterId === user._id.toString()) {
      throw new AppError('Opportunity not found.', 404, 'OPPORTUNITY_NOT_FOUND');
    }

    const blocked = await isBlockedBetween(user._id, posterId);
    if (blocked) {
      throw new AppError('Opportunity not found.', 404, 'OPPORTUNITY_NOT_FOUND');
    }

    if (opp.status !== 'open') {
      throw new AppError(
        opp.status === 'filled'
          ? 'This opportunity has already been filled.'
          : 'This opportunity is closed for new applications.',
        409,
        'OPPORTUNITY_NOT_OPEN',
      );
    }

    const now = new Date();
    if (opp.applyDeadline && new Date(opp.applyDeadline) <= now) {
      throw new AppError(
        'The application deadline for this opportunity has passed.',
        409,
        'DEADLINE_PASSED',
      );
    }

    const existingActive = await Application.exists({
      applicant: user._id,
      kind: 'opportunity',
      opportunity: opp._id,
      status: { $ne: 'withdrawn' },
    });
    if (existingActive) {
      throw new AppError(
        'You have already applied to this opportunity.',
        409,
        'ALREADY_APPLIED',
      );
    }

    const dayAgo = new Date(now.getTime() - MS_PER_DAY);
    const [dailyCount, activeCount] = await Promise.all([
      Application.countDocuments({
        applicant: user._id,
        kind: 'opportunity',
        createdAt: { $gte: dayAgo },
      }),
      Application.countDocuments({
        applicant: user._id,
        kind: 'opportunity',
        status: { $in: ['submitted', 'under_review', 'shortlisted', 'interview', 'offered'] },
      }),
    ]);

    if (dailyCount >= APPLICATION_DAILY_LIMIT) {
      throw new AppError(
        `Daily application limit reached (${APPLICATION_DAILY_LIMIT} per day). Please try again tomorrow.`,
        429,
        'APPLICATION_DAILY_LIMIT',
      );
    }

    if (activeCount >= APPLICATION_MAX_ACTIVE_PER_USER) {
      throw new AppError(
        `You have reached the limit of ${APPLICATION_MAX_ACTIVE_PER_USER} active opportunity applications.`,
        409,
        'ACTIVE_APPLICATION_LIMIT',
      );
    }

    let verifiedResumeId = null;
    let resumeLabel = '';
    if (resumeId) {
      const ownedResume = await Resume.findOne({
        _id: resumeId,
        user: user._id,
      })
        .select('_id label')
        .lean();
      if (!ownedResume) {
        throw new AppError(
          'Selected resume was not found on your account.',
          404,
          'RESUME_NOT_FOUND',
        );
      }
      verifiedResumeId = ownedResume._id;
      resumeLabel = ownedResume.label;
    }

    const profileSnapshot = buildFrozenProfileSnapshot(user);

    let created;
    try {
      created = await Application.create({
        applicant: user._id,
        kind: 'opportunity',
        opportunity: opp._id,
        status: 'submitted',
        statusHistory: [{ status: 'submitted', at: now, by: user._id }],
        appliedAt: now,
        coverNote: coverNote || '',
        resume: verifiedResumeId,
        profileSnapshot,
      });
    } catch (err) {
      if (err?.code === 11000) {
        throw new AppError(
          'You have already applied to this opportunity.',
          409,
          'ALREADY_APPLIED',
        );
      }
      throw err;
    }

    await Opportunity.updateOne(
      { _id: opp._id },
      { $inc: { applicantCount: 1 } },
    );

    notify({
      type: 'opportunity_application_received',
      userId: opp.poster,
      actor: user._id,
      data: {
        opportunityId: opp._id,
        opportunityTitle: opp.title,
        applicationId: created._id,
      },
    }).catch(() => {});

    const resumeMap = new Map();
    if (verifiedResumeId) {
      resumeMap.set(verifiedResumeId.toString(), resumeLabel);
    }

    const populated = await Application.findById(created._id).populate({
      path: 'opportunity',
      select:
        '_id title organization type workMode location status version poster',
      populate: {
        path: 'poster',
        select:
          '_id name role profile.avatar.url profile.headline profile.mentor.expertise profile.mentor.yearsOfExperience',
      },
    });

    return {
      application: formatApplicantOwnApplication(populated || created, resumeMap),
    };
  }

  async function withdrawApplication(user, applicationId) {
    const existing = await Application.findOne({
      _id: applicationId,
      applicant: user._id,
      kind: 'opportunity',
    });

    if (!existing) {
      throw new AppError('Application not found.', 404, 'APPLICATION_NOT_FOUND');
    }

    if (OPPORTUNITY_APPLICATION_FINAL_STATUSES.includes(existing.status)) {
      throw new AppError(
        `Cannot withdraw an application that is already ${existing.status}.`,
        409,
        'INVALID_STATUS_TRANSITION',
      );
    }

    const now = new Date();
    const updated = await Application.findOneAndUpdate(
      {
        _id: existing._id,
        applicant: user._id,
        kind: 'opportunity',
        status: { $nin: OPPORTUNITY_APPLICATION_FINAL_STATUSES },
      },
      {
        $set: { status: 'withdrawn' },
        $push: {
          statusHistory: { status: 'withdrawn', at: now, by: user._id },
        },
        $inc: { version: 1 },
      },
      { returnDocument: 'after' },
    ).populate({
      path: 'opportunity',
      select:
        '_id title organization type workMode location status version poster',
      populate: {
        path: 'poster',
        select:
          '_id name role profile.avatar.url profile.headline profile.mentor.expertise profile.mentor.yearsOfExperience',
      },
    });

    if (!updated) {
      throw new AppError(
        'Cannot withdraw this application.',
        409,
        'INVALID_STATUS_TRANSITION',
      );
    }

    await Opportunity.updateOne(
      { _id: existing.opportunity, applicantCount: { $gt: 0 } },
      { $inc: { applicantCount: -1 } },
    );

    return {
      application: formatApplicantOwnApplication(updated),
    };
  }

  async function listOpportunityApplicants(
    posterUser,
    opportunityId,
    { status = '', page = 1 } = {},
  ) {
    const opp = await Opportunity.findOne({
      _id: opportunityId,
      poster: posterUser._id,
      status: { $ne: 'removed' },
    });

    if (!opp) {
      throw new AppError('Opportunity not found.', 404, 'OPPORTUNITY_NOT_FOUND');
    }

    const blockedIds = await getBlockedPeerIdsSet(posterUser._id);
    const filter = {
      kind: 'opportunity',
      opportunity: opp._id,
    };
    if (status) {
      filter.status = status;
    }
    if (blockedIds.size > 0) {
      filter.applicant = { $nin: Array.from(blockedIds) };
    }

    const safePage = Math.max(1, Number(page) || 1);
    const limit = OPPORTUNITY_BROWSE_LIMIT;
    const skip = (safePage - 1) * limit;

    const [total, docs] = await Promise.all([
      Application.countDocuments(filter),
      Application.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
    ]);

    return {
      items: docs.map(formatApplicationForPoster),
      pagination: {
        page: safePage,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async function loadOwnedOpportunityApplication(posterUser, applicationId) {
    const appDoc = await Application.findOne({
      _id: applicationId,
      kind: 'opportunity',
    });

    if (!appDoc || !appDoc.opportunity) {
      throw new AppError('Application not found.', 404, 'APPLICATION_NOT_FOUND');
    }

    const opp = await Opportunity.findOne({
      _id: appDoc.opportunity,
      poster: posterUser._id,
      status: { $ne: 'removed' },
    });

    if (!opp) {
      throw new AppError('Application not found.', 404, 'APPLICATION_NOT_FOUND');
    }

    const blocked = await isBlockedBetween(posterUser._id, appDoc.applicant);
    if (blocked) {
      throw new AppError('Application not found.', 404, 'APPLICATION_NOT_FOUND');
    }

    return { appDoc, opp };
  }

  async function updateOpportunityApplicationStatus(
    posterUser,
    applicationId,
    { status, note },
  ) {
    const { appDoc, opp } = await loadOwnedOpportunityApplication(
      posterUser,
      applicationId,
    );

    if (!canPosterTransitionApplication(appDoc.status, status)) {
      throw new AppError(
        `Cannot transition application from "${appDoc.status}" to "${status}".`,
        422,
        'INVALID_STATUS_TRANSITION',
      );
    }

    const now = new Date();
    const setFields = { status };
    if (note !== undefined) {
      setFields.posterNotes = note;
    }

    const updated = await Application.findOneAndUpdate(
      { _id: appDoc._id, status: appDoc.status },
      {
        $set: setFields,
        $push: {
          statusHistory: { status, at: now, by: posterUser._id },
        },
        $inc: { version: 1 },
      },
      { returnDocument: 'after' },
    );

    if (!updated) {
      throw new AppError(
        'Application status changed concurrently. Please refresh.',
        409,
        'VERSION_CONFLICT',
      );
    }

    // Never include posterNotes in notification data or email body
    notify({
      type: 'application_status_changed',
      userId: appDoc.applicant,
      actor: posterUser._id,
      data: {
        applicationId: appDoc._id,
        opportunityId: opp._id,
        opportunityTitle: opp.title,
        status,
      },
    }).catch(() => {});

    return {
      application: formatApplicationForPoster(updated),
    };
  }

  async function updatePosterNotes(
    posterUser,
    applicationId,
    { posterNotes },
  ) {
    const { appDoc } = await loadOwnedOpportunityApplication(
      posterUser,
      applicationId,
    );

    const updated = await Application.findByIdAndUpdate(
      appDoc._id,
      { $set: { posterNotes: posterNotes || '' } },
      { returnDocument: 'after' },
    );

    return {
      application: formatApplicationForPoster(updated),
    };
  }

  async function getApplicationResumeSignedUrl(posterUser, applicationId) {
    const { appDoc, opp } = await loadOwnedOpportunityApplication(
      posterUser,
      applicationId,
    );

    if (!appDoc.resume) {
      throw new AppError(
        'No resume was attached to this application.',
        404,
        'RESUME_NOT_FOUND',
      );
    }

    if (appDoc.status === 'withdrawn' || appDoc.status === 'rejected') {
      throw new AppError(
        'Resume access is revoked for withdrawn or rejected applications.',
        403,
        'RESUME_ACCESS_REVOKED',
      );
    }

    const resume = await Resume.findById(appDoc.resume)
      .select('_id file.publicId file.originalName')
      .lean();
    if (!resume || !resume.file?.publicId) {
      throw new AppError(
        'Attached resume is no longer available.',
        404,
        'RESUME_NOT_FOUND',
      );
    }

    const { url, expiresAt } = uploadService.generateResumeSignedUrl(
      resume.file.publicId,
      APPLICATION_RESUME_SIGNED_URL_TTL_SECONDS,
    );

    const accessedAt = new Date();
    await ResumeAccessLog.create({
      application: appDoc._id,
      opportunity: opp._id,
      resume: resume._id,
      accessedBy: posterUser._id,
      accessedAt,
    });

    logger.info(
      {
        event: 'application_resume_download_url',
        applicationId: appDoc._id.toString(),
        opportunityId: opp._id.toString(),
        resumeId: resume._id.toString(),
        accessedBy: posterUser._id.toString(),
        accessedAt: accessedAt.toISOString(),
      },
      'Poster generated signed resume download URL',
    );

    return {
      url,
      expiresAt,
      originalName: resume.file?.originalName || 'resume',
    };
  }

  async function getApplicationSummary(user) {
    const [trackedRows, oppRows] = await Promise.all([
      Application.aggregate([
        { $match: { applicant: user._id, kind: 'tracked' } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Application.aggregate([
        { $match: { applicant: user._id, kind: 'opportunity' } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);

    const trackedByStatus = {};
    for (const s of TRACKED_APPLICATION_STATUSES) trackedByStatus[s] = 0;
    let trackedTotal = 0;
    for (const row of trackedRows) {
      if (Object.prototype.hasOwnProperty.call(trackedByStatus, row._id)) {
        trackedByStatus[row._id] = row.count;
      }
      trackedTotal += row.count;
    }

    const oppByStatus = {};
    for (const s of OPPORTUNITY_APPLICATION_STATUSES) oppByStatus[s] = 0;
    let oppTotal = 0;
    for (const row of oppRows) {
      if (Object.prototype.hasOwnProperty.call(oppByStatus, row._id)) {
        oppByStatus[row._id] = row.count;
      }
      oppTotal += row.count;
    }

    let mentorSummary = null;
    if (user.role === 'mentor') {
      const openOpps = await Opportunity.find({
        poster: user._id,
        status: 'open',
      })
        .select('_id')
        .lean();

      const openOppIds = openOpps.map((o) => o._id);
      const newApplicantsCount =
        openOppIds.length > 0
          ? await Application.countDocuments({
              kind: 'opportunity',
              opportunity: { $in: openOppIds },
              status: 'submitted',
            })
          : 0;

      mentorSummary = {
        openPostsCount: openOppIds.length,
        newApplicantsCount,
      };
    }

    return {
      tracked: {
        total: trackedTotal,
        byStatus: trackedByStatus,
      },
      opportunity: {
        total: oppTotal,
        byStatus: oppByStatus,
      },
      hasAnyData: trackedTotal > 0 || oppTotal > 0,
      mentor: mentorSummary,
    };
  }

  return {
    createTrackedApplication,
    listApplications,
    updateTrackedApplication,
    deleteTrackedApplication,
    applyToOpportunity,
    withdrawApplication,
    listOpportunityApplicants,
    updateOpportunityApplicationStatus,
    updatePosterNotes,
    getApplicationResumeSignedUrl,
    getApplicationSummary,
  };
}

const defaultApplicationService = createApplicationService();

export default defaultApplicationService;
