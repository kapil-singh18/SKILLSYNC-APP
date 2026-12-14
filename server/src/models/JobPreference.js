import mongoose from 'mongoose';
import { JOB_DEFAULT_COUNTRY, SUPPORTED_COUNTRY_CODES } from '../config/jobs.js';

const jobPreferenceSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    country: {
      type: String,
      enum: SUPPORTED_COUNTRY_CODES,
      default: JOB_DEFAULT_COUNTRY,
      lowercase: true,
      trim: true,
    },
    location: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    roles: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 5,
        message: 'At most 5 preferred roles may be saved.',
      },
    },
  },
  {
    timestamps: true,
  },
);

jobPreferenceSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    country: this.country || JOB_DEFAULT_COUNTRY,
    location: this.location || '',
    roles: Array.isArray(this.roles) ? [...this.roles] : [],
    updatedAt: this.updatedAt,
  };
};

const JobPreference = mongoose.model('JobPreference', jobPreferenceSchema);

export default JobPreference;
