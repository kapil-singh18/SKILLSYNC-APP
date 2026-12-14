import mongoose from 'mongoose';

const explanationSchema = new mongoose.Schema(
  {
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    whyItFits: {
      type: [String],
      default: [],
    },
    gapAdvice: {
      type: [String],
      default: [],
    },
    suggestedGoal: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
  },
  { _id: false },
);

const jobFitInsightSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    jobKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    inputHash: {
      type: String,
      required: true,
      trim: true,
      minlength: 64,
      maxlength: 64,
    },
    explanation: {
      type: explanationSchema,
      required: true,
    },
    model: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
  },
);

jobFitInsightSchema.index({ user: 1, jobKey: 1 }, { unique: true });
jobFitInsightSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
jobFitInsightSchema.index({ user: 1, createdAt: -1 });

jobFitInsightSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    summary: this.explanation?.summary || '',
    whyItFits: Array.isArray(this.explanation?.whyItFits)
      ? [...this.explanation.whyItFits]
      : [],
    gapAdvice: Array.isArray(this.explanation?.gapAdvice)
      ? [...this.explanation.gapAdvice]
      : [],
    suggestedGoal: this.explanation?.suggestedGoal || '',
  };
};

const JobFitInsight = mongoose.model('JobFitInsight', jobFitInsightSchema);

export default JobFitInsight;
