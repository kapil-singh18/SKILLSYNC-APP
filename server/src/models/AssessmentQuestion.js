import mongoose from 'mongoose';
import { SKILL_LEVELS } from './User.js';

const assessmentQuestionSchema = new mongoose.Schema(
  {
    skillKey: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    skillName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
    },
    level: {
      type: String,
      enum: SKILL_LEVELS,
      required: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 400,
    },
    options: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: 200,
        },
      ],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length === 4,
        message: 'Each question must have exactly 4 options',
      },
    },
    correctIndex: {
      type: Number,
      required: true,
      min: 0,
      max: 3,
    },
    explanation: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    hash: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['active', 'flagged'],
      default: 'active',
    },
    reportCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    source: {
      type: String,
      enum: ['gemini'],
      default: 'gemini',
    },
    model: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

assessmentQuestionSchema.index({ skillKey: 1, level: 1, status: 1 });
assessmentQuestionSchema.index(
  { skillKey: 1, level: 1, hash: 1 },
  { unique: true },
);

const AssessmentQuestion = mongoose.model(
  'AssessmentQuestion',
  assessmentQuestionSchema,
);

export default AssessmentQuestion;
