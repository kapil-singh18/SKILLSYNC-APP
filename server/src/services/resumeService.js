import path from 'node:path';
import {
  RESUME_ANALYSIS_TIMEOUT_MS,
  RESUME_IMPORT_MAX_KEYS,
  RESUME_MAX_PER_USER,
  RESUME_PROFILE_MAX_SKILLS,
  RESUME_REANALYSIS_DAILY_LIMIT,
} from '../config/resumes.js';
import Resume from '../models/Resume.js';
import ResumeAnalysis from '../models/ResumeAnalysis.js';
import { SKILL_LEVELS } from '../models/User.js';
import AppError from '../utils/AppError.js';
import { computeAtsChecks } from '../utils/atsChecks.js';
import { sanitizeText, slugifySkill } from '../utils/sanitize.js';
import defaultGeminiClient from './ai/geminiClient.js';
import { updateOwnProfile } from './profileService.js';
import { createResumeAnalysisService } from './resume/analysisService.js';
import { parseResumeBuffer } from './resume/parserService.js';
import defaultUploadService from './uploadService.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function deriveDefaultLabel(originalName) {
  const ext = path.extname(originalName || '');
  const stem = ext ? originalName.slice(0, -ext.length) : originalName;
  const cleaned = sanitizeText(stem).slice(0, 80).trim();
  return cleaned || 'Resume';
}

function runAnalysisWithTimeout(promise, timeoutMs) {
  let timeoutId;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(
        new AppError(
          'Resume analysis timed out. Please try again.',
          503,
          'AI_UNAVAILABLE',
        ),
      );
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timeoutId);
  });
}

export function createResumeService({
  uploadService = defaultUploadService,
  geminiClient = defaultGeminiClient,
  parseOptions = {},
  analysisTimeoutMs = RESUME_ANALYSIS_TIMEOUT_MS,
} = {}) {
  const analysisService = createResumeAnalysisService(geminiClient);

  async function uploadResume(user, resumeFile, rawLabel) {
    const userId = user._id;

    const existingCount = await Resume.countDocuments({ user: userId });
    if (existingCount >= RESUME_MAX_PER_USER) {
      throw new AppError(
        `You can store up to ${RESUME_MAX_PER_USER} resumes. Delete an existing resume before uploading a new one.`,
        409,
        'RESUME_LIMIT_REACHED',
      );
    }

    const parsed = await parseResumeBuffer(
      resumeFile.buffer,
      resumeFile.mimeType,
      parseOptions,
    );

    const duplicate = await Resume.exists({
      user: userId,
      textHash: parsed.textHash,
    });
    if (duplicate) {
      throw new AppError(
        'This resume matches one you have already uploaded.',
        409,
        'DUPLICATE_RESUME',
      );
    }

    const stored = await uploadService.uploadResume(
      resumeFile.buffer,
      resumeFile.ext,
    );

    const cleanLabel =
      typeof rawLabel === 'string' && sanitizeText(rawLabel).length > 0
        ? sanitizeText(rawLabel).slice(0, 80)
        : deriveDefaultLabel(resumeFile.originalName);

    const isPrimary = existingCount === 0;

    try {
      const created = await Resume.create({
        user: userId,
        label: cleanLabel,
        file: {
          publicId: stored.publicId,
          url: '',
          originalName: resumeFile.originalName,
          mimeType: resumeFile.mimeType,
          sizeBytes: resumeFile.sizeBytes,
          pageCount: parsed.pageCount,
        },
        textHash: parsed.textHash,
        textLength: parsed.textLength,
        isPrimary,
        status: 'uploaded',
        failureCode: null,
        analysisVersion: 0,
      });

      return { resume: created.toSafeJSON() };
    } catch (err) {
      await uploadService.deleteResume(stored.publicId).catch(() => {});
      throw err;
    }
  }

  async function listResumes(userId) {
    const resumes = await Resume.find({ user: userId }).sort({ createdAt: -1 });
    if (resumes.length === 0) {
      return { resumes: [] };
    }

    const resumeIds = resumes.map((r) => r._id);
    const analyses = await ResumeAnalysis.find({
      resume: { $in: resumeIds },
      user: userId,
    });
    const analysisByResumeId = new Map(
      analyses.map((a) => [a.resume.toString(), a]),
    );

    return {
      resumes: resumes.map((doc) => {
        const analysis = analysisByResumeId.get(doc._id.toString()) || null;
        return {
          ...doc.toSafeJSON(),
          latestAnalysis: analysis ? analysis.toSummaryJSON() : null,
        };
      }),
    };
  }

  async function getResumeById(userId, resumeId) {
    const resume = await Resume.findOne({ _id: resumeId, user: userId });
    if (!resume) {
      throw new AppError('Resume not found', 404, 'RESUME_NOT_FOUND');
    }

    const analysis = await ResumeAnalysis.findOne({
      resume: resume._id,
      user: userId,
    });

    return {
      resume: resume.toSafeJSON(),
      analysis: analysis ? analysis.toSafeJSON() : null,
    };
  }

  async function updateResume(userId, resumeId, payload) {
    const resume = await Resume.findOne({ _id: resumeId, user: userId });
    if (!resume) {
      throw new AppError('Resume not found', 404, 'RESUME_NOT_FOUND');
    }

    if (payload.isPrimary === false) {
      throw new AppError(
        'You must keep one primary resume. Set another resume as primary instead.',
        422,
        'CANNOT_UNSET_PRIMARY',
      );
    }

    if (payload.isPrimary === true && !resume.isPrimary) {
      // Unset existing primary first, then set target primary atomically
      await Resume.updateMany(
        { user: userId, _id: { $ne: resume._id }, isPrimary: true },
        { $set: { isPrimary: false } },
      );
      resume.isPrimary = true;
    }

    if (payload.label !== undefined) {
      const cleanLabel = sanitizeText(payload.label).slice(0, 80);
      if (!cleanLabel) {
        throw new AppError('Label cannot be empty', 422, 'VALIDATION_ERROR');
      }
      resume.label = cleanLabel;
    }

    await resume.save();

    const analysis = await ResumeAnalysis.findOne({
      resume: resume._id,
      user: userId,
    });

    return {
      resume: {
        ...resume.toSafeJSON(),
        latestAnalysis: analysis ? analysis.toSummaryJSON() : null,
      },
    };
  }

  async function deleteResume(userId, resumeId) {
    const resume = await Resume.findOne({ _id: resumeId, user: userId });
    if (!resume) {
      throw new AppError('Resume not found', 404, 'RESUME_NOT_FOUND');
    }

    if (resume.status === 'analyzing') {
      throw new AppError(
        'Cannot delete a resume while analysis is in progress. Please wait a moment.',
        409,
        'ANALYSIS_IN_PROGRESS',
      );
    }

    if (resume.file?.publicId) {
      await uploadService.deleteResume(resume.file.publicId);
    }

    const wasPrimary = Boolean(resume.isPrimary);

    await Promise.all([
      ResumeAnalysis.deleteOne({ resume: resume._id, user: userId }),
      Resume.deleteOne({ _id: resume._id, user: userId }),
    ]);

    let promotedPrimaryId = null;
    if (wasPrimary) {
      const nextResume = await Resume.findOne({ user: userId }).sort({
        createdAt: -1,
      });
      if (nextResume) {
        nextResume.isPrimary = true;
        await nextResume.save();
        promotedPrimaryId = nextResume._id.toString();
      }
    }

    return {
      deleted: true,
      id: resume._id.toString(),
      promotedPrimaryId,
    };
  }

  async function analyzeResume(userId, resumeId) {
    const existing = await Resume.findOne({ _id: resumeId, user: userId });
    if (!existing) {
      throw new AppError('Resume not found', 404, 'RESUME_NOT_FOUND');
    }

    if (existing.status === 'analyzing') {
      throw new AppError(
        'Analysis is already in progress for this resume.',
        409,
        'ANALYSIS_IN_PROGRESS',
      );
    }

    const now = new Date();
    const cutoff = new Date(now.getTime() - MS_PER_DAY);
    const isReanalysis = (existing.analysisVersion || 0) >= 1;
    const recentReanalyses = (existing.reanalysisTimestamps || []).filter(
      (ts) => ts && new Date(ts) > cutoff,
    );

    if (isReanalysis && recentReanalyses.length >= RESUME_REANALYSIS_DAILY_LIMIT) {
      throw new AppError(
        `Daily re-analysis limit reached (${RESUME_REANALYSIS_DAILY_LIMIT} per resume per day). Please try again tomorrow.`,
        429,
        'RATE_LIMIT_EXCEEDED',
      );
    }

    // Fail fast if Gemini is not configured before flipping status
    geminiClient.ensureConfigured();

    const updateSet = {
      status: 'analyzing',
      failureCode: null,
      reanalysisTimestamps: isReanalysis
        ? [...recentReanalyses, now]
        : recentReanalyses,
    };

    const claimed = await Resume.findOneAndUpdate(
      {
        _id: resumeId,
        user: userId,
        status: { $ne: 'analyzing' },
      },
      { $set: updateSet },
      { new: true },
    );

    if (!claimed) {
      throw new AppError(
        'Analysis is already in progress for this resume.',
        409,
        'ANALYSIS_IN_PROGRESS',
      );
    }

    let finalStatus = 'failed';
    let failureCode = 'ANALYSIS_FAILED';

    try {
      const work = async () => {
        const buffer = await uploadService.downloadResumeBuffer(
          claimed.file.publicId,
        );
        const parsed = await parseResumeBuffer(
          buffer,
          claimed.file.mimeType,
          parseOptions,
        );
        const atsChecks = computeAtsChecks(parsed.text);
        const aiResult = await analysisService.analyzeNormalizedText(parsed.text);

        const prevAnalysis = await ResumeAnalysis.findOne({
          resume: claimed._id,
          user: userId,
        }).select('importedSkillKeys');

        const newKeysSet = new Set(aiResult.detectedSkills.map((s) => s.key));
        const carriedImportedKeys = Array.isArray(prevAnalysis?.importedSkillKeys)
          ? prevAnalysis.importedSkillKeys.filter((k) => newKeysSet.has(k))
          : [];

        await ResumeAnalysis.deleteOne({
          resume: claimed._id,
          user: userId,
        });

        const analysisDoc = await ResumeAnalysis.create({
          resume: claimed._id,
          user: userId,
          model: aiResult.model,
          promptVersion: aiResult.promptVersion,
          summary: aiResult.summary,
          experienceLevel: aiResult.experienceLevel,
          yearsOfExperience: aiResult.yearsOfExperience,
          detectedSkills: aiResult.detectedSkills,
          strengths: aiResult.strengths,
          gaps: aiResult.gaps,
          suggestedRoles: aiResult.suggestedRoles,
          improvementTips: aiResult.improvementTips,
          atsChecks,
          importedSkillKeys: carriedImportedKeys,
        });

        return analysisDoc;
      };

      const analysisDoc = await runAnalysisWithTimeout(work(), analysisTimeoutMs);
      finalStatus = 'analyzed';
      failureCode = null;

      const updatedResume = await Resume.findOneAndUpdate(
        { _id: claimed._id, user: userId },
        {
          $set: { status: 'analyzed', failureCode: null },
          $inc: { analysisVersion: 1 },
        },
        { new: true },
      );

      return {
        resume: (updatedResume || claimed).toSafeJSON(),
        analysis: analysisDoc.toSafeJSON(),
      };
    } catch (err) {
      finalStatus = 'failed';
      failureCode = err instanceof AppError ? err.code : 'ANALYSIS_FAILED';
      await Resume.updateOne(
        { _id: claimed._id, user: userId },
        {
          $set: {
            status: finalStatus,
            failureCode,
          },
        },
      ).catch(() => {});
      throw err;
    } finally {
      // Safety net ensuring the resume never remains stuck in "analyzing"
      if (finalStatus !== 'analyzed') {
        await Resume.updateOne(
          { _id: claimed._id, user: userId, status: 'analyzing' },
          {
            $set: {
              status: 'failed',
              failureCode: failureCode || 'ANALYSIS_FAILED',
            },
          },
        ).catch(() => {});
      }
    }
  }

  async function getDownloadUrl(userId, resumeId) {
    const resume = await Resume.findOne({ _id: resumeId, user: userId });
    if (!resume) {
      throw new AppError('Resume not found', 404, 'RESUME_NOT_FOUND');
    }

    return uploadService.generateResumeSignedUrl(resume.file?.publicId);
  }

  async function importSkillsToProfile(user, resumeId, { keys, levels = {} }) {
    const resume = await Resume.findOne({ _id: resumeId, user: user._id });
    if (!resume) {
      throw new AppError('Resume not found', 404, 'RESUME_NOT_FOUND');
    }

    const analysis = await ResumeAnalysis.findOne({
      resume: resume._id,
      user: user._id,
    });
    if (!analysis) {
      throw new AppError(
        'Analyze this resume before importing skills',
        422,
        'RESUME_NOT_ANALYZED',
      );
    }

    const normalizedRequestedKeys = [];
    const seenRequested = new Set();
    for (const rawKey of keys) {
      const normKey = slugifySkill(rawKey);
      if (normKey && !seenRequested.has(normKey)) {
        seenRequested.add(normKey);
        normalizedRequestedKeys.push(normKey);
      }
    }

    if (
      normalizedRequestedKeys.length === 0 ||
      normalizedRequestedKeys.length > RESUME_IMPORT_MAX_KEYS
    ) {
      throw new AppError(
        `Select between 1 and ${RESUME_IMPORT_MAX_KEYS} detected skills to import`,
        422,
        'VALIDATION_ERROR',
      );
    }

    const detectedByKey = new Map(
      (analysis.detectedSkills || []).map((s) => [s.key, s]),
    );

    const unknownKeys = normalizedRequestedKeys.filter(
      (key) => !detectedByKey.has(key),
    );
    if (unknownKeys.length > 0) {
      throw new AppError(
        'One or more selected skills do not belong to this resume analysis',
        422,
        'INVALID_SKILL_KEYS',
        unknownKeys.map((k) => ({
          location: 'body',
          field: 'keys',
          message: `Unknown skill key: ${k}`,
        })),
      );
    }

    const existingSkills = Array.isArray(user.profile?.skills)
      ? user.profile.skills
      : [];
    const existingKeys = new Set(existingSkills.map((s) => s.key));

    const toAdd = [];
    const skipped = [];

    for (const key of normalizedRequestedKeys) {
      if (existingKeys.has(key)) {
        skipped.push(key);
        continue;
      }

      const detected = detectedByKey.get(key);
      const requestedLevel = levels?.[key];
      const level = SKILL_LEVELS.includes(requestedLevel)
        ? requestedLevel
        : 'beginner';

      toAdd.push({
        name: detected.name.slice(0, 40),
        key,
        level,
      });
    }

    const remainingSlots = Math.max(
      0,
      RESUME_PROFILE_MAX_SKILLS - existingSkills.length,
    );

    if (toAdd.length > remainingSlots) {
      throw new AppError(
        remainingSlots === 0
          ? `Your profile already has the maximum of ${RESUME_PROFILE_MAX_SKILLS} skills. Remove a skill before importing more.`
          : `You can only add ${remainingSlots} more skill${remainingSlots === 1 ? '' : 's'} before reaching the ${RESUME_PROFILE_MAX_SKILLS}-skill profile limit.`,
        422,
        'PROFILE_SKILL_CAP',
      );
    }

    let profileResult = null;
    if (toAdd.length > 0) {
      const mergedPayloadSkills = [
        ...existingSkills.map((s) => ({
          name: s.name,
          level: s.level,
        })),
        ...toAdd.map((s) => ({
          name: s.name,
          level: s.level,
        })),
      ];
      profileResult = await updateOwnProfile(user, {
        skills: mergedPayloadSkills,
      });
    }

    const existingImported = new Set(analysis.importedSkillKeys || []);
    for (const key of normalizedRequestedKeys) {
      existingImported.add(key);
    }
    analysis.importedSkillKeys = [...existingImported];
    await analysis.save();

    return {
      added: toAdd.map((s) => ({
        name: s.name,
        key: s.key,
        level: s.level,
        verified: false,
      })),
      skipped,
      importedSkillKeys: [...analysis.importedSkillKeys],
      ...(profileResult
        ? {
            profile: profileResult.profile,
            completeness: profileResult.completeness,
          }
        : {}),
    };
  }

  async function getPrimarySummary(userId) {
    const primary = await Resume.findOne({ user: userId, isPrimary: true });
    if (!primary) {
      return {
        hasResume: false,
        resumeId: null,
        label: null,
        status: null,
        analyzedAt: null,
        experienceLevel: null,
        topSkills: [],
        suggestedRoles: [],
      };
    }

    const analysis = await ResumeAnalysis.findOne({
      resume: primary._id,
      user: userId,
    });

    if (!analysis) {
      return {
        hasResume: true,
        resumeId: primary._id.toString(),
        label: primary.label,
        status: primary.status,
        analyzedAt: null,
        experienceLevel: null,
        topSkills: [],
        suggestedRoles: [],
      };
    }

    const confidenceWeight = { high: 3, medium: 2, low: 1 };
    const sortedSkills = [...(analysis.detectedSkills || [])]
      .sort(
        (a, b) =>
          (confidenceWeight[b.confidence] || 0) -
          (confidenceWeight[a.confidence] || 0),
      )
      .slice(0, 6)
      .map((s) => ({
        name: s.name,
        key: s.key,
        category: s.category,
        confidence: s.confidence,
      }));

    return {
      hasResume: true,
      resumeId: primary._id.toString(),
      label: primary.label,
      status: primary.status,
      analyzedAt: analysis.createdAt,
      experienceLevel: analysis.experienceLevel,
      topSkills: sortedSkills,
      suggestedRoles: (analysis.suggestedRoles || []).map((r) => ({
        title: r.title,
        fitReason: r.fitReason,
      })),
    };
  }

  return {
    uploadResume,
    listResumes,
    getResumeById,
    updateResume,
    deleteResume,
    analyzeResume,
    getDownloadUrl,
    importSkillsToProfile,
    getPrimarySummary,
  };
}

const defaultResumeService = createResumeService();

export default defaultResumeService;
