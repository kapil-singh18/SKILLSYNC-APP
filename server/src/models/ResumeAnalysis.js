import mongoose from 'mongoose';
import {
  RESUME_EXPERIENCE_LEVELS,
  RESUME_LENGTH_ASSESSMENTS,
  RESUME_SKILL_CATEGORIES,
  RESUME_SKILL_CONFIDENCE,
  RESUME_TIP_PRIORITIES,
  RESUME_TIP_SECTIONS,
} from '../config/resumes.js';

const detectedSkillSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    key: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 60,
    },
    category: {
      type: String,
      enum: RESUME_SKILL_CATEGORIES,
      required: true,
    },
    evidence: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    confidence: {
      type: String,
      enum: RESUME_SKILL_CONFIDENCE,
      required: true,
    },
  },
  { _id: false },
);

const suggestedRoleSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    fitReason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
  },
  { _id: false },
);

const improvementTipSchema = new mongoose.Schema(
  {
    section: {
      type: String,
      enum: RESUME_TIP_SECTIONS,
      required: true,
    },
    tip: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    priority: {
      type: String,
      enum: RESUME_TIP_PRIORITIES,
      required: true,
    },
  },
  { _id: false },
);

const atsChecksSchema = new mongoose.Schema(
  {
    hasContactInfo: {
      type: Boolean,
      required: true,
    },
    hasSkillsSection: {
      type: Boolean,
      required: true,
    },
    hasEducation: {
      type: Boolean,
      required: true,
    },
    hasExperienceOrProjects: {
      type: Boolean,
      required: true,
    },
    lengthAssessment: {
      type: String,
      enum: RESUME_LENGTH_ASSESSMENTS,
      required: true,
    },
    hasQuantifiedAchievements: {
      type: Boolean,
      required: true,
    },
  },
  { _id: false },
);

const resumeAnalysisSchema = new mongoose.Schema(
  {
    resume: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resume',
      required: true,
      unique: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    model: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    promptVersion: {
      type: String,
      required: true,
      trim: true,
      maxlength: 20,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 400,
    },
    experienceLevel: {
      type: String,
      enum: RESUME_EXPERIENCE_LEVELS,
      required: true,
    },
    yearsOfExperience: {
      type: Number,
      min: 0,
      max: 50,
      default: null,
    },
    detectedSkills: {
      type: [detectedSkillSchema],
      default: [],
    },
    strengths: {
      type: [String],
      default: [],
    },
    gaps: {
      type: [String],
      default: [],
    },
    suggestedRoles: {
      type: [suggestedRoleSchema],
      default: [],
    },
    improvementTips: {
      type: [improvementTipSchema],
      default: [],
    },
    atsChecks: {
      type: atsChecksSchema,
      required: true,
    },
    importedSkillKeys: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

resumeAnalysisSchema.index({ user: 1, createdAt: -1 });

resumeAnalysisSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    resumeId: this.resume.toString(),
    model: this.model,
    promptVersion: this.promptVersion,
    summary: this.summary,
    experienceLevel: this.experienceLevel,
    yearsOfExperience: this.yearsOfExperience ?? null,
    detectedSkills: (this.detectedSkills || []).map((s) => ({
      name: s.name,
      key: s.key,
      category: s.category,
      evidence: s.evidence,
      confidence: s.confidence,
    })),
    strengths: [...(this.strengths || [])],
    gaps: [...(this.gaps || [])],
    suggestedRoles: (this.suggestedRoles || []).map((r) => ({
      title: r.title,
      fitReason: r.fitReason,
    })),
    improvementTips: (this.improvementTips || []).map((t) => ({
      section: t.section,
      tip: t.tip,
      priority: t.priority,
    })),
    atsChecks: {
      hasContactInfo: Boolean(this.atsChecks?.hasContactInfo),
      hasSkillsSection: Boolean(this.atsChecks?.hasSkillsSection),
      hasEducation: Boolean(this.atsChecks?.hasEducation),
      hasExperienceOrProjects: Boolean(this.atsChecks?.hasExperienceOrProjects),
      lengthAssessment: this.atsChecks?.lengthAssessment || 'good',
      hasQuantifiedAchievements: Boolean(
        this.atsChecks?.hasQuantifiedAchievements,
      ),
    },
    importedSkillKeys: [...(this.importedSkillKeys || [])],
    createdAt: this.createdAt,
  };
};

resumeAnalysisSchema.methods.toSummaryJSON = function toSummaryJSON() {
  return {
    summary: this.summary,
    experienceLevel: this.experienceLevel,
    yearsOfExperience: this.yearsOfExperience ?? null,
    detectedSkillsCount: Array.isArray(this.detectedSkills)
      ? this.detectedSkills.length
      : 0,
    analyzedAt: this.createdAt,
  };
};

const ResumeAnalysis = mongoose.model('ResumeAnalysis', resumeAnalysisSchema);

export default ResumeAnalysis;
