import mongoose from 'mongoose';
import { SUPPORTED_COUNTRY_CODES } from '../config/jobs.js';

export function buildJobSnapshot(doc) {
  return {
    source: doc.source || 'adzuna',
    country: doc.country,
    externalId: doc.externalId,
    title: doc.title,
    company: doc.company || '',
    location: doc.location || '',
    snippet: doc.snippet || '',
    category: doc.category || '',
    contractType: doc.contractType || '',
    contractTime: doc.contractTime || '',
    salaryMin: typeof doc.salaryMin === 'number' ? doc.salaryMin : null,
    salaryMax: typeof doc.salaryMax === 'number' ? doc.salaryMax : null,
    salaryIsPredicted: Boolean(doc.salaryIsPredicted),
    currency: doc.currency || '',
    redirectUrl: doc.redirectUrl,
    postedAt: doc.postedAt || null,
  };
}

const jobListingSchema = new mongoose.Schema(
  {
    source: {
      type: String,
      enum: ['adzuna'],
      default: 'adzuna',
      required: true,
    },
    externalId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    country: {
      type: String,
      enum: SUPPORTED_COUNTRY_CODES,
      required: true,
      lowercase: true,
      trim: true,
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
    fetchedAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: false,
  },
);

jobListingSchema.index(
  { source: 1, country: 1, externalId: 1 },
  { unique: true },
);
jobListingSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
jobListingSchema.index({ country: 1, postedAt: -1 });

jobListingSchema.methods.toSnapshot = function toSnapshot() {
  return buildJobSnapshot(this);
};

jobListingSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    ...buildJobSnapshot(this),
    fetchedAt: this.fetchedAt,
    expiresAt: this.expiresAt,
  };
};

const JobListing = mongoose.model('JobListing', jobListingSchema);

export default JobListing;
