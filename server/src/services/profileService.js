import Block from '../models/Block.js';
import MentorSettings from '../models/MentorSettings.js';
import Skill from '../models/Skill.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { isMentorBookingsOpen } from './sessionService.js';
import {
  dedupeStrings,
  escapeRegex,
  sanitizeMultilineText,
  sanitizeText,
  slugifySkill,
} from '../utils/sanitize.js';

/**
 * Profile Completeness Weights (documented contract):
 *
 * Base criteria (Learners & Mentors — 100 points total for learners):
 *   1. avatar           (10 pts) - Uploaded profile photo URL is present
 *   2. headline         (10 pts) - Headline has >= 5 characters
 *   3. bio              (10 pts) - Bio has >= 20 characters
 *   4. locationTimezone (5  pts) - Both location and IANA timezone are set
 *   5. education        (10 pts) - Institution and field of study are set
 *   6. skills           (20 pts) - At least 3 skills listed
 *   7. interests        (10 pts) - At least 2 interests listed
 *   8. learningGoals    (10 pts) - At least 1 learning goal listed
 *   9. availability     (10 pts) - At least 3 availability slots selected
 *  10. links            (5  pts) - At least 1 external link (GitHub, LinkedIn, or portfolio)
 *
 * Mentor additions (additional 20 points when user.role === 'mentor', total max 120):
 *  11. mentorExpertise  (10 pts) - At least 1 mentoring expertise area
 *  12. mentorStatement  (10 pts) - Mentor statement has >= 30 characters
 *
 * Final percentage = Math.round((earnedWeight / totalWeight) * 100), clamped 0..100.
 * Missing items are ordered by highest weight first to guide the next action.
 */
export function calculateCompleteness(user) {
  const profile = user?.profile || {};
  const education = profile.education || {};
  const links = profile.links || {};
  const mentor = profile.mentor || {};

  const checks = [
    {
      key: 'skills',
      label: 'Add at least 3 skills',
      weight: 20,
      tab: 'skills',
      complete: Array.isArray(profile.skills) && profile.skills.length >= 3,
    },
    {
      key: 'avatar',
      label: 'Upload a profile photo',
      weight: 10,
      tab: 'profile',
      complete: Boolean(profile.avatar?.url),
    },
    {
      key: 'headline',
      label: 'Add a short headline',
      weight: 10,
      tab: 'profile',
      complete: typeof profile.headline === 'string' && profile.headline.trim().length >= 5,
    },
    {
      key: 'bio',
      label: 'Write a short bio',
      weight: 10,
      tab: 'profile',
      complete: typeof profile.bio === 'string' && profile.bio.trim().length >= 20,
    },
    {
      key: 'education',
      label: 'Add your education details',
      weight: 10,
      tab: 'profile',
      complete: Boolean(
        education.institution?.trim() && education.fieldOfStudy?.trim(),
      ),
    },
    {
      key: 'interests',
      label: 'Add at least 2 interests',
      weight: 10,
      tab: 'skills',
      complete: Array.isArray(profile.interests) && profile.interests.length >= 2,
    },
    {
      key: 'learningGoals',
      label: 'Set at least 1 learning goal',
      weight: 10,
      tab: 'skills',
      complete:
        Array.isArray(profile.learningGoals) && profile.learningGoals.length >= 1,
    },
    {
      key: 'availability',
      label: 'Select at least 3 availability slots',
      weight: 10,
      tab: 'availability',
      complete:
        Array.isArray(profile.availability) && profile.availability.length >= 3,
    },
    {
      key: 'locationTimezone',
      label: 'Set your location and timezone',
      weight: 5,
      tab: 'profile',
      complete: Boolean(profile.location?.trim() && profile.timezone?.trim()),
    },
    {
      key: 'links',
      label: 'Add a GitHub, LinkedIn, or portfolio link',
      weight: 5,
      tab: 'profile',
      complete: Boolean(
        links.github?.trim() || links.linkedin?.trim() || links.portfolio?.trim(),
      ),
    },
  ];

  if (user?.role === 'mentor') {
    checks.push(
      {
        key: 'mentorExpertise',
        label: 'Add at least 1 mentoring expertise area',
        weight: 10,
        tab: 'mentoring',
        complete:
          Array.isArray(mentor.expertise) && mentor.expertise.length >= 1,
      },
      {
        key: 'mentorStatement',
        label: 'Write a mentoring statement (30+ characters)',
        weight: 10,
        tab: 'mentoring',
        complete:
          typeof mentor.statement === 'string' &&
          mentor.statement.trim().length >= 30,
      },
    );
  }

  let totalWeight = 0;
  let earnedWeight = 0;
  const missing = [];

  for (const check of checks) {
    totalWeight += check.weight;
    if (check.complete) {
      earnedWeight += check.weight;
    } else {
      missing.push({
        key: check.key,
        label: check.label,
        weight: check.weight,
        tab: check.tab,
      });
    }
  }

  missing.sort((a, b) => b.weight - a.weight);

  const percent =
    totalWeight > 0
      ? Math.min(100, Math.max(0, Math.round((earnedWeight / totalWeight) * 100)))
      : 0;

  return {
    percent,
    missing,
  };
}

export function formatOwnProfile(user) {
  const profile = user.profile || {};
  const education = profile.education || {};
  const links = profile.links || {};
  const avatar = profile.avatar || {};
  const mentor = profile.mentor || {};

  return {
    headline: profile.headline || '',
    bio: profile.bio || '',
    location: profile.location || '',
    timezone: profile.timezone || '',
    education: {
      institution: education.institution || '',
      fieldOfStudy: education.fieldOfStudy || '',
      graduationYear: education.graduationYear ?? null,
    },
    skills: Array.isArray(profile.skills)
      ? profile.skills.map((skill) => ({
          name: skill.name,
          key: skill.key,
          level: skill.level,
          verified: Boolean(skill.verified),
          verifiedAt: skill.verifiedAt || null,
        }))
      : [],
    interests: Array.isArray(profile.interests) ? [...profile.interests] : [],
    learningGoals: Array.isArray(profile.learningGoals)
      ? [...profile.learningGoals]
      : [],
    availability: Array.isArray(profile.availability)
      ? profile.availability.map((item) => ({
          day: item.day,
          slot: item.slot,
        }))
      : [],
    links: {
      github: links.github || '',
      linkedin: links.linkedin || '',
      portfolio: links.portfolio || '',
    },
    avatar: {
      url: avatar.url || '',
    },
    isDiscoverable:
      typeof profile.isDiscoverable === 'boolean' ? profile.isDiscoverable : true,
    mentor: {
      expertise: Array.isArray(mentor.expertise) ? [...mentor.expertise] : [],
      yearsOfExperience: mentor.yearsOfExperience ?? null,
      statement: mentor.statement || '',
      acceptingMentees:
        typeof mentor.acceptingMentees === 'boolean'
          ? mentor.acceptingMentees
          : true,
    },
  };
}

function buildMentorValidationDetails(mentorData) {
  const missing = [];
  if (!Array.isArray(mentorData.expertise) || mentorData.expertise.length < 1) {
    missing.push({
      location: 'body',
      field: 'mentor.expertise',
      message: 'At least 1 area of expertise is required to become a mentor',
    });
  }
  if (
    mentorData.yearsOfExperience === null ||
    mentorData.yearsOfExperience === undefined ||
    typeof mentorData.yearsOfExperience !== 'number' ||
    Number.isNaN(mentorData.yearsOfExperience)
  ) {
    missing.push({
      location: 'body',
      field: 'mentor.yearsOfExperience',
      message: 'Years of experience is required to become a mentor',
    });
  }
  if (!mentorData.statement || mentorData.statement.trim().length < 30) {
    missing.push({
      location: 'body',
      field: 'mentor.statement',
      message: 'Mentor statement must be at least 30 characters',
    });
  }
  return missing;
}

function normalizeMentorPayload(incoming, existing = {}) {
  const rawExpertise =
    incoming.expertise !== undefined ? incoming.expertise : existing.expertise || [];
  const rawYears =
    incoming.yearsOfExperience !== undefined
      ? incoming.yearsOfExperience
      : existing.yearsOfExperience ?? null;
  const rawStatement =
    incoming.statement !== undefined ? incoming.statement : existing.statement || '';
  const rawAccepting =
    incoming.acceptingMentees !== undefined
      ? incoming.acceptingMentees
      : existing.acceptingMentees ?? true;

  return {
    expertise: dedupeStrings(rawExpertise).slice(0, 10),
    yearsOfExperience: rawYears,
    statement: sanitizeMultilineText(rawStatement),
    acceptingMentees: Boolean(rawAccepting),
  };
}

export function formatOnboarding(user) {
  const onboarding = user?.onboarding || {};
  const status =
    onboarding.status === 'pending' ||
    onboarding.status === 'completed' ||
    onboarding.status === 'skipped'
      ? onboarding.status
      : 'completed';
  const rawStep = typeof onboarding.step === 'number' ? onboarding.step : 0;
  return {
    status,
    step: Math.min(10, Math.max(0, Math.round(rawStep))),
  };
}

export function getOwnProfile(user) {
  return {
    user: user.toSafeJSON(),
    profile: formatOwnProfile(user),
    onboarding: formatOnboarding(user),
    completeness: calculateCompleteness(user),
  };
}

export async function updateUserOnboarding(user, payload) {
  const current = formatOnboarding(user);
  const nextStatus = payload.status !== undefined ? payload.status : current.status;
  const nextStep = payload.step !== undefined ? payload.step : current.step;

  user.onboarding = {
    status: nextStatus,
    step: nextStep,
  };
  await user.save();

  return {
    user: user.toSafeJSON(),
    onboarding: formatOnboarding(user),
  };
}

export async function updateOwnProfile(user, payload) {
  if (!user.profile) {
    user.profile = {};
  }

  if (payload.mentor !== undefined && user.role !== 'mentor') {
    throw new AppError(
      'Mentor settings can only be edited when your role is mentor',
      403,
      'FORBIDDEN',
    );
  }

  if (payload.name !== undefined) {
    user.name = sanitizeText(payload.name);
  }
  if (payload.headline !== undefined) {
    user.profile.headline = sanitizeText(payload.headline);
  }
  if (payload.bio !== undefined) {
    user.profile.bio = sanitizeMultilineText(payload.bio);
  }
  if (payload.location !== undefined) {
    user.profile.location = sanitizeText(payload.location);
  }
  if (payload.timezone !== undefined) {
    user.profile.timezone = payload.timezone.trim();
  }

  if (payload.education !== undefined) {
    const existingEd = user.profile.education || {};
    user.profile.education = {
      institution:
        payload.education.institution !== undefined
          ? sanitizeText(payload.education.institution)
          : existingEd.institution || '',
      fieldOfStudy:
        payload.education.fieldOfStudy !== undefined
          ? sanitizeText(payload.education.fieldOfStudy)
          : existingEd.fieldOfStudy || '',
      graduationYear:
        payload.education.graduationYear !== undefined
          ? payload.education.graduationYear
          : existingEd.graduationYear ?? null,
    };
  }

  let newlyAddedSkills = [];
  if (payload.skills !== undefined) {
    const existingSkills = Array.isArray(user.profile.skills)
      ? user.profile.skills
      : [];
    const existingByKey = new Map(
      existingSkills.map((skill) => [skill.key, skill]),
    );
    const seenKeys = new Set();
    const nextSkills = [];

    for (const item of payload.skills) {
      const cleanName = sanitizeText(item.name);
      const key = slugifySkill(cleanName);
      if (!key || seenKeys.has(key)) continue;
      seenKeys.add(key);

      const previous = existingByKey.get(key);
      if (!previous) {
        newlyAddedSkills.push({ name: cleanName, key });
      }

      // Preserve server-controlled verification only when skill stays at the same level
      const keepVerified = Boolean(
        previous && previous.verified && previous.level === item.level,
      );

      nextSkills.push({
        name: cleanName,
        key,
        level: item.level,
        verified: keepVerified,
        verifiedAt: keepVerified ? previous.verifiedAt || null : null,
      });
    }

    user.profile.skills = nextSkills;
  }

  if (payload.interests !== undefined) {
    user.profile.interests = dedupeStrings(payload.interests);
  }

  if (payload.learningGoals !== undefined) {
    user.profile.learningGoals = dedupeStrings(payload.learningGoals);
  }

  if (payload.availability !== undefined) {
    const seenSlots = new Set();
    const nextAvailability = [];
    for (const entry of payload.availability) {
      const composite = `${entry.day}:${entry.slot}`;
      if (!seenSlots.has(composite)) {
        seenSlots.add(composite);
        nextAvailability.push({ day: entry.day, slot: entry.slot });
      }
    }
    user.profile.availability = nextAvailability;
  }

  if (payload.links !== undefined) {
    const existingLinks = user.profile.links || {};
    user.profile.links = {
      github:
        payload.links.github !== undefined
          ? payload.links.github.trim()
          : existingLinks.github || '',
      linkedin:
        payload.links.linkedin !== undefined
          ? payload.links.linkedin.trim()
          : existingLinks.linkedin || '',
      portfolio:
        payload.links.portfolio !== undefined
          ? payload.links.portfolio.trim()
          : existingLinks.portfolio || '',
    };
  }

  if (payload.isDiscoverable !== undefined) {
    user.profile.isDiscoverable = payload.isDiscoverable;
  }

  if (payload.mentor !== undefined) {
    const nextMentor = normalizeMentorPayload(payload.mentor, user.profile.mentor || {});
    const mentorIssues = buildMentorValidationDetails(nextMentor);
    if (mentorIssues.length > 0) {
      throw new AppError(
        'Mentor settings are incomplete',
        422,
        'VALIDATION_ERROR',
        mentorIssues,
      );
    }
    user.profile.mentor = nextMentor;
  }

  await user.save();

  if (newlyAddedSkills.length > 0) {
    await Promise.all(
      newlyAddedSkills.map((skill) =>
        Skill.findOneAndUpdate(
          { key: skill.key },
          {
            $setOnInsert: { name: skill.name, key: skill.key },
            $inc: { usageCount: 1 },
          },
          { upsert: true, new: true },
        ),
      ),
    );
  }

  return getOwnProfile(user);
}

export async function switchUserRole(user, payload) {
  if (user.role === 'admin') {
    throw new AppError(
      'Administrator role cannot be switched via profile settings',
      403,
      'FORBIDDEN',
    );
  }

  if (!user.profile) {
    user.profile = {};
  }

  if (payload.role === 'learner') {
    // Keep user.profile.mentor preserved in MongoDB while hiding it publicly
    user.role = 'learner';
    await user.save();
    return getOwnProfile(user);
  }

  const candidateMentor = normalizeMentorPayload(
    payload.mentor || {},
    user.profile.mentor || {},
  );
  const mentorIssues = buildMentorValidationDetails(candidateMentor);

  if (mentorIssues.length > 0) {
    const missingNames = mentorIssues.map((d) => d.field.replace('mentor.', '')).join(', ');
    throw new AppError(
      `Complete your mentor profile before switching (${missingNames})`,
      422,
      'VALIDATION_ERROR',
      mentorIssues,
    );
  }

  user.profile.mentor = candidateMentor;
  user.role = 'mentor';
  await user.save();

  return getOwnProfile(user);
}

export async function setAvatarForUser(user, buffer, uploadService) {
  const uploaded = await uploadService.uploadAvatar(buffer, user._id);

  if (!user.profile) {
    user.profile = {};
  }
  user.profile.avatar = {
    url: uploaded.url,
    publicId: uploaded.publicId,
  };
  await user.save();

  return getOwnProfile(user);
}

export async function removeAvatarForUser(user, uploadService) {
  uploadService.ensureConfigured();

  const publicId = user.profile?.avatar?.publicId;
  if (publicId) {
    await uploadService.deleteAvatar(publicId);
  }

  if (!user.profile) {
    user.profile = {};
  }
  user.profile.avatar = {
    url: '',
    publicId: '',
  };
  await user.save();

  return getOwnProfile(user);
}

export async function suggestSkills(query) {
  const cleaned = sanitizeText(query);
  const slugQuery = slugifySkill(cleaned);
  const namePrefix = new RegExp(`^${escapeRegex(cleaned)}`, 'i');
  const orConditions = [{ name: namePrefix }];

  if (slugQuery) {
    orConditions.push({ key: new RegExp(`^${escapeRegex(slugQuery)}`) });
  }

  const skills = await Skill.find({ $or: orConditions })
    .sort({ usageCount: -1, name: 1 })
    .limit(10);

  return skills.map((skill) => skill.toSafeJSON());
}

export async function getPublicProfileById(targetUserId, viewerUserId) {
  const targetUser = await User.findById(targetUserId);

  if (!targetUser || !targetUser.isActive || !targetUser.emailVerified) {
    throw new AppError('User profile not found', 404, 'USER_NOT_FOUND');
  }

  const isOwner =
    viewerUserId && targetUser._id.toString() === viewerUserId.toString();
  const isDiscoverable =
    typeof targetUser.profile?.isDiscoverable === 'boolean'
      ? targetUser.profile.isDiscoverable
      : true;

  if (!isDiscoverable && !isOwner) {
    throw new AppError('User profile not found', 404, 'USER_NOT_FOUND');
  }

  if (!isOwner && viewerUserId) {
    const blockedViewer = await Block.exists({
      blocker: targetUser._id,
      blocked: viewerUserId,
    });
    if (blockedViewer) {
      throw new AppError('User profile not found', 404, 'USER_NOT_FOUND');
    }
  }

  const pub = targetUser.toPublicJSON();
  if (targetUser.role === 'mentor' && pub.profile?.mentor) {
    const settingsDoc = await MentorSettings.findOne({ mentor: targetUser._id })
      .select('acceptingBookings')
      .lean();
    pub.profile.mentor.bookingsOpen = isMentorBookingsOpen(targetUser, settingsDoc);
  }

  return pub;
}
