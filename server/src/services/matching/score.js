/**
 * Pure deterministic matching & scoring engine (no DB, no AI, no Date.now).
 *
 * Weights contract (each mode sums to 100):
 *
 * Peer mode (scorePeer):
 *   - sharedSkills:        25 pts  (Dice overlap across normalized skill keys/names)
 *   - complementaryFit:    25 pts  (their skills matching my goals + my skills matching their goals; verified skills = 1.5x)
 *   - sharedInterests:     20 pts  (Dice overlap across normalized interests)
 *   - availabilityOverlap: 20 pts  (overlapping day+slot pairs capped at 5 slots, scaled down if timezone diff > 4h)
 *   - goalAlignment:       10 pts  (shared themes across learning goals)
 *
 * Mentor mode (scoreMentor):
 *   - expertiseMatch:      45 pts  (mentor skills & expertise matching my goals + shared skills; verified skills = 1.5x)
 *   - mentorExperience:    10 pts  (yearsOfExperience capped at 10 years for full marks)
 *   - interests:           15 pts  (Dice overlap across normalized interests)
 *   - availabilityOverlap: 20 pts  (overlapping day+slot pairs capped at 5 slots, scaled down if timezone diff > 4h)
 *   - goalAlignment:       10 pts  (shared themes between my learning goals and mentor goals / expertise)
 *
 * Timezone scaling:
 *   - Evaluated at a fixed UTC reference timestamp so scoring is 100% pure and deterministic.
 *   - If |offsetA - offsetB| <= 4h (or either timezone is missing/invalid): scale = 1.0 (no penalty).
 *   - For differences > 4h, availability weight scales linearly from 1.0 (at 4h) down to 0.25 (at >= 12h).
 */
export const MATCH_WEIGHTS = {
  peer: {
    sharedSkills: 25,
    complementaryFit: 25,
    sharedInterests: 20,
    availabilityOverlap: 20,
    goalAlignment: 10,
  },
  mentor: {
    expertiseMatch: 45,
    mentorExperience: 10,
    interests: 15,
    availabilityOverlap: 20,
    goalAlignment: 10,
  },
  verifiedSkillMultiplier: 1.5,
  availabilityCapSlots: 5,
  mentorExperienceCapYears: 10,
  timezonePenaltyThresholdHours: 4,
  timezonePenaltySpanHours: 8, // 4h -> 12h spans down to minimum scale 0.25
  timezoneMinScale: 0.25,
  minCandidateScore: 15,
};

// Fixed reference timestamp so Intl timezone offset calculations remain pure and deterministic.
const FIXED_REFERENCE_DATE = new Date('2026-01-15T12:00:00.000Z');

const GOAL_STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'to',
  'in',
  'for',
  'of',
  'on',
  'at',
  'by',
  'with',
  'and',
  'or',
  'as',
  'from',
  'into',
  'my',
  'our',
  'learn',
  'learning',
  'master',
  'mastering',
  'study',
  'studying',
  'build',
  'building',
  'become',
  'get',
  'better',
  'improve',
  'skills',
  'skill',
  'understand',
  'practice',
]);

export function normalizeMatchText(value) {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractProfile(userOrProfile) {
  if (!userOrProfile || typeof userOrProfile !== 'object') return {};
  return userOrProfile.profile && typeof userOrProfile.profile === 'object'
    ? userOrProfile.profile
    : userOrProfile;
}

function skillToken(skill) {
  const name = normalizeMatchText(skill?.name || '');
  const key = normalizeMatchText(skill?.key || '');
  return key || name;
}

function normalizeSkills(rawSkills) {
  if (!Array.isArray(rawSkills)) return [];
  const seen = new Set();
  const list = [];
  for (const raw of rawSkills) {
    const name = typeof raw?.name === 'string' ? raw.name.trim() : '';
    const normName = normalizeMatchText(name);
    const key = skillToken(raw);
    if (!key || !normName || seen.has(key)) continue;
    seen.add(key);
    list.push({
      name,
      normName,
      key,
      level: typeof raw?.level === 'string' ? raw.level : 'beginner',
      verified: Boolean(raw?.verified),
    });
  }
  return list;
}

function normalizeStringList(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const out = [];
  for (const item of rawList) {
    const raw = typeof item === 'string' ? item.trim() : '';
    const norm = normalizeMatchText(raw);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push({ raw, norm });
  }
  return out;
}

function normalizeAvailability(rawSlots) {
  if (!Array.isArray(rawSlots)) return [];
  const seen = new Set();
  const out = [];
  for (const item of rawSlots) {
    const day = normalizeMatchText(item?.day || '');
    const slot = normalizeMatchText(item?.slot || '');
    if (!day || !slot) continue;
    const composite = `${day}:${slot}`;
    if (!seen.has(composite)) {
      seen.add(composite);
      out.push({ day, slot, composite });
    }
  }
  return out;
}

/**
 * Checks whether needle appears as a whole word/phrase inside haystack.
 * Uses alphanumeric boundary guards so special tech tokens like "c++" or ".net" match accurately,
 * while "java" will NOT match "javascript" and "go" will NOT match "mongodb".
 */
function matchesWholePhrase(haystack, needle) {
  if (!haystack || !needle) return false;
  if (haystack === needle) return true;
  const escaped = escapeRegExp(needle);
  const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`);
  return re.test(haystack);
}

/**
 * A learning goal matches a skill when the normalized skill name appears as a whole word/phrase
 * inside the normalized goal text (or the reverse).
 */
export function goalMatchesSkill(goalText, skillName) {
  const normGoal = normalizeMatchText(goalText);
  const normSkill = normalizeMatchText(skillName);
  if (!normGoal || !normSkill) return false;
  return (
    matchesWholePhrase(normGoal, normSkill) ||
    matchesWholePhrase(normSkill, normGoal)
  );
}

function extractGoalKeywords(normGoal) {
  if (!normGoal) return [];
  return normGoal
    .split(/[^a-z0-9+#.]+/)
    .map((t) => t.replace(/^\.+|\.+$/g, ''))
    .filter((t) => t.length >= 2 && !GOAL_STOP_WORDS.has(t));
}

function goalsShareTheme(goalA, goalB) {
  if (!goalA || !goalB) return false;
  if (goalA === goalB) return true;
  if (matchesWholePhrase(goalA, goalB) || matchesWholePhrase(goalB, goalA)) {
    return true;
  }
  const tokensA = new Set(extractGoalKeywords(goalA));
  const tokensB = extractGoalKeywords(goalB);
  if (tokensA.size === 0 || tokensB.length === 0) return false;
  return tokensB.some((t) => tokensA.has(t));
}

function computeGoalThemeAlignment(myGoals, otherGoals) {
  if (myGoals.length === 0 || otherGoals.length === 0) return 0;
  let myMatched = 0;
  for (const gA of myGoals) {
    if (otherGoals.some((gB) => goalsShareTheme(gA.norm, gB.norm))) {
      myMatched += 1;
    }
  }
  let otherMatched = 0;
  for (const gB of otherGoals) {
    if (myGoals.some((gA) => goalsShareTheme(gA.norm, gB.norm))) {
      otherMatched += 1;
    }
  }
  const total = myGoals.length + otherGoals.length;
  return total > 0 ? (myMatched + otherMatched) / total : 0;
}

/**
 * Computes UTC offset in minutes at FIXED_REFERENCE_DATE for an IANA timezone.
 * Returns null if timezone is empty or invalid.
 */
function getUtcOffsetMinutes(timezone) {
  if (!timezone || typeof timezone !== 'string') return null;
  const tz = timezone.trim();
  if (!tz) return null;
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(FIXED_REFERENCE_DATE);
    const map = {};
    for (const part of parts) {
      if (part.type !== 'literal') {
        map[part.type] = Number(part.value);
      }
    }
    const utcEquivalent = Date.UTC(
      map.year,
      map.month - 1,
      map.day,
      map.hour,
      map.minute,
      map.second,
    );
    return (utcEquivalent - FIXED_REFERENCE_DATE.getTime()) / 60000;
  } catch {
    return null;
  }
}

export function computeTimezoneAdjustment(tzA, tzB) {
  const offsetA = getUtcOffsetMinutes(tzA);
  const offsetB = getUtcOffsetMinutes(tzB);
  if (offsetA === null || offsetB === null) {
    return {
      timezoneOffsetDiffHours: null,
      scale: 1,
    };
  }

  const diffHours = Math.round((Math.abs(offsetA - offsetB) / 60) * 100) / 100;
  if (diffHours <= MATCH_WEIGHTS.timezonePenaltyThresholdHours) {
    return {
      timezoneOffsetDiffHours: diffHours,
      scale: 1,
    };
  }

  const excess = diffHours - MATCH_WEIGHTS.timezonePenaltyThresholdHours;
  const drop =
    (excess / MATCH_WEIGHTS.timezonePenaltySpanHours) *
    (1 - MATCH_WEIGHTS.timezoneMinScale);
  const scale = Math.max(MATCH_WEIGHTS.timezoneMinScale, 1 - drop);

  return {
    timezoneOffsetDiffHours: diffHours,
    scale,
  };
}

function findSharedSkills(mySkills, otherSkills) {
  const myByKey = new Map(mySkills.map((s) => [s.key, s]));
  const myByName = new Map(mySkills.map((s) => [s.normName, s]));
  const shared = [];
  const seen = new Set();

  for (const other of otherSkills) {
    const match = myByKey.get(other.key) || myByName.get(other.normName);
    if (match && !seen.has(match.key)) {
      seen.add(match.key);
      shared.push({
        name: other.name,
        key: other.key,
        level: other.level,
        verified: Boolean(other.verified || match.verified),
      });
    }
  }
  return shared;
}

function findComplementarySkills(skills, targetGoals) {
  if (skills.length === 0 || targetGoals.length === 0) return [];
  const matched = [];
  for (const skill of skills) {
    const hitsGoal = targetGoals.some((goal) =>
      goalMatchesSkill(goal.norm, skill.normName),
    );
    if (hitsGoal) {
      matched.push({
        name: skill.name,
        key: skill.key,
        level: skill.level,
        verified: Boolean(skill.verified),
      });
    }
  }
  return matched;
}

function findSharedInterests(myInterests, otherInterests) {
  const mySet = new Set(myInterests.map((i) => i.norm));
  const shared = [];
  for (const item of otherInterests) {
    if (mySet.has(item.norm)) {
      shared.push(item.raw);
    }
  }
  return shared;
}

function findOverlappingSlots(mySlots, otherSlots) {
  const mySet = new Set(mySlots.map((s) => s.composite));
  const overlapping = [];
  for (const slot of otherSlots) {
    if (mySet.has(slot.composite)) {
      overlapping.push({ day: slot.day, slot: slot.slot });
    }
  }
  return overlapping;
}

function roundComponent(val) {
  return Math.round(val * 10) / 10;
}

function clampScore(raw) {
  if (!Number.isFinite(raw)) return 0;
  return Math.min(100, Math.max(0, Math.round(raw)));
}

/**
 * Pure deterministic peer compatibility score (0-100).
 */
export function scorePeer(meInput, otherInput) {
  const me = extractProfile(meInput);
  const other = extractProfile(otherInput);

  const mySkills = normalizeSkills(me.skills);
  const otherSkills = normalizeSkills(other.skills);
  const myInterests = normalizeStringList(me.interests);
  const otherInterests = normalizeStringList(other.interests);
  const myGoals = normalizeStringList(me.learningGoals);
  const otherGoals = normalizeStringList(other.learningGoals);
  const mySlots = normalizeAvailability(me.availability);
  const otherSlots = normalizeAvailability(other.availability);

  const sharedSkills = findSharedSkills(mySkills, otherSkills);
  const canHelpMe = findComplementarySkills(otherSkills, myGoals);
  const iCanHelp = findComplementarySkills(mySkills, otherGoals);
  const sharedInterests = findSharedInterests(myInterests, otherInterests);
  const overlappingSlots = findOverlappingSlots(mySlots, otherSlots);
  const tzAdj = computeTimezoneAdjustment(me.timezone, other.timezone);

  const w = MATCH_WEIGHTS.peer;

  // 1. Shared skills (25)
  const skillsTotalCount = mySkills.length + otherSkills.length;
  const sharedSkillsRatio =
    skillsTotalCount > 0 ? (2 * sharedSkills.length) / skillsTotalCount : 0;
  const sharedSkillsPts = sharedSkillsRatio * w.sharedSkills;

  // 2. Complementary fit (25): verified skills count 1.5x
  const totalGoalsCount = myGoals.length + otherGoals.length;
  const weightedComplementary = [...canHelpMe, ...iCanHelp].reduce(
    (sum, s) =>
      sum + (s.verified ? MATCH_WEIGHTS.verifiedSkillMultiplier : 1),
    0,
  );
  const complementaryRatio =
    totalGoalsCount > 0
      ? Math.min(
          1,
          weightedComplementary /
            (totalGoalsCount * MATCH_WEIGHTS.verifiedSkillMultiplier),
        )
      : 0;
  const complementaryFitPts = complementaryRatio * w.complementaryFit;

  // 3. Shared interests (20)
  const interestsTotalCount = myInterests.length + otherInterests.length;
  const interestsRatio =
    interestsTotalCount > 0
      ? (2 * sharedInterests.length) / interestsTotalCount
      : 0;
  const sharedInterestsPts = interestsRatio * w.sharedInterests;

  // 4. Availability overlap (20), capped at 5 overlapping slots, scaled for large TZ diffs
  const rawAvailRatio = Math.min(
    1,
    overlappingSlots.length / MATCH_WEIGHTS.availabilityCapSlots,
  );
  const availabilityPts = rawAvailRatio * w.availabilityOverlap * tzAdj.scale;

  // 5. Goal alignment (10)
  const goalAlignmentRatio = computeGoalThemeAlignment(myGoals, otherGoals);
  const goalAlignmentPts = goalAlignmentRatio * w.goalAlignment;

  const totalScore = clampScore(
    sharedSkillsPts +
      complementaryFitPts +
      sharedInterestsPts +
      availabilityPts +
      goalAlignmentPts,
  );

  return {
    score: totalScore,
    breakdown: {
      sharedSkills: roundComponent(sharedSkillsPts),
      complementaryFit: roundComponent(complementaryFitPts),
      sharedInterests: roundComponent(sharedInterestsPts),
      availabilityOverlap: roundComponent(availabilityPts),
      goalAlignment: roundComponent(goalAlignmentPts),
    },
    sharedSkills,
    canHelpMe,
    iCanHelp,
    sharedInterests,
    overlappingSlots,
    timezoneOffsetDiffHours: tzAdj.timezoneOffsetDiffHours,
  };
}

/**
 * Pure deterministic mentor compatibility score (0-100).
 */
export function scoreMentor(meInput, mentorInput) {
  const me = extractProfile(meInput);
  const mentorProfile = extractProfile(mentorInput);
  const mentorBlock = mentorProfile.mentor || {};

  const mySkills = normalizeSkills(me.skills);
  const mentorSkills = normalizeSkills(mentorProfile.skills);
  const mentorExpertise = normalizeStringList(mentorBlock.expertise);
  const myInterests = normalizeStringList(me.interests);
  const mentorInterests = normalizeStringList(mentorProfile.interests);
  const myGoals = normalizeStringList(me.learningGoals);
  const mentorGoals = normalizeStringList(mentorProfile.learningGoals);
  const mySlots = normalizeAvailability(me.availability);
  const mentorSlots = normalizeAvailability(mentorProfile.availability);

  // Merge mentor profile skills + mentor.expertise (preserving verified flag from skills)
  const capabilityMap = new Map();
  for (const skill of mentorSkills) {
    capabilityMap.set(skill.key, skill);
  }
  for (const exp of mentorExpertise) {
    const key = exp.norm.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || exp.norm;
    if (!capabilityMap.has(key) && !capabilityMap.has(exp.norm)) {
      capabilityMap.set(key, {
        name: exp.raw,
        normName: exp.norm,
        key,
        level: 'advanced',
        verified: false,
      });
    }
  }
  const mentorCapabilities = Array.from(capabilityMap.values());

  const sharedSkills = findSharedSkills(mySkills, mentorCapabilities);
  const canHelpMe = findComplementarySkills(mentorCapabilities, myGoals);
  const sharedInterests = findSharedInterests(myInterests, mentorInterests);
  const overlappingSlots = findOverlappingSlots(mySlots, mentorSlots);
  const tzAdj = computeTimezoneAdjustment(me.timezone, mentorProfile.timezone);

  const w = MATCH_WEIGHTS.mentor;

  // 1. Mentor expertise & skills vs my goals & skills (45 pts, verified = 1.5x)
  let expertisePts = 0;
  if (myGoals.length > 0 && mySkills.length > 0) {
    // Weighted blend: 30 pts on matching my learning goals, 15 pts on matching/extending my skills
    const weightedGoalHelp = canHelpMe.reduce(
      (sum, s) =>
        sum + (s.verified ? MATCH_WEIGHTS.verifiedSkillMultiplier : 1),
      0,
    );
    const goalHelpRatio = Math.min(
      1,
      weightedGoalHelp / (myGoals.length * MATCH_WEIGHTS.verifiedSkillMultiplier),
    );

    const weightedShared = sharedSkills.reduce(
      (sum, s) =>
        sum + (s.verified ? MATCH_WEIGHTS.verifiedSkillMultiplier : 1),
      0,
    );
    const sharedRatio = Math.min(
      1,
      weightedShared / (mySkills.length * MATCH_WEIGHTS.verifiedSkillMultiplier),
    );

    expertisePts = goalHelpRatio * 30 + sharedRatio * 15;
  } else if (myGoals.length > 0) {
    const weightedGoalHelp = canHelpMe.reduce(
      (sum, s) =>
        sum + (s.verified ? MATCH_WEIGHTS.verifiedSkillMultiplier : 1),
      0,
    );
    const goalHelpRatio = Math.min(
      1,
      weightedGoalHelp / (myGoals.length * MATCH_WEIGHTS.verifiedSkillMultiplier),
    );
    expertisePts = goalHelpRatio * w.expertiseMatch;
  } else if (mySkills.length > 0) {
    const weightedShared = sharedSkills.reduce(
      (sum, s) =>
        sum + (s.verified ? MATCH_WEIGHTS.verifiedSkillMultiplier : 1),
      0,
    );
    const sharedRatio = Math.min(
      1,
      weightedShared / (mySkills.length * MATCH_WEIGHTS.verifiedSkillMultiplier),
    );
    expertisePts = sharedRatio * w.expertiseMatch;
  }

  // 2. Mentor experience (10 pts, capped at 10 years)
  const rawYears = Number(mentorBlock.yearsOfExperience);
  const validYears = Number.isFinite(rawYears) && rawYears > 0 ? rawYears : 0;
  const experienceRatio = Math.min(
    1,
    validYears / MATCH_WEIGHTS.mentorExperienceCapYears,
  );
  const experiencePts = experienceRatio * w.mentorExperience;

  // 3. Shared interests (15 pts)
  const interestsTotalCount = myInterests.length + mentorInterests.length;
  const interestsRatio =
    interestsTotalCount > 0
      ? (2 * sharedInterests.length) / interestsTotalCount
      : 0;
  const interestsPts = interestsRatio * w.interests;

  // 4. Availability overlap (20 pts), capped at 5 slots, TZ scaled
  const rawAvailRatio = Math.min(
    1,
    overlappingSlots.length / MATCH_WEIGHTS.availabilityCapSlots,
  );
  const availabilityPts = rawAvailRatio * w.availabilityOverlap * tzAdj.scale;

  // 5. Goal alignment (10 pts): match against mentor goals or mentor expertise topics
  const mentorGoalThemes =
    mentorGoals.length > 0 ? mentorGoals : mentorExpertise;
  const goalAlignmentRatio = computeGoalThemeAlignment(
    myGoals,
    mentorGoalThemes,
  );
  const goalAlignmentPts = goalAlignmentRatio * w.goalAlignment;

  const totalScore = clampScore(
    expertisePts +
      experiencePts +
      interestsPts +
      availabilityPts +
      goalAlignmentPts,
  );

  return {
    score: totalScore,
    breakdown: {
      expertiseMatch: roundComponent(expertisePts),
      mentorExperience: roundComponent(experiencePts),
      interests: roundComponent(interestsPts),
      availabilityOverlap: roundComponent(availabilityPts),
      goalAlignment: roundComponent(goalAlignmentPts),
    },
    sharedSkills,
    canHelpMe,
    iCanHelp: [],
    sharedInterests,
    overlappingSlots,
    timezoneOffsetDiffHours: tzAdj.timezoneOffsetDiffHours,
  };
}
