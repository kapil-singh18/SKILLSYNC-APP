import Application from '../models/Application.js';
import AssessmentAttempt from '../models/AssessmentAttempt.js';
import Block from '../models/Block.js';
import Connection from '../models/Connection.js';
import JobListing from '../models/JobListing.js';
import JobSearchCache from '../models/JobSearchCache.js';
import MentorSettings from '../models/MentorSettings.js';
import Notification from '../models/Notification.js';
import Opportunity from '../models/Opportunity.js';
import Project from '../models/Project.js';
import Report from '../models/Report.js';
import Resume from '../models/Resume.js';
import Roadmap from '../models/Roadmap.js';
import SavedJob from '../models/SavedJob.js';
import Session from '../models/Session.js';
import Task from '../models/Task.js';
import User from '../models/User.js';
import { scorePeer } from './matching/score.js';
import { calculateCompleteness, formatOnboarding } from './profileService.js';

export const DASHBOARD_SECTION_TIMEOUT_MS = 4000;

function withTimeout(promise, ms) {
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('Dashboard section timed out');
      err.code = 'SECTION_TIMEOUT';
      reject(err);
    }, ms);
    if (typeof timer.unref === 'function') timer.unref();
  });

  Promise.resolve(promise).catch(() => {});

  return Promise.race([Promise.resolve(promise), timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function runSection(fn, timeoutMs) {
  try {
    const data = await withTimeout(fn(), timeoutMs);
    return { ok: true, data };
  } catch (err) {
    const code =
      err?.code === 'SECTION_TIMEOUT' ? 'SECTION_TIMEOUT' : 'SECTION_ERROR';
    return { ok: false, error: { code } };
  }
}

async function loadProfileSection(user) {
  const completeness = calculateCompleteness(user);
  const onboarding = formatOnboarding(user);
  const profile = user.profile || {};
  const skills = Array.isArray(profile.skills) ? profile.skills : [];
  const verifiedSkillsCount = skills.filter((s) => Boolean(s.verified)).length;

  const [hasResume, hasRoadmap, hasAssessment] = await Promise.all([
    Resume.exists({ user: user._id }),
    Roadmap.exists({ user: user._id }),
    AssessmentAttempt.exists({ user: user._id, status: 'submitted' }),
  ]);

  return {
    id: user._id.toString(),
    name: user.name,
    role: user.role,
    avatarUrl: profile.avatar?.url || '',
    headline: profile.headline || '',
    timezone: profile.timezone || 'UTC',
    onboarding,
    completeness,
    skillsCount: skills.length,
    verifiedSkillsCount,
    checklist: {
      profileReady: completeness.percent >= 70,
      hasSkills: skills.length >= 3,
      hasAssessment: Boolean(hasAssessment),
      hasRoadmap: Boolean(hasRoadmap),
      hasResume: Boolean(hasResume),
    },
  };
}

async function loadStatsSection(user) {
  const now = new Date();
  const skills = Array.isArray(user.profile?.skills) ? user.profile.skills : [];
  const verifiedSkills = skills.filter((s) => Boolean(s.verified)).length;
  const completeness = calculateCompleteness(user);

  const [connections, activeRoadmaps, upcomingSessions, openTasks, openApplications] =
    await Promise.all([
      Connection.countDocuments({
        status: 'accepted',
        $or: [{ requester: user._id }, { recipient: user._id }],
      }),
      Roadmap.countDocuments({ user: user._id, status: 'active' }),
      Session.countDocuments({
        status: { $in: ['requested', 'confirmed'] },
        startsAt: { $gte: now },
        $or: [{ mentor: user._id }, { learner: user._id }],
      }),
      Task.countDocuments({
        assignee: user._id,
        column: { $in: ['todo', 'in_progress'] },
      }),
      Application.countDocuments({
        applicant: user._id,
        status: {
          $in: [
            'saved',
            'applied',
            'screening',
            'interview',
            'submitted',
            'reviewing',
            'shortlisted',
          ],
        },
      }),
    ]);

  return {
    completenessPercent: completeness.percent,
    verifiedSkills,
    totalSkills: skills.length,
    connections,
    activeRoadmaps,
    upcomingSessions,
    openTasks,
    openApplications,
  };
}

async function loadLearningSection(user) {
  const [roadmaps, recentAttempts] = await Promise.all([
    Roadmap.find({ user: user._id })
      .sort({ updatedAt: -1 })
      .limit(3)
      .select('_id title goal status durationWeeks targetDate progress phases')
      .lean(),
    AssessmentAttempt.find({ user: user._id, status: 'submitted' })
      .sort({ submittedAt: -1 })
      .limit(3)
      .select('_id skillName skillKey level percent passed submittedAt')
      .lean(),
  ]);

  const activeRoadmaps = roadmaps.map((rm) => {
    let nextStep = null;
    if (Array.isArray(rm.phases)) {
      for (const phase of rm.phases) {
        const step = Array.isArray(phase.steps)
          ? phase.steps.find((s) => !s.completed)
          : null;
        if (step) {
          nextStep = {
            title: step.title,
            phaseTitle: phase.title,
            estimatedHours: step.estimatedHours,
            plannedWeek: step.plannedWeek,
          };
          break;
        }
      }
    }
    return {
      id: rm._id.toString(),
      title: rm.title,
      goal: rm.goal,
      status: rm.status,
      durationWeeks: rm.durationWeeks,
      targetDate: rm.targetDate || null,
      progress: {
        completedSteps: rm.progress?.completedSteps || 0,
        totalSteps: rm.progress?.totalSteps || 0,
        percent: rm.progress?.percent || 0,
      },
      nextStep,
    };
  });

  const skills = Array.isArray(user.profile?.skills) ? user.profile.skills : [];
  const unverifiedSkills = skills
    .filter((s) => !s.verified)
    .slice(0, 4)
    .map((s) => ({
      key: s.key,
      name: s.name,
      level: s.level,
    }));

  return {
    roadmaps: activeRoadmaps,
    recentAssessments: recentAttempts.map((a) => ({
      id: a._id.toString(),
      skillName: a.skillName,
      skillKey: a.skillKey,
      level: a.level,
      percent: a.percent ?? 0,
      passed: Boolean(a.passed),
      submittedAt: a.submittedAt || null,
    })),
    unverifiedSkills,
  };
}

async function loadMatchesSection(user) {
  const [blocks, connections] = await Promise.all([
    Block.find({ $or: [{ blocker: user._id }, { blocked: user._id }] })
      .select('blocker blocked')
      .lean(),
    Connection.find({
      status: { $in: ['pending', 'accepted'] },
      $or: [{ requester: user._id }, { recipient: user._id }],
    })
      .select('requester recipient')
      .lean(),
  ]);

  const excludeSet = new Set([user._id.toString()]);
  for (const b of blocks) {
    if (b.blocker) excludeSet.add(b.blocker.toString());
    if (b.blocked) excludeSet.add(b.blocked.toString());
  }
  for (const c of connections) {
    if (c.requester) excludeSet.add(c.requester.toString());
    if (c.recipient) excludeSet.add(c.recipient.toString());
  }

  const candidates = await User.find({
    _id: { $nin: Array.from(excludeSet) },
    isActive: true,
    emailVerified: true,
    role: { $in: ['learner', 'mentor'] },
    'profile.isDiscoverable': true,
  })
    .select(
      '_id name role profile.headline profile.avatar.url profile.skills profile.interests profile.learningGoals profile.availability profile.timezone',
    )
    .sort({ lastLoginAt: -1, updatedAt: -1 })
    .limit(20)
    .lean();

  const scored = candidates
    .map((candidate) => {
      const match = scorePeer(user, candidate);
      return {
        id: candidate._id.toString(),
        name: candidate.name,
        role: candidate.role,
        headline: candidate.profile?.headline || '',
        avatarUrl: candidate.profile?.avatar?.url || '',
        score: match.score,
        sharedSkills: Array.isArray(match.sharedSkills)
          ? match.sharedSkills.slice(0, 3)
          : [],
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  return { peers: scored };
}

async function loadJobsSection(user) {
  // Strictly reads from JobSearchCache + JobListing + SavedJob — zero live Adzuna calls.
  const [savedDocs, latestCaches] = await Promise.all([
    SavedJob.find({ user: user._id })
      .sort({ savedAt: -1 })
      .limit(3)
      .select('_id country externalId savedAt snapshot')
      .lean(),
    JobSearchCache.find({})
      .sort({ createdAt: -1 })
      .limit(2)
      .select('country jobIds createdAt')
      .lean(),
  ]);

  const cachedIds = [];
  for (const cache of latestCaches) {
    if (Array.isArray(cache.jobIds)) {
      for (const id of cache.jobIds) {
        if (id && cachedIds.length < 6) {
          cachedIds.push(id);
        }
      }
    }
  }

  let cachedJobs = [];
  if (cachedIds.length > 0) {
    const listings = await JobListing.find({
      _id: { $in: cachedIds },
      expiresAt: { $gt: new Date() },
    })
      .limit(3)
      .select('_id externalId country title company location contractTime postedAt')
      .lean();

    cachedJobs = listings.map((job) => ({
      id: job._id.toString(),
      externalId: job.externalId,
      country: job.country,
      title: job.title,
      company: job.company || '',
      location: job.location || '',
      contractTime: job.contractTime || '',
      postedAt: job.postedAt || null,
    }));
  }

  const saved = savedDocs.map((s) => ({
    id: s._id.toString(),
    externalId: s.externalId,
    country: s.country,
    title: s.snapshot?.title || '',
    company: s.snapshot?.company || '',
    location: s.snapshot?.location || '',
    savedAt: s.savedAt || null,
  }));

  return { saved, cached: cachedJobs };
}

async function loadSessionSection(user) {
  const now = new Date();
  const next = await Session.findOne({
    status: { $in: ['requested', 'confirmed'] },
    startsAt: { $gte: now },
    $or: [{ mentor: user._id }, { learner: user._id }],
  })
    .sort({ startsAt: 1 })
    .populate('mentor', 'name profile.avatar.url profile.headline')
    .populate('learner', 'name profile.avatar.url profile.headline')
    .select('_id mentor learner startsAt endsAt topic status meetingLink')
    .lean();

  if (!next) {
    return { next: null };
  }

  const isMentor = next.mentor?._id?.toString() === user._id.toString();
  const counterpart = isMentor ? next.learner : next.mentor;

  return {
    next: {
      id: next._id.toString(),
      topic: next.topic,
      status: next.status,
      startsAt: next.startsAt,
      endsAt: next.endsAt,
      hasMeetingLink: Boolean(next.meetingLink),
      role: isMentor ? 'mentor' : 'learner',
      withUser: counterpart
        ? {
            id: counterpart._id.toString(),
            name: counterpart.name,
            avatarUrl: counterpart.profile?.avatar?.url || '',
            headline: counterpart.profile?.headline || '',
          }
        : null,
    },
  };
}

async function loadTasksSection(user) {
  const [tasks, projects] = await Promise.all([
    Task.find({
      assignee: user._id,
      column: { $in: ['todo', 'in_progress'] },
    })
      .sort({ dueDate: 1, updatedAt: -1 })
      .limit(5)
      .populate('project', 'title')
      .select('_id number title column priority dueDate project')
      .lean(),
    Project.countDocuments({
      'members.user': user._id,
      status: 'active',
    }),
  ]);

  return {
    activeProjectsCount: projects,
    items: tasks.map((t) => ({
      id: t._id.toString(),
      number: t.number,
      title: t.title,
      column: t.column,
      priority: t.priority,
      dueDate: t.dueDate || null,
      projectId: t.project?._id?.toString() || '',
      projectTitle: t.project?.title || '',
    })),
  };
}

async function loadApplicationsSection(user) {
  const [grouped, recent] = await Promise.all([
    Application.aggregate([
      { $match: { applicant: user._id } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Application.find({ applicant: user._id })
      .sort({ updatedAt: -1 })
      .limit(3)
      .populate('opportunity', 'title organization')
      .select('_id kind status updatedAt job.title job.company opportunity')
      .lean(),
  ]);

  const byStatus = {};
  let total = 0;
  for (const row of grouped) {
    byStatus[row._id] = row.count;
    total += row.count;
  }

  return {
    total,
    byStatus,
    recent: recent.map((app) => ({
      id: app._id.toString(),
      kind: app.kind,
      status: app.status,
      title:
        app.kind === 'opportunity'
          ? app.opportunity?.title || 'Opportunity'
          : app.job?.title || 'Tracked job',
      organization:
        app.kind === 'opportunity'
          ? app.opportunity?.organization || ''
          : app.job?.company || '',
      updatedAt: app.updatedAt,
    })),
  };
}

async function loadActivitySection(user) {
  const notifications = await Notification.find({ user: user._id })
    .sort({ createdAt: -1 })
    .limit(6)
    .select('_id type category title body link readAt createdAt')
    .lean();

  return {
    items: notifications.map((n) => ({
      id: n._id.toString(),
      type: n.type,
      category: n.category,
      title: n.title,
      body: n.body,
      link: n.link,
      read: Boolean(n.readAt),
      createdAt: n.createdAt,
    })),
  };
}

async function loadMentorDeskSection(user) {
  const now = new Date();
  const [pendingSessions, upcomingConfirmed, postedOpportunities, settings] =
    await Promise.all([
      Session.countDocuments({
        mentor: user._id,
        status: 'requested',
        startsAt: { $gte: now },
      }),
      Session.countDocuments({
        mentor: user._id,
        status: 'confirmed',
        startsAt: { $gte: now },
      }),
      Opportunity.find({ poster: user._id })
        .sort({ updatedAt: -1 })
        .limit(10)
        .select('_id status applicantCount')
        .lean(),
      MentorSettings.findOne({ mentor: user._id })
        .select('acceptingBookings')
        .lean(),
    ]);

  const activeOppIds = postedOpportunities.map((o) => o._id);
  const pendingApplicants =
    activeOppIds.length > 0
      ? await Application.countDocuments({
          kind: 'opportunity',
          opportunity: { $in: activeOppIds },
          status: { $in: ['submitted', 'reviewing'] },
        })
      : 0;

  return {
    acceptingBookings: Boolean(settings?.acceptingBookings),
    pendingSessions,
    upcomingConfirmed,
    openOpportunities: postedOpportunities.filter((o) => o.status === 'open')
      .length,
    pendingApplicants,
  };
}

async function loadAdminSection() {
  const [openReports, totalUsers, activeOpportunities] = await Promise.all([
    Report.countDocuments({ status: 'open' }),
    User.countDocuments({ isActive: true }),
    Opportunity.countDocuments({ status: 'open' }),
  ]);

  return {
    openReports,
    totalUsers,
    activeOpportunities,
  };
}

export function createDashboardService({
  sectionTimeoutMs = DASHBOARD_SECTION_TIMEOUT_MS,
  sectionRunners = {},
} = {}) {
  return {
    async getSummary(user) {
      const runners = {
        profile: () =>
          sectionRunners.profile
            ? sectionRunners.profile(user)
            : loadProfileSection(user),
        stats: () =>
          sectionRunners.stats
            ? sectionRunners.stats(user)
            : loadStatsSection(user),
        learning: () =>
          sectionRunners.learning
            ? sectionRunners.learning(user)
            : loadLearningSection(user),
        matches: () =>
          sectionRunners.matches
            ? sectionRunners.matches(user)
            : loadMatchesSection(user),
        jobs: () =>
          sectionRunners.jobs
            ? sectionRunners.jobs(user)
            : loadJobsSection(user),
        session: () =>
          sectionRunners.session
            ? sectionRunners.session(user)
            : loadSessionSection(user),
        tasks: () =>
          sectionRunners.tasks
            ? sectionRunners.tasks(user)
            : loadTasksSection(user),
        applications: () =>
          sectionRunners.applications
            ? sectionRunners.applications(user)
            : loadApplicationsSection(user),
        activity: () =>
          sectionRunners.activity
            ? sectionRunners.activity(user)
            : loadActivitySection(user),
      };

      const tasks = [
        runSection(runners.profile, sectionTimeoutMs),
        runSection(runners.stats, sectionTimeoutMs),
        runSection(runners.learning, sectionTimeoutMs),
        runSection(runners.matches, sectionTimeoutMs),
        runSection(runners.jobs, sectionTimeoutMs),
        runSection(runners.session, sectionTimeoutMs),
        runSection(runners.tasks, sectionTimeoutMs),
        runSection(runners.applications, sectionTimeoutMs),
        runSection(runners.activity, sectionTimeoutMs),
      ];

      const isMentor = user.role === 'mentor';
      const isAdmin = user.role === 'admin';

      if (isMentor) {
        tasks.push(
          runSection(
            () =>
              sectionRunners.mentorDesk
                ? sectionRunners.mentorDesk(user)
                : loadMentorDeskSection(user),
            sectionTimeoutMs,
          ),
        );
      }
      if (isAdmin) {
        tasks.push(
          runSection(
            () =>
              sectionRunners.admin
                ? sectionRunners.admin(user)
                : loadAdminSection(user),
            sectionTimeoutMs,
          ),
        );
      }

      const results = await Promise.all(tasks);
      let idx = 0;
      const summary = {
        profile: results[idx++],
        stats: results[idx++],
        learning: results[idx++],
        matches: results[idx++],
        jobs: results[idx++],
        session: results[idx++],
        tasks: results[idx++],
        applications: results[idx++],
        activity: results[idx++],
      };

      if (isMentor) {
        summary.mentorDesk = results[idx++];
      }
      if (isAdmin) {
        summary.admin = results[idx];
      }

      return summary;
    },
  };
}

const dashboardService = createDashboardService();

export default dashboardService;
