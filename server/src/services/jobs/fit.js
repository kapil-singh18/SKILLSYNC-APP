import {
  JOB_EXTRACTED_SKILLS_MAX,
  JOB_FIT_WEIGHTS,
  JOB_LEVEL_KEYWORDS,
} from '../../config/jobs.js';

const ROLE_STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'the',
  'for',
  'with',
  'of',
  'in',
  'on',
  'at',
  'to',
  'or',
  'as',
  'by',
  'from',
  'role',
  'job',
  'jobs',
  'position',
  'team',
  'looking',
  'seeking',
  'experienced',
]);

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizeJobMatchText(value) {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Matches a whole word or phrase inside text using alphanumeric boundary guards
 * so "java" does not match "javascript", "go" does not match "mongodb", and
 * tokens like "c++", "c#", or ".net" match accurately.
 */
function findWholePhraseMatchIndex(haystack, needle) {
  if (!haystack || !needle) return -1;
  const escaped = escapeRegExp(needle);
  const re = new RegExp(`(?:^|[^a-z0-9])(${escaped})(?:$|[^a-z0-9])`);
  const match = re.exec(haystack);
  if (!match) return -1;
  const fullIdx = match.index;
  return fullIdx + match[0].indexOf(match[1]);
}

function buildSkillSearchVariants(skill) {
  const normName = normalizeJobMatchText(skill?.name || '');
  const normKey = normalizeJobMatchText(skill?.key || '');
  const variants = new Set();

  if (normName) {
    variants.add(normName);
    if (normName.endsWith('.js') && normName.length > 3) {
      const stem = normName.slice(0, -3);
      variants.add(`${stem}js`);
      variants.add(`${stem} js`);
    }
    if (normName === '.net') {
      variants.add('dotnet');
    }
  }

  if (normKey && !normKey.includes('-') && normKey !== normName) {
    variants.add(normKey);
  }

  return Array.from(variants);
}

/**
 * Extracts up to 20 catalog skills referenced in a job's title and snippet preview.
 * Because Adzuna snippets are truncated previews, extraction reflects visible terms only.
 *
 * @param {{ title?: string, snippet?: string, category?: string }} job
 * @param {Array<{ name: string, key: string }>} catalog
 * @returns {Array<{ name: string, key: string }>}
 */
export function extractJobSkills(job, catalog = []) {
  if (!job || typeof job !== 'object' || !Array.isArray(catalog) || catalog.length === 0) {
    return [];
  }

  const titleText = normalizeJobMatchText(job.title || '');
  const snippetText = normalizeJobMatchText(job.snippet || '');
  if (!titleText && !snippetText) return [];

  const combinedText = `${titleText} ${snippetText}`.trim();
  const matches = [];
  const seenKeys = new Set();

  for (let i = 0; i < catalog.length; i += 1) {
    const entry = catalog[i];
    const name = typeof entry?.name === 'string' ? entry.name.trim() : '';
    const key = normalizeJobMatchText(entry?.key || '');
    if (!name || !key || seenKeys.has(key)) continue;

    const variants = buildSkillSearchVariants({ name, key });
    let titleHitIdx = -1;
    let combinedHitIdx = -1;

    for (const variant of variants) {
      const idxInTitle = titleText
        ? findWholePhraseMatchIndex(titleText, variant)
        : -1;
      if (idxInTitle !== -1 && (titleHitIdx === -1 || idxInTitle < titleHitIdx)) {
        titleHitIdx = idxInTitle;
      }

      const idxInCombined = findWholePhraseMatchIndex(combinedText, variant);
      if (
        idxInCombined !== -1 &&
        (combinedHitIdx === -1 || idxInCombined < combinedHitIdx)
      ) {
        combinedHitIdx = idxInCombined;
      }
    }

    if (combinedHitIdx !== -1) {
      seenKeys.add(key);
      matches.push({
        name,
        key,
        inTitle: titleHitIdx !== -1,
        pos: titleHitIdx !== -1 ? titleHitIdx : combinedHitIdx,
        catalogIndex: i,
      });
    }
  }

  matches.sort((a, b) => {
    if (a.inTitle !== b.inTitle) return a.inTitle ? -1 : 1;
    if (a.pos !== b.pos) return a.pos - b.pos;
    return a.catalogIndex - b.catalogIndex;
  });

  return matches
    .slice(0, JOB_EXTRACTED_SKILLS_MAX)
    .map(({ name, key }) => ({ name, key }));
}

function buildUserSkillLookup(user, resumeAnalysis) {
  const byKey = new Map();
  const profileSkills = Array.isArray(user?.profile?.skills)
    ? user.profile.skills
    : [];

  for (const s of profileSkills) {
    const key = normalizeJobMatchText(s?.key || '');
    const name = typeof s?.name === 'string' ? s.name.trim() : '';
    if (!key || !name) continue;
    const verified = Boolean(s.verified);
    byKey.set(key, {
      name,
      key,
      level: typeof s.level === 'string' ? s.level : 'beginner',
      verified,
      inProfile: true,
      source: verified ? 'verified' : 'profile',
      weight: verified
        ? JOB_FIT_WEIGHTS.verifiedSkillWeight
        : JOB_FIT_WEIGHTS.profileSkillWeight,
    });
  }

  const resumeSkills = Array.isArray(resumeAnalysis?.detectedSkills)
    ? resumeAnalysis.detectedSkills
    : [];

  for (const s of resumeSkills) {
    const key = normalizeJobMatchText(s?.key || '');
    const name = typeof s?.name === 'string' ? s.name.trim() : '';
    if (!key || !name) continue;
    if (!byKey.has(key)) {
      byKey.set(key, {
        name,
        key,
        level: 'intermediate',
        verified: false,
        inProfile: false,
        source: 'resume',
        weight: JOB_FIT_WEIGHTS.resumeSkillWeight,
      });
    }
  }

  return byKey;
}

function tokenizeRoleText(text) {
  const norm = normalizeJobMatchText(text);
  if (!norm) return [];
  return norm
    .split(/[^a-z0-9+#.]+/)
    .map((t) => t.replace(/^\.+|\.+$/g, ''))
    .filter((t) => t.length >= 2 && !ROLE_STOP_WORDS.has(t));
}

function computeTitleRoleScore(job, user, resumeAnalysis, matchedSkills) {
  const jobTitleNorm = normalizeJobMatchText(job?.title || '');
  const jobCategoryNorm = normalizeJobMatchText(job?.category || '');
  const jobTokens = new Set([
    ...tokenizeRoleText(jobTitleNorm),
    ...tokenizeRoleText(jobCategoryNorm),
  ]);

  if (jobTokens.size === 0) return 0;

  const targetPhrases = [];
  if (Array.isArray(resumeAnalysis?.suggestedRoles)) {
    for (const r of resumeAnalysis.suggestedRoles) {
      if (typeof r?.title === 'string' && r.title.trim()) {
        targetPhrases.push(r.title.trim());
      }
    }
  }
  if (typeof user?.profile?.headline === 'string' && user.profile.headline.trim()) {
    targetPhrases.push(user.profile.headline.trim());
  }
  if (Array.isArray(user?.profile?.learningGoals)) {
    for (const g of user.profile.learningGoals) {
      if (typeof g === 'string' && g.trim()) {
        targetPhrases.push(g.trim());
      }
    }
  }

  let bestPhraseOverlap = 0;
  for (const phrase of targetPhrases) {
    const phraseTokens = tokenizeRoleText(phrase);
    if (phraseTokens.length === 0) continue;
    let hits = 0;
    for (const token of phraseTokens) {
      if (jobTokens.has(token)) {
        hits += 1;
      }
    }
    const unionSize = new Set([...phraseTokens, ...jobTokens]).size;
    const jaccard = unionSize > 0 ? hits / Math.min(phraseTokens.length, 4) : 0;
    if (jaccard > bestPhraseOverlap) {
      bestPhraseOverlap = Math.min(1, jaccard);
    }
  }

  // Also reward matched user skills explicitly appearing in the job title
  let titleSkillHits = 0;
  for (const s of matchedSkills) {
    if (findWholePhraseMatchIndex(jobTitleNorm, normalizeJobMatchText(s.name)) !== -1) {
      titleSkillHits += 1;
    }
  }
  const skillTitleBoost = Math.min(1, titleSkillHits / 2);

  const combinedRatio =
    targetPhrases.length > 0
      ? Math.min(1, bestPhraseOverlap * 0.75 + skillTitleBoost * 0.4)
      : skillTitleBoost * 0.65;

  return Math.round(combinedRatio * JOB_FIT_WEIGHTS.titleRole * 10) / 10;
}

export function inferJobSeniority(job) {
  const titleNorm = normalizeJobMatchText(job?.title || '');
  const snippetNorm = normalizeJobMatchText(job?.snippet || '');
  const combined = `${titleNorm} ${snippetNorm}`.trim();

  for (const kw of JOB_LEVEL_KEYWORDS.entry) {
    if (findWholePhraseMatchIndex(titleNorm, kw) !== -1) return 'entry';
  }
  for (const kw of JOB_LEVEL_KEYWORDS.senior) {
    if (findWholePhraseMatchIndex(titleNorm, kw) !== -1) return 'senior';
  }
  for (const kw of JOB_LEVEL_KEYWORDS.mid) {
    if (findWholePhraseMatchIndex(titleNorm, kw) !== -1) return 'mid';
  }

  for (const kw of JOB_LEVEL_KEYWORDS.entry) {
    if (findWholePhraseMatchIndex(snippetNorm, kw) !== -1) return 'entry';
  }
  for (const kw of JOB_LEVEL_KEYWORDS.senior) {
    if (findWholePhraseMatchIndex(snippetNorm, kw) !== -1) return 'senior';
  }
  for (const kw of JOB_LEVEL_KEYWORDS.mid) {
    if (findWholePhraseMatchIndex(snippetNorm, kw) !== -1) return 'mid';
  }

  const yearsMatch = combined.match(/(\d{1,2})\s*\+?\s*(?:years|yrs)\b/);
  if (yearsMatch) {
    const yrs = Number.parseInt(yearsMatch[1], 10);
    if (yrs >= 5) return 'senior';
    if (yrs >= 2) return 'mid';
    return 'entry';
  }

  return 'unspecified';
}

export function inferUserSeniority(user, resumeAnalysis) {
  const resumeLevel = resumeAnalysis?.experienceLevel;
  if (resumeLevel === 'student' || resumeLevel === 'entry') return 'entry';
  if (resumeLevel === 'mid') return 'mid';
  if (resumeLevel === 'senior') return 'senior';

  const mentorYears = Number(user?.profile?.mentor?.yearsOfExperience);
  if (Number.isFinite(mentorYears) && mentorYears > 0) {
    if (mentorYears >= 5) return 'senior';
    if (mentorYears >= 2) return 'mid';
    return 'entry';
  }

  const skills = Array.isArray(user?.profile?.skills)
    ? user.profile.skills
    : [];
  if (skills.length === 0) return 'entry';

  let advancedCount = 0;
  let intermediateCount = 0;
  for (const s of skills) {
    if (s?.level === 'advanced') advancedCount += 1;
    else if (s?.level === 'intermediate') intermediateCount += 1;
  }

  if (advancedCount >= 2) return 'senior';
  if (intermediateCount + advancedCount >= 2) return 'mid';
  return 'entry';
}

function computeLevelFitScore(job, user, resumeAnalysis) {
  const jobLevel = inferJobSeniority(job);
  if (jobLevel === 'unspecified') {
    return { pts: 7, jobLevel, userLevel: inferUserSeniority(user, resumeAnalysis) };
  }

  const userLevel = inferUserSeniority(user, resumeAnalysis);
  const rank = { entry: 1, mid: 2, senior: 3 };
  const diff = Math.abs(rank[jobLevel] - rank[userLevel]);

  let pts = 2;
  if (diff === 0) pts = 10;
  else if (diff === 1) pts = 6;

  return { pts, jobLevel, userLevel };
}

/**
 * Pure deterministic job fit scoring engine (no DB, no AI, no Date.now).
 *
 * Weights (100 pts total):
 * - skills:    70 pts (verified skill 1.0, profile unverified 0.8, resume-only 0.6)
 * - titleRole: 20 pts (title/category overlap vs suggestedRoles, headline, learningGoals, title skills)
 * - levelFit:  10 pts (inferred job seniority vs resume experienceLevel / profile skill levels)
 *
 * @param {object} user
 * @param {object | null} resumeAnalysis
 * @param {object} job
 * @param {Array<{ name: string, key: string }>} jobSkills
 */
export function scoreJob(user, resumeAnalysis, job, jobSkills = []) {
  const normalizedJobSkills = [];
  const seenJobKeys = new Set();
  for (const s of Array.isArray(jobSkills) ? jobSkills : []) {
    const name = typeof s?.name === 'string' ? s.name.trim() : '';
    const key = normalizeJobMatchText(s?.key || '');
    if (!name || !key || seenJobKeys.has(key)) continue;
    seenJobKeys.add(key);
    normalizedJobSkills.push({ name, key });
  }

  const userSkillLookup = buildUserSkillLookup(user, resumeAnalysis);
  const hasSuggestedRoles =
    Array.isArray(resumeAnalysis?.suggestedRoles) &&
    resumeAnalysis.suggestedRoles.length > 0;

  if (userSkillLookup.size === 0 && (!resumeAnalysis || !hasSuggestedRoles)) {
    return {
      score: null,
      confidence: 'low',
      needsProfile: true,
      breakdown: {
        skills: 0,
        titleRole: 0,
        levelFit: 0,
      },
      matchedSkills: [],
      missingSkills: normalizedJobSkills,
      unverifiedMatchedSkills: [],
      reasons: [
        'Add skills on your profile or analyze a primary resume to calculate job fit.',
      ],
    };
  }

  const matchedSkills = [];
  const missingSkills = [];
  const unverifiedMatchedSkills = [];

  for (const jobSkill of normalizedJobSkills) {
    const owned = userSkillLookup.get(jobSkill.key);
    if (owned) {
      const item = {
        name: jobSkill.name,
        key: jobSkill.key,
        source: owned.source,
        weight: owned.weight,
        verified: owned.verified,
        inProfile: owned.inProfile,
      };
      matchedSkills.push(item);
      if (!owned.verified) {
        unverifiedMatchedSkills.push(item);
      }
    } else {
      missingSkills.push({
        name: jobSkill.name,
        key: jobSkill.key,
      });
    }
  }

  // 1. Skills overlap (70 pts)
  let skillsPts = 0;
  if (normalizedJobSkills.length > 0) {
    const weightedSum = matchedSkills.reduce((sum, s) => sum + s.weight, 0);
    const ratio = Math.min(1, weightedSum / normalizedJobSkills.length);
    skillsPts = Math.round(ratio * JOB_FIT_WEIGHTS.skills * 10) / 10;
  }

  // 2. Title / role overlap (20 pts)
  const titleRolePts = computeTitleRoleScore(
    job,
    user,
    resumeAnalysis,
    matchedSkills,
  );

  // 3. Level fit (10 pts)
  const { pts: levelFitPts, jobLevel, userLevel } = computeLevelFitScore(
    job,
    user,
    resumeAnalysis,
  );

  const rawScore = skillsPts + titleRolePts + levelFitPts;
  const totalScore = Number.isFinite(rawScore)
    ? Math.min(100, Math.max(0, Math.round(rawScore)))
    : 0;

  let confidence = 'medium';
  if (normalizedJobSkills.length < JOB_FIT_WEIGHTS.lowConfidenceSkillThreshold) {
    confidence = 'low';
  } else if (normalizedJobSkills.length >= 4) {
    confidence = 'high';
  }

  const reasons = [];
  if (matchedSkills.length > 0) {
    const verifiedCount = matchedSkills.filter((s) => s.verified).length;
    const names = matchedSkills
      .slice(0, 3)
      .map((s) => s.name)
      .join(', ');
    reasons.push(
      `Matches ${matchedSkills.length} of ${normalizedJobSkills.length} visible skills (${names})${
        verifiedCount > 0 ? `, including ${verifiedCount} verified` : ''
      }.`,
    );
  } else if (normalizedJobSkills.length > 0) {
    reasons.push(
      `None of the ${normalizedJobSkills.length} listed skills match your current profile or resume yet.`,
    );
  }

  if (missingSkills.length > 0) {
    reasons.push(
      `Key skill gaps to close: ${missingSkills
        .slice(0, 3)
        .map((s) => s.name)
        .join(', ')}.`,
    );
  }

  if (titleRolePts >= 10) {
    reasons.push('Job title aligns closely with your target role and background.');
  }

  if (confidence === 'low') {
    reasons.push(
      'Fewer than 2 recognizable skills appeared in the job preview, so score confidence is low.',
    );
  } else if (jobLevel !== 'unspecified') {
    if (levelFitPts === 10) {
      reasons.push(`Role seniority (${jobLevel}) aligns with your experience tier.`);
    } else if (levelFitPts <= 2) {
      reasons.push(
        `Role targets ${jobLevel} seniority while your profile currently indicates ${userLevel}.`,
      );
    }
  }

  return {
    score: totalScore,
    confidence,
    needsProfile: false,
    breakdown: {
      skills: skillsPts,
      titleRole: titleRolePts,
      levelFit: levelFitPts,
    },
    matchedSkills,
    missingSkills,
    unverifiedMatchedSkills,
    reasons: reasons.slice(0, 4),
  };
}
