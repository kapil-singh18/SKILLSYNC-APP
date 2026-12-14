import mongoose from 'mongoose';

const jobDailyQuotaSchema = new mongoose.Schema(
  {
    dateKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 16,
    },
    count: {
      type: Number,
      default: 0,
      min: 0,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

jobDailyQuotaSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const JobDailyQuota = mongoose.model('JobDailyQuota', jobDailyQuotaSchema);

export default JobDailyQuota;
