import mongoose from 'mongoose';
import { SKILL_LEVELS } from './User.js';

const attemptQuestionSchema = new mongoose.Schema(
  {
    question: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AssessmentQuestion',
      required: true,
    },
    optionOrder: {
      type: [Number],
      required: true,
      validate: {
        validator: (arr) =>
          Array.isArray(arr) &&
          arr.length === 4 &&
          [0, 1, 2, 3].every((n) => arr.includes(n)),
        message: 'optionOrder must be a permutation of [0, 1, 2, 3]',
      },
    },
  },
  { _id: false },
);

const attemptAnswerSchema = new mongoose.Schema(
  {
    questionIndex: {
      type: Number,
      required: true,
      min: 0,
      max: 9,
    },
    selectedDisplayIndex: {
      type: Number,
      required: true,
      min: 0,
      max: 3,
    },
  },
  { _id: false },
);

const assessmentAttemptSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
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
    questions: {
      type: [attemptQuestionSchema],
      required: true,
    },
    answers: {
      type: [attemptAnswerSchema],
      default: [],
    },
    startedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['in_progress', 'submitted', 'expired'],
      default: 'in_progress',
    },
    score: {
      type: Number,
      default: null,
      min: 0,
    },
    total: {
      type: Number,
      required: true,
      min: 1,
    },
    percent: {
      type: Number,
      default: null,
      min: 0,
      max: 100,
    },
    passed: {
      type: Boolean,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

assessmentAttemptSchema.index({ user: 1, status: 1 });
assessmentAttemptSchema.index({ user: 1, skillKey: 1, level: 1, createdAt: -1 });
assessmentAttemptSchema.index(
  { user: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'in_progress' },
  },
);

const AssessmentAttempt = mongoose.model(
  'AssessmentAttempt',
  assessmentAttemptSchema,
);

export default AssessmentAttempt;
