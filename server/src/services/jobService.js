import crypto from 'crypto';
import config from '../config/env.js';
import {
  ADZUNA_ATTRIBUTION_URL,
  JOB_DAILY_QUOTA_CEILING,
  JOB_DAILY_QUOTA_TTL_MS,
  JOB_LISTING_TTL_MS,
  JOB_SAVED_MAX_PER_USER,
  JOB_SEARCH_RESULTS_PER_PAGE,
  JOB_SUGGESTED_LIMIT,
  JOB_SUGGESTED_MAX_QUERIES,
  SUPPORTED_COUNTRY_CODES,
} from '../config/jobs.js';
import Application from '../models/Application.js';
import JobDailyQuota from '../models/JobDailyQuota.js';
import JobListing, { buildJobSnapshot } from '../models/JobListing.js';
import JobPreference from '../models/JobPreference.js';
import JobSearchCache from '../models/JobSearchCache.js';
import Resume from '../models/Resume.js';
import ResumeAnalysis from '../models/ResumeAnalysis.js';
import SavedJob from '../models/SavedJob.js';
import Skill from '../models/Skill.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { dedupeStrings, sanitizeText } from '../utils/sanitize.js';
import defaultAdzunaClient from './jobs/adzunaClient.js';
import { extractJobSkills, scoreJob } from './jobs/fit.js';
import defaultJobFitAiService, {
  createJobFitAiService,
} from './jobs/fitAiService.js';

const ATTRIBUTION = Object.freeze({
  label: 'Jobs by Adzuna',
  url: ADZUNA_ATTRIBUTION_URL,
});

function buildSearchCacheKey({
  q = '',
  country = '',
  location = '',
  page = 1,
  sort = 'relevance',
  contract = '',
}) {
  const canonical = JSON.stringify({
    q: sanitizeText(q).toLowerCase(),
    country: String(country || '').toLowerCase(),
    location: sanitizeText(location).toLowerCase(),
    page: Number(page) || 1,
    sort: sort || 'relevance',
    contract: contract || '',
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

function getTodayDateKey() {
  return new Date().toISOString().slice(0, 10);
}

function buildIdentityKey(item) {
  return `${item.source || 'adzuna'}:${item.country}:${item.externalId}`;
}

function hasAnyProfileOrResumeSignal(user, resumeAnalysis) {
  const hasSkills =
    Array.isArray(user?.profile?.skills) && user.profile.skills.length > 0;
  const hasResumeAnalysis = Boolean(
    resumeAnalysis &&
      ((Array.isArray(resumeAnalysis.detectedSkills) &&
        resumeAnalysis.detectedSkills.length > 0) ||
        (Array.isArray(resumeAnalysis.suggestedRoles) &&
          resumeAnalysis.suggestedRoles.length > 0)),
  );
  return hasSkills || hasResumeAnalysis;
}

function buildSuggestedQueries(user, resumeAnalysis) {
  const queries = [];
  const seen = new Set();

  const pushQuery = (raw) => {
    const cleaned = sanitizeText(raw).slice(0, 120);
    if (!cleaned) return;
    const norm = cleaned.toLowerCase();
    if (!seen.has(norm) && queries.length < JOB_SUGGESTED_MAX_QUERIES) {
      seen.add(norm);
      queries.push(cleaned);
    }
  };

  if (Array.isArray(resumeAnalysis?.suggestedRoles)) {
    for (const role of resumeAnalysis.suggestedRoles) {
      pushQuery(role?.title);
    }
  }

  if (queries.length < JOB_SUGGESTED_MAX_QUERIES) {
    const headline = sanitizeText(user?.profile?.headline || '');
    const skills = Array.isArray(user?.profile?.skills)
      ? user.profile.skills
      : [];
    const sortedSkills = [...skills].sort((a, b) => {
      if (Boolean(a.verified) !== Boolean(b.verified)) {
        return a.verified ? -1 : 1;
      }
      const rank = { advanced: 3, intermediate: 2, beginner: 1 };
      return (rank[b.level] || 0) - (rank[a.level] || 0);
    });

    if (headline && sortedSkills.length > 0) {
      pushQuery(`${headline} ${sortedSkills[0].name}`);
    } else if (headline) {
      pushQuery(headline);
    }

    if (queries.length < JOB_SUGGESTED_MAX_QUERIES && sortedSkills.length > 0) {
      pushQuery(
        sortedSkills
          .slice(0, 2)
          .map((s) => s.name)
          .join(' '),
      );
    }
    if (queries.length < JOB_SUGGESTED_MAX_QUERIES && sortedSkills.length > 2) {
      pushQuery(sortedSkills[2].name);
    }
  }

  return queries;
}

export function createJobService({
  adzunaClient = defaultAdzunaClient,
  geminiClient,
  fitAiService = geminiClient
    ? createJobFitAiService(geminiClient)
    : defaultJobFitAiService,
  dailyQuotaCeiling = JOB_DAILY_QUOTA_CEILING,
} = {}) {
  async function loadUserContext(userId) {
    const [user, preference, primaryResume, catalog] = await Promise.all([
      User.findById(userId).lean(),
      JobPreference.findOne({ user: userId }).lean(),
      Resume.findOne({ user: userId, isPrimary: true })
        .select('_id')
        .lean(),
      Skill.find({})
        .select('name key')
        .sort({ usageCount: -1, key: 1 })
        .lean(),
    ]);

    if (!user) {
      throw new AppError('Authenticated user not found.', 401, 'UNAUTHORIZED');
    }

    let resumeAnalysis = null;
    if (primaryResume?._id) {
      resumeAnalysis = await ResumeAnalysis.findOne({
        resume: primaryResume._id,
        user: userId,
      }).lean();
    }

    return {
      user,
      preference,
      resumeAnalysis,
      catalog,
    };
  }

  async function loadSavedIdMap(userId, items) {
    if (!Array.isArray(items) || items.length === 0) return new Map();
    const externalIds = items.map((item) => item.externalId).filter(Boolean);
    if (externalIds.length === 0) return new Map();

    const savedDocs = await SavedJob.find({
      user: userId,
      externalId: { $in: externalIds },
    })
      .select('_id source country externalId')
      .lean();

    const map = new Map();
    for (const doc of savedDocs) {
      map.set(buildIdentityKey(doc), doc._id.toString());
    }
    return map;
  }

  async function loadTrackedIdMap(userId, items) {
    if (!Array.isArray(items) || items.length === 0) return new Map();
    const externalIds = items.map((item) => item.externalId).filter(Boolean);
    if (externalIds.length === 0) return new Map();

    const trackedDocs = await Application.find({
      applicant: userId,
      kind: 'tracked',
      'job.source': 'adzuna',
      'job.externalId': { $in: externalIds },
    })
      .select('_id job.source job.country job.externalId')
      .lean();

    const map = new Map();
    for (const doc of trackedDocs) {
      if (doc.job?.externalId) {
        map.set(
          `${doc.job.source || 'adzuna'}:${doc.job.country}:${doc.job.externalId}`,
          doc._id.toString(),
        );
      }
    }
    return map;
  }

  async function reserveDailyQuota() {
    const dateKey = getTodayDateKey();
    const expiresAt = new Date(Date.now() + JOB_DAILY_QUOTA_TTL_MS);

    await JobDailyQuota.updateOne(
      { dateKey },
      { $setOnInsert: { count: 0, expiresAt } },
      { upsert: true },
    ).catch((err) => {
      if (err?.code !== 11000) throw err;
    });

    const reserved = await JobDailyQuota.findOneAndUpdate(
      { dateKey, count: { $lt: dailyQuotaCeiling } },
      { $inc: { count: 1 } },
      { returnDocument: 'after' },
    );

    if (!reserved) {
      throw new AppError(
        'Daily job search capacity reached. Cached searches remain available.',
        503,
        'JOBS_QUOTA',
      );
    }
  }

  async function upsertListings(normalizedResults) {
    if (!Array.isArray(normalizedResults) || normalizedResults.length === 0) {
      return [];
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + JOB_LISTING_TTL_MS);

    const ops = normalizedResults.map((item) => ({
      updateOne: {
        filter: {
          source: item.source,
          country: item.country,
          externalId: item.externalId,
        },
        update: {
          $set: {
            ...item,
            fetchedAt: now,
            expiresAt,
          },
        },
        upsert: true,
      },
    }));

    await JobListing.bulkWrite(ops, { ordered: false });

    const docs = await JobListing.find({
      source: 'adzuna',
      country: normalizedResults[0].country,
      externalId: { $in: normalizedResults.map((r) => r.externalId) },
    });

    const byExtId = new Map(docs.map((doc) => [doc.externalId, doc]));
    return normalizedResults
      .map((item) => byExtId.get(item.externalId))
      .filter(Boolean);
  }

  async function readFromSearchCache(cacheParams) {
    const key = buildSearchCacheKey(cacheParams);
    const cached = await JobSearchCache.findOne({ key }).lean();
    if (!cached) return null;

    if (!Array.isArray(cached.jobIds) || cached.jobIds.length === 0) {
      return {
        docs: [],
        total: cached.total || 0,
      };
    }

    const now = new Date();
    const docs = await JobListing.find({
      _id: { $in: cached.jobIds },
      expiresAt: { $gt: now },
    });

    if (docs.length === 0) {
      return null;
    }

    const docById = new Map(docs.map((d) => [d._id.toString(), d]));
    const orderedDocs = cached.jobIds
      .map((id) => docById.get(id.toString()))
      .filter(Boolean);

    return {
      docs: orderedDocs,
      total: cached.total || orderedDocs.length,
    };
  }

  async function runSearchOrCache({
    q = '',
    country,
    location = '',
    page = 1,
    sort = 'relevance',
    contract = '',
    cacheOnly = false,
  }) {
    const cacheParams = { q, country, location, page, sort, contract };
    const cachedHit = await readFromSearchCache(cacheParams);
    if (cachedHit) {
      return {
        ...cachedHit,
        cached: true,
      };
    }

    if (cacheOnly) {
      return {
        docs: [],
        total: 0,
        cached: true,
      };
    }

    adzunaClient.ensureConfigured();
    await reserveDailyQuota();

    const adzunaRes = await adzunaClient.search({
      country,
      page,
      what: q,
      where: location,
      sort,
      contract,
      resultsPerPage: JOB_SEARCH_RESULTS_PER_PAGE,
    });

    const storedDocs = await upsertListings(adzunaRes.results);
    const cacheKey = buildSearchCacheKey(cacheParams);

    await JobSearchCache.findOneAndUpdate(
      { key: cacheKey },
      {
        $set: {
          country,
          jobIds: storedDocs.map((d) => d._id),
          total: adzunaRes.total,
          createdAt: new Date(),
        },
      },
      { upsert: true, returnDocument: 'after' },
    );

    return {
      docs: storedDocs,
      total: adzunaRes.total,
      cached: false,
    };
  }

  function enrichJobListings({
    docs,
    user,
    resumeAnalysis,
    catalog,
    savedMap,
    trackedMap = new Map(),
  }) {
    return docs.map((doc) => {
      const json = typeof doc.toSafeJSON === 'function' ? doc.toSafeJSON() : doc;
      const extractedSkills = extractJobSkills(json, catalog);
      const fit = scoreJob(user, resumeAnalysis, json, extractedSkills);
      const identityKey = buildIdentityKey(json);
      const savedId = savedMap.get(identityKey) || null;
      const trackedApplicationId = trackedMap.get(identityKey) || null;
      return {
        ...json,
        extractedSkills,
        fit,
        saved: Boolean(savedId),
        savedId,
        tracked: Boolean(trackedApplicationId),
        trackedApplicationId,
      };
    });
  }

  async function searchJobs(userId, query = {}) {
    const { user, preference, resumeAnalysis, catalog } =
      await loadUserContext(userId);

    const country =
      query.country && SUPPORTED_COUNTRY_CODES.includes(query.country)
        ? query.country
        : preference?.country || config.ADZUNA_DEFAULT_COUNTRY;
    const location =
      typeof query.location === 'string'
        ? sanitizeText(query.location).slice(0, 80)
        : preference?.location || '';
    const q = sanitizeText(query.q || '').slice(0, 120);
    const page = query.page || 1;
    const sort = query.sort || 'relevance';
    const contract = query.contract || '';

    const searchResult = await runSearchOrCache({
      q,
      country,
      location,
      page,
      sort,
      contract,
      cacheOnly: false,
    });

    const [savedMap, trackedMap] = await Promise.all([
      loadSavedIdMap(userId, searchResult.docs),
      loadTrackedIdMap(userId, searchResult.docs),
    ]);
    const items = enrichJobListings({
      docs: searchResult.docs,
      user,
      resumeAnalysis,
      catalog,
      savedMap,
      trackedMap,
    });

    const hasMore =
      searchResult.total > page * JOB_SEARCH_RESULTS_PER_PAGE &&
      page < 20 &&
      items.length > 0;

    return {
      items,
      total: searchResult.total,
      page,
      hasMore,
      country,
      location,
      cached: searchResult.cached,
      needsProfile: !hasAnyProfileOrResumeSignal(user, resumeAnalysis),
      attribution: ATTRIBUTION,
    };
  }

  async function getSuggestedJobs(userId, query = {}) {
    const { user, preference, resumeAnalysis, catalog } =
      await loadUserContext(userId);

    const country =
      query.country && SUPPORTED_COUNTRY_CODES.includes(query.country)
        ? query.country
        : preference?.country || config.ADZUNA_DEFAULT_COUNTRY;
    const location =
      typeof query.location === 'string'
        ? sanitizeText(query.location).slice(0, 80)
        : preference?.location || '';
    const cacheOnly = Boolean(query.cacheOnly);

    const queries = buildSuggestedQueries(user, resumeAnalysis);
    if (queries.length === 0 || !hasAnyProfileOrResumeSignal(user, resumeAnalysis)) {
      return {
        items: [],
        total: 0,
        needsProfile: true,
        country,
        location,
        queries: [],
        cached: true,
        attribution: ATTRIBUTION,
      };
    }

    const dedupedDocs = [];
    const seenIdentities = new Set();
    let allCached = true;

    for (const q of queries) {
      const result = await runSearchOrCache({
        q,
        country,
        location,
        page: 1,
        sort: 'relevance',
        contract: '',
        cacheOnly,
      });
      if (!result.cached) {
        allCached = false;
      }
      for (const doc of result.docs) {
        const key = buildIdentityKey(doc);
        if (!seenIdentities.has(key)) {
          seenIdentities.add(key);
          dedupedDocs.push(doc);
        }
      }
    }

    if (dedupedDocs.length === 0) {
      return {
        items: [],
        total: 0,
        needsProfile: false,
        country,
        location,
        queries,
        cached: allCached,
        attribution: ATTRIBUTION,
      };
    }

    const [savedMap, trackedMap] = await Promise.all([
      loadSavedIdMap(userId, dedupedDocs),
      loadTrackedIdMap(userId, dedupedDocs),
    ]);
    const enriched = enrichJobListings({
      docs: dedupedDocs,
      user,
      resumeAnalysis,
      catalog,
      savedMap,
      trackedMap,
    });

    enriched.sort((a, b) => {
      const scoreA = typeof a.fit?.score === 'number' ? a.fit.score : -1;
      const scoreB = typeof b.fit?.score === 'number' ? b.fit.score : -1;
      if (scoreB !== scoreA) return scoreB - scoreA;
      const dateA = a.postedAt ? new Date(a.postedAt).getTime() : 0;
      const dateB = b.postedAt ? new Date(b.postedAt).getTime() : 0;
      return dateB - dateA;
    });

    const topItems = enriched.slice(0, JOB_SUGGESTED_LIMIT);

    return {
      items: topItems,
      total: topItems.length,
      needsProfile: false,
      country,
      location,
      queries,
      cached: allCached,
      attribution: ATTRIBUTION,
    };
  }

  async function getJobDetail(userId, jobId) {
    const listing = await JobListing.findOne({
      _id: jobId,
      expiresAt: { $gt: new Date() },
    });
    if (!listing) {
      throw new AppError(
        'This job listing has expired or is no longer available.',
        404,
        'JOB_EXPIRED',
      );
    }

    const [
      { user, resumeAnalysis, catalog },
      savedDoc,
      trackedDoc,
      cachedInsight,
    ] = await Promise.all([
      loadUserContext(userId),
      SavedJob.findOne({
        user: userId,
        source: listing.source,
        country: listing.country,
        externalId: listing.externalId,
      })
        .select('_id')
        .lean(),
      Application.findOne({
        applicant: userId,
        kind: 'tracked',
        'job.source': listing.source,
        'job.country': listing.country,
        'job.externalId': listing.externalId,
      })
        .select('_id')
        .lean(),
      fitAiService.getCachedExplanation({ userId, job: listing }),
    ]);

    const json = listing.toSafeJSON();
    const extractedSkills = extractJobSkills(json, catalog);
    const fit = scoreJob(user, resumeAnalysis, json, extractedSkills);

    return {
      job: {
        ...json,
        extractedSkills,
        fit,
        saved: Boolean(savedDoc),
        savedId: savedDoc ? savedDoc._id.toString() : null,
        tracked: Boolean(trackedDoc),
        trackedApplicationId: trackedDoc ? trackedDoc._id.toString() : null,
      },
      explanation: cachedInsight?.explanation || null,
      insightSource: cachedInsight?.insightSource || null,
      attribution: ATTRIBUTION,
    };
  }

  async function explainJobFit(userId, jobId) {
    const listing = await JobListing.findOne({
      _id: jobId,
      expiresAt: { $gt: new Date() },
    });
    if (!listing) {
      throw new AppError(
        'This job listing has expired or is no longer available.',
        404,
        'JOB_EXPIRED',
      );
    }

    const { user, resumeAnalysis, catalog } = await loadUserContext(userId);
    const json = listing.toSafeJSON();
    const extractedSkills = extractJobSkills(json, catalog);
    const fitResult = scoreJob(user, resumeAnalysis, json, extractedSkills);

    const aiOutput = await fitAiService.explainFit({
      user,
      resumeAnalysis,
      job: json,
      fitResult,
    });

    return {
      ...aiOutput,
      fit: fitResult,
      extractedSkills,
    };
  }

  async function listSavedJobs(userId, { page = 1, limit = 20 } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
    const skip = (safePage - 1) * safeLimit;

    const [{ user, resumeAnalysis, catalog }, total, savedDocs] =
      await Promise.all([
        loadUserContext(userId),
        SavedJob.countDocuments({ user: userId }),
        SavedJob.find({ user: userId })
          .sort({ savedAt: -1 })
          .skip(skip)
          .limit(safeLimit),
      ]);

    const snapshots = savedDocs.map((d) => d.snapshot).filter(Boolean);
    const trackedMap = await loadTrackedIdMap(userId, snapshots);

    const items = savedDocs.map((savedDoc) => {
      const safe = savedDoc.toSafeJSON();
      const snapshot = safe.snapshot;
      const extractedSkills = extractJobSkills(snapshot, catalog);
      const fit = scoreJob(user, resumeAnalysis, snapshot, extractedSkills);
      const trackedApplicationId =
        trackedMap.get(buildIdentityKey(snapshot)) || null;
      return {
        ...snapshot,
        id: safe.jobId || safe.id,
        jobId: safe.jobId,
        savedId: safe.id,
        saved: true,
        savedAt: safe.savedAt,
        tracked: Boolean(trackedApplicationId),
        trackedApplicationId,
        extractedSkills,
        fit,
      };
    });

    const totalPages = Math.max(1, Math.ceil(total / safeLimit));

    return {
      items,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages,
      },
      maxSaved: JOB_SAVED_MAX_PER_USER,
      attribution: ATTRIBUTION,
    };
  }

  async function saveJob(userId, jobId) {
    const listing = await JobListing.findOne({
      _id: jobId,
      expiresAt: { $gt: new Date() },
    });
    if (!listing) {
      throw new AppError(
        'This job listing has expired or is no longer available.',
        404,
        'JOB_EXPIRED',
      );
    }

    const existing = await SavedJob.findOne({
      user: userId,
      source: listing.source,
      country: listing.country,
      externalId: listing.externalId,
    });

    if (existing) {
      return {
        savedJob: existing.toSafeJSON(),
        alreadySaved: true,
      };
    }

    const currentCount = await SavedJob.countDocuments({ user: userId });
    if (currentCount >= JOB_SAVED_MAX_PER_USER) {
      throw new AppError(
        `Saved jobs limit reached (${JOB_SAVED_MAX_PER_USER}). Remove a saved job before saving another.`,
        409,
        'SAVED_LIMIT_REACHED',
      );
    }

    const snapshot = buildJobSnapshot(listing);

    try {
      const created = await SavedJob.create({
        user: userId,
        job: listing._id,
        source: listing.source,
        country: listing.country,
        externalId: listing.externalId,
        snapshot,
        savedAt: new Date(),
      });
      return {
        savedJob: created.toSafeJSON(),
        alreadySaved: false,
      };
    } catch (err) {
      if (err?.code === 11000) {
        const dupe = await SavedJob.findOne({
          user: userId,
          source: listing.source,
          country: listing.country,
          externalId: listing.externalId,
        });
        if (dupe) {
          return {
            savedJob: dupe.toSafeJSON(),
            alreadySaved: true,
          };
        }
      }
      throw err;
    }
  }

  async function unsaveJob(userId, savedId) {
    const deleted = await SavedJob.findOneAndDelete({
      _id: savedId,
      user: userId,
    });
    if (!deleted) {
      throw new AppError('Saved job not found.', 404, 'NOT_FOUND');
    }
    return {
      removedId: deleted._id.toString(),
    };
  }

  async function getPreferences(userId) {
    const pref = await JobPreference.findOne({ user: userId });
    if (!pref) {
      return {
        country: config.ADZUNA_DEFAULT_COUNTRY,
        location: '',
        roles: [],
        updatedAt: null,
      };
    }
    return pref.toSafeJSON();
  }

  async function updatePreferences(userId, payload) {
    const updateFields = {};
    if (payload.country !== undefined) {
      updateFields.country = payload.country;
    }
    if (payload.location !== undefined) {
      updateFields.location = sanitizeText(payload.location).slice(0, 80);
    }
    if (payload.roles !== undefined) {
      updateFields.roles = dedupeStrings(payload.roles)
        .map((r) => r.slice(0, 60))
        .slice(0, 5);
    }

    const updated = await JobPreference.findOneAndUpdate(
      { user: userId },
      {
        $set: updateFields,
        $setOnInsert: {
          user: userId,
          ...(updateFields.country === undefined
            ? { country: config.ADZUNA_DEFAULT_COUNTRY }
            : {}),
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true },
    );

    return updated.toSafeJSON();
  }

  return {
    searchJobs,
    getSuggestedJobs,
    getJobDetail,
    explainJobFit,
    listSavedJobs,
    saveJob,
    unsaveJob,
    getPreferences,
    updatePreferences,
  };
}

const defaultJobService = createJobService();

export default defaultJobService;
