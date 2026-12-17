import mongoose from 'mongoose';

const { Schema } = mongoose;

const resumeAccessLogSchema = new Schema(
  {
    application: {
      type: Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
    },
    opportunity: {
      type: Schema.Types.ObjectId,
      ref: 'Opportunity',
      required: true,
    },
    resume: {
      type: Schema.Types.ObjectId,
      ref: 'Resume',
      required: true,
    },
    accessedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    accessedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  {
    timestamps: false,
  },
);

resumeAccessLogSchema.index({ application: 1, accessedAt: -1 });
resumeAccessLogSchema.index({ accessedBy: 1, accessedAt: -1 });

const ResumeAccessLog =
  mongoose.models.ResumeAccessLog ||
  mongoose.model('ResumeAccessLog', resumeAccessLogSchema);

export default ResumeAccessLog;
