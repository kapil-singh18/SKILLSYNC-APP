import mongoose from 'mongoose';
import { SUPPORTED_COUNTRY_CODES } from '../config/jobs.js';

const jobSnapshotSchema = new mongoose.Schema(
  {
    source: {
      type: String,
      enum: ['adzuna'],
      default: 'adzuna',
      required: true,
    },
    country: {
      type: String,
      enum: SUPPORTED_COUNTRY_CODES,
      required: true,
      lowercase: true,
      trim: true,
    },
    externalId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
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
    snippet: {
      type: String,
      trim: true,
      maxlength: 1500,
      default: '',
    },
    category: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    contractType: {
      type: String,
      trim: true,
      maxlength: 40,
      default: '',
    },
    contractTime: {
      type: String,
      trim: true,
      maxlength: 40,
      default: '',
    },
    salaryMin: {
      type: Number,
      default: null,
      min: 0,
    },
    salaryMax: {
      type: Number,
      default: null,
      min: 0,
    },
    salaryIsPredicted: {
      type: Boolean,
      default: false,
    },
    currency: {
      type: String,
      trim: true,
      maxlength: 10,
      default: '',
    },
    redirectUrl: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2048,
    },
    postedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false },
);

const savedJobSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    job: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobListing',
      default: null,
    },
    source: {
      type: String,
      enum: ['adzuna'],
      default: 'adzuna',
      required: true,
    },
    country: {
      type: String,
      enum: SUPPORTED_COUNTRY_CODES,
      required: true,
      lowercase: true,
      trim: true,
    },
    externalId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    snapshot: {
      type: jobSnapshotSchema,
      required: true,
    },
    savedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
  },
);

savedJobSchema.index(
  { user: 1, source: 1, country: 1, externalId: 1 },
  { unique: true },
);
savedJobSchema.index({ user: 1, savedAt: -1 });

savedJobSchema.methods.toSafeJSON = function toSafeJSON() {
  const snap = this.snapshot || {};
  return {
    id: this._id.toString(),
    jobId: this.job ? this.job.toString() : null,
    source: this.source,
    country: this.country,
    externalId: this.externalId,
    savedAt: this.savedAt,
    snapshot: {
      source: snap.source || this.source,
      country: snap.country || this.country,
      externalId: snap.externalId || this.externalId,
      title: snap.title || '',
      company: snap.company || '',
      location: snap.location || '',
      snippet: snap.snippet || '',
      category: snap.category || '',
      contractType: snap.contractType || '',
      contractTime: snap.contractTime || '',
      salaryMin: typeof snap.salaryMin === 'number' ? snap.salaryMin : null,
      salaryMax: typeof snap.salaryMax === 'number' ? snap.salaryMax : null,
      salaryIsPredicted: Boolean(snap.salaryIsPredicted),
      currency: snap.currency || '',
      redirectUrl: snap.redirectUrl || '',
      postedAt: snap.postedAt || null,
    },
  };
};

const SavedJob = mongoose.model('SavedJob', savedJobSchema);

export default SavedJob;
