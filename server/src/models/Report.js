import mongoose from 'mongoose';
import {
  OPPORTUNITY_REPORT_REASONS,
  OPPORTUNITY_REPORT_STATUSES,
} from '../config/opportunities.js';

const { Schema } = mongoose;

const reportSchema = new Schema(
  {
    reporter: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    targetType: {
      type: String,
      enum: ['opportunity'],
      default: 'opportunity',
      required: true,
    },
    targetId: {
      type: Schema.Types.ObjectId,
      ref: 'Opportunity',
      required: true,
    },
    reason: {
      type: String,
      enum: OPPORTUNITY_REPORT_REASONS,
      required: true,
    },
    details: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    status: {
      type: String,
      enum: OPPORTUNITY_REPORT_STATUSES,
      default: 'open',
    },
  },
  {
    timestamps: true,
  },
);

reportSchema.index({ reporter: 1, targetId: 1 }, { unique: true });
reportSchema.index({ reporter: 1, createdAt: -1 });
reportSchema.index({ status: 1, createdAt: -1 });
reportSchema.index({ targetId: 1, status: 1 });

const Report =
  mongoose.models.Report || mongoose.model('Report', reportSchema);

export default Report;
