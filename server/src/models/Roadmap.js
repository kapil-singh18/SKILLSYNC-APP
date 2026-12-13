import mongoose from 'mongoose';
import {
  ROADMAP_LEVELS,
  ROADMAP_MAX_PHASES,
  ROADMAP_MAX_STEP_HOURS,
  ROADMAP_MAX_STEP_SKILL_KEYS,
  ROADMAP_MAX_TOTAL_STEPS,
  ROADMAP_MAX_WEEKLY_HOURS,
  ROADMAP_MIN_PHASES,
  ROADMAP_MIN_STEP_HOURS,
  ROADMAP_MIN_TOTAL_STEPS,
  ROADMAP_MIN_WEEKLY_HOURS,
  ROADMAP_PHASE_MAX_STEPS,
  ROADMAP_PHASE_MIN_STEPS,
  ROADMAP_STATUSES,
  ROADMAP_STEP_TYPES,
} from '../config/roadmaps.js';

const roadmapStepSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120,
  },
  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 400,
  },
  type: {
    type: String,
    enum: ROADMAP_STEP_TYPES,
    required: true,
  },
  estimatedHours: {
    type: Number,
    required: true,
    min: ROADMAP_MIN_STEP_HOURS,
    max: ROADMAP_MAX_STEP_HOURS,
  },
  skillKeys: {
    type: [String],
    default: [],
    validate: {
      validator: (arr) =>
        Array.isArray(arr) && arr.length <= ROADMAP_MAX_STEP_SKILL_KEYS,
      message: `A step can reference at most ${ROADMAP_MAX_STEP_SKILL_KEYS} skills`,
    },
  },
  searchQuery: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
  },
  plannedWeek: {
    type: Number,
    required: true,
    min: 1,
  },
  completed: {
    type: Boolean,
    default: false,
  },
  completedAt: {
    type: Date,
    default: null,
  },
});

const roadmapPhaseSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
  },
  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 300,
  },
  steps: {
    type: [roadmapStepSchema],
    required: true,
    validate: {
      validator: (arr) =>
        Array.isArray(arr) &&
        arr.length >= ROADMAP_PHASE_MIN_STEPS &&
        arr.length <= ROADMAP_PHASE_MAX_STEPS,
      message: `Each phase must have between ${ROADMAP_PHASE_MIN_STEPS} and ${ROADMAP_PHASE_MAX_STEPS} steps`,
    },
  },
});

const roadmapProgressSchema = new mongoose.Schema(
  {
    completedSteps: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalSteps: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalHours: {
      type: Number,
      default: 0,
      min: 0,
    },
    completedHours: {
      type: Number,
      default: 0,
      min: 0,
    },
    percent: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
  },
  { _id: false },
);

const roadmapSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    goal: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    startingLevel: {
      type: String,
      enum: ROADMAP_LEVELS,
      required: true,
    },
    weeklyHours: {
      type: Number,
      required: true,
      min: ROADMAP_MIN_WEEKLY_HOURS,
      max: ROADMAP_MAX_WEEKLY_HOURS,
    },
    durationWeeks: {
      type: Number,
      required: true,
      min: 1,
    },
    status: {
      type: String,
      enum: ROADMAP_STATUSES,
      default: 'active',
    },
    model: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    startedAt: {
      type: Date,
      required: true,
    },
    targetDate: {
      type: Date,
      required: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    phases: {
      type: [roadmapPhaseSchema],
      required: true,
      validate: [
        {
          validator: (arr) =>
            Array.isArray(arr) &&
            arr.length >= ROADMAP_MIN_PHASES &&
            arr.length <= ROADMAP_MAX_PHASES,
          message: `A roadmap must contain between ${ROADMAP_MIN_PHASES} and ${ROADMAP_MAX_PHASES} phases`,
        },
        {
          validator: (arr) => {
            if (!Array.isArray(arr)) return false;
            const totalSteps = arr.reduce(
              (sum, p) => sum + (Array.isArray(p?.steps) ? p.steps.length : 0),
              0,
            );
            return (
              totalSteps >= ROADMAP_MIN_TOTAL_STEPS &&
              totalSteps <= ROADMAP_MAX_TOTAL_STEPS
            );
          },
          message: `A roadmap must have between ${ROADMAP_MIN_TOTAL_STEPS} and ${ROADMAP_MAX_TOTAL_STEPS} total steps`,
        },
      ],
    },
    progress: {
      type: roadmapProgressSchema,
      default: () => ({
        completedSteps: 0,
        totalSteps: 0,
        totalHours: 0,
        completedHours: 0,
        percent: 0,
      }),
    },
  },
  { timestamps: true },
);

roadmapSchema.index({ user: 1, status: 1, updatedAt: -1 });

const Roadmap = mongoose.model('Roadmap', roadmapSchema);

export default Roadmap;
