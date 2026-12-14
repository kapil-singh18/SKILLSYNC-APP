import mongoose from 'mongoose';
import {
  JOB_SEARCH_CACHE_TTL_SECONDS,
  SUPPORTED_COUNTRY_CODES,
} from '../config/jobs.js';

const jobSearchCacheSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 64,
      maxlength: 64,
    },
    country: {
      type: String,
      enum: SUPPORTED_COUNTRY_CODES,
      required: true,
      lowercase: true,
      trim: true,
    },
    jobIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'JobListing',
      },
    ],
    total: {
      type: Number,
      default: 0,
      min: 0,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      expires: JOB_SEARCH_CACHE_TTL_SECONDS,
    },
  },
  {
    timestamps: false,
  },
);

const JobSearchCache = mongoose.model('JobSearchCache', jobSearchCacheSchema);

export default JobSearchCache;
