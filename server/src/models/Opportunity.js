import mongoose from 'mongoose';
import {
  OPPORTUNITY_EXPERIENCE_LEVELS,
  OPPORTUNITY_MAX_OPENINGS,
  OPPORTUNITY_STATUSES,
  OPPORTUNITY_TYPES,
  OPPORTUNITY_WORK_MODES,
} from '../config/opportunities.js';

const { Schema } = mongoose;

const opportunitySchema = new Schema(
  {
    poster: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 120,
    },
    organization: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },
    type: {
      type: String,
      enum: OPPORTUNITY_TYPES,
      required: true,
    },
    workMode: {
      type: String,
      enum: OPPORTUNITY_WORK_MODES,
      required: true,
    },
    location: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    requiredSkills: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 10,
        message: 'Required skills cannot exceed 10 items.',
      },
    },
    experienceLevel: {
      type: String,
      enum: OPPORTUNITY_EXPERIENCE_LEVELS,
      required: true,
    },
    stipendMin: {
      type: Number,
      min: 0,
      default: null,
    },
    stipendMax: {
      type: Number,
      min: 0,
      default: null,
    },
    currency: {
      type: String,
      uppercase: true,
      trim: true,
      maxlength: 3,
      default: '',
    },
    applyDeadline: {
      type: Date,
      default: null,
    },
    openings: {
      type: Number,
      min: 1,
      max: OPPORTUNITY_MAX_OPENINGS,
      default: 1,
    },
    status: {
      type: String,
      enum: OPPORTUNITY_STATUSES,
      default: 'draft',
    },
    applicantCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    version: {
      type: Number,
      min: 1,
      default: 1,
    },
  },
  {
    timestamps: true,
  },
);

opportunitySchema.index({ status: 1, createdAt: -1 });
opportunitySchema.index({ poster: 1, status: 1 });
opportunitySchema.index({ requiredSkills: 1 });
opportunitySchema.index({
  title: 'text',
  organization: 'text',
  description: 'text',
});

opportunitySchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    poster: this.poster?.toString?.() || String(this.poster),
    title: this.title,
    organization: this.organization || '',
    description: this.description,
    type: this.type,
    workMode: this.workMode,
    location: this.location || '',
    requiredSkills: Array.isArray(this.requiredSkills)
      ? [...this.requiredSkills]
      : [],
    experienceLevel: this.experienceLevel,
    stipendMin: typeof this.stipendMin === 'number' ? this.stipendMin : null,
    stipendMax: typeof this.stipendMax === 'number' ? this.stipendMax : null,
    currency: this.currency || '',
    applyDeadline: this.applyDeadline || null,
    openings: this.openings || 1,
    status: this.status,
    closedAt: this.closedAt || null,
    version: this.version || 1,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const Opportunity =
  mongoose.models.Opportunity ||
  mongoose.model('Opportunity', opportunitySchema);

export default Opportunity;
