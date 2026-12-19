import mongoose from 'mongoose';
import {
  ADMIN_REASON_MAX,
  AUDIT_ACTIONS,
  AUDIT_RETENTION_SECONDS,
  AUDIT_SUMMARY_MAX,
  AUDIT_TARGET_TYPES,
} from '../config/admin.js';

const { Schema } = mongoose;

const auditLogSchema = new Schema(
  {
    actor: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    action: {
      type: String,
      enum: AUDIT_ACTIONS,
      required: true,
    },
    targetType: {
      type: String,
      enum: AUDIT_TARGET_TYPES,
      required: true,
    },
    targetId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: AUDIT_SUMMARY_MAX,
    },
    reasonText: {
      type: String,
      trim: true,
      maxlength: ADMIN_REASON_MAX,
      default: '',
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    versionKey: false,
  },
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: AUDIT_RETENTION_SECONDS },
);
auditLogSchema.index({ targetId: 1, createdAt: -1 });
auditLogSchema.index({ actor: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });

const AuditLog =
  mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);

export default AuditLog;
