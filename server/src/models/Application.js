import mongoose from 'mongoose';
import {
  OPPORTUNITY_APPLICATION_STATUSES,
  TRACKED_APPLICATION_STATUSES,
} from '../config/opportunities.js';

const { Schema } = mongoose;

const ALL_APPLICATION_STATUSES = [
  ...new Set([
    ...TRACKED_APPLICATION_STATUSES,
    ...OPPORTUNITY_APPLICATION_STATUSES,
  ]),
];

const ACTIVE_OPPORTUNITY_UNIQUE_STATUSES = OPPORTUNITY_APPLICATION_STATUSES.filter(
  (s) => s !== 'withdrawn',
);

const statusHistoryEntrySchema = new Schema(
  {
    status: {
      type: String,
      enum: ALL_APPLICATION_STATUSES,
      required: true,
    },
    at: {
      type: Date,
      default: Date.now,
      required: true,
    },
    by: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { _id: false },
);

const trackedJobSnapshotSchema = new Schema(
  {
    title: {
      type: String,
      trim: true,
      maxlength: 160,
      default: '',
    },
    company: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    location: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    redirectUrl: {
      type: String,
      trim: true,
      maxlength: 2048,
      default: '',
    },
    source: {
      type: String,
      enum: ['adzuna', 'manual'],
      default: 'manual',
    },
    externalId: {
      type: String,
      trim: true,
      maxlength: 120,
      default: undefined,
    },
    country: {
      type: String,
      lowercase: true,
      trim: true,
      maxlength: 10,
      default: '',
    },
  },
  { _id: false },
);

const profileSnapshotEducationSchema = new Schema(
  {
    institution: { type: String, trim: true, maxlength: 120, default: '' },
    fieldOfStudy: { type: String, trim: true, maxlength: 120, default: '' },
    graduationYear: { type: Number, default: null },
  },
  { _id: false },
);

const profileSnapshotSkillSchema = new Schema(
  {
    name: { type: String, trim: true, maxlength: 40, required: true },
    key: { type: String, trim: true, lowercase: true, maxlength: 60, required: true },
    level: { type: String, trim: true, default: 'beginner' },
    verified: { type: Boolean, default: false },
  },
  { _id: false },
);

const profileSnapshotLinksSchema = new Schema(
  {
    github: { type: String, trim: true, default: '' },
    linkedin: { type: String, trim: true, default: '' },
    portfolio: { type: String, trim: true, default: '' },
  },
  { _id: false },
);

const profileSnapshotSchema = new Schema(
  {
    name: { type: String, trim: true, maxlength: 60, default: '' },
    headline: { type: String, trim: true, maxlength: 100, default: '' },
    education: { type: profileSnapshotEducationSchema, default: () => ({}) },
    skills: { type: [profileSnapshotSkillSchema], default: [] },
    links: { type: profileSnapshotLinksSchema, default: () => ({}) },
  },
  { _id: false },
);

const applicationSchema = new Schema(
  {
    applicant: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    kind: {
      type: String,
      enum: ['tracked', 'opportunity'],
      required: true,
    },
    opportunity: {
      type: Schema.Types.ObjectId,
      ref: 'Opportunity',
      default: null,
    },
    job: {
      type: trackedJobSnapshotSchema,
      default: undefined,
    },
    status: {
      type: String,
      enum: ALL_APPLICATION_STATUSES,
      required: true,
      validate: {
        validator(val) {
          const docKind =
            typeof this.getFilter === 'function'
              ? this.getFilter()?.kind
              : this.kind;
          if (docKind === 'tracked') {
            return TRACKED_APPLICATION_STATUSES.includes(val);
          }
          if (docKind === 'opportunity') {
            return OPPORTUNITY_APPLICATION_STATUSES.includes(val);
          }
          return false;
        },
        message: 'Invalid application status for kind.',
      },
    },
    statusHistory: {
      type: [statusHistoryEntrySchema],
      default: [],
    },
    appliedAt: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    coverNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    resume: {
      type: Schema.Types.ObjectId,
      ref: 'Resume',
      default: null,
    },
    profileSnapshot: {
      type: profileSnapshotSchema,
      default: undefined,
    },
    posterNotes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    nextActionAt: {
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

applicationSchema.index({ applicant: 1, kind: 1, status: 1, updatedAt: -1 });
applicationSchema.index({ opportunity: 1, status: 1, createdAt: -1 });
applicationSchema.index({ applicant: 1, kind: 1, createdAt: -1 });
applicationSchema.index(
  { applicant: 1, opportunity: 1 },
  {
    unique: true,
    partialFilterExpression: {
      kind: 'opportunity',
      status: { $in: ACTIVE_OPPORTUNITY_UNIQUE_STATUSES },
    },
  },
);
applicationSchema.index(
  { applicant: 1, 'job.source': 1, 'job.country': 1, 'job.externalId': 1 },
  {
    unique: true,
    partialFilterExpression: {
      kind: 'tracked',
      'job.externalId': { $type: 'string' },
    },
  },
);

const Application =
  mongoose.models.Application ||
  mongoose.model('Application', applicationSchema);

export default Application;
