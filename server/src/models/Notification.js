import mongoose from 'mongoose';
import {
  NOTIFICATION_BODY_MAX,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_DATA_MAX_BYTES,
  NOTIFICATION_EMAIL_STATUSES,
  NOTIFICATION_LINK_MAX,
  NOTIFICATION_TITLE_MAX,
  NOTIFICATION_TTL_SECONDS,
} from '../config/notifications.js';

const { Schema } = mongoose;

export function isValidInternalNotificationLink(value) {
  if (typeof value !== 'string') return false;
  if (value.length < 1 || value.length > NOTIFICATION_LINK_MAX) return false;
  if (!value.startsWith('/') || value.startsWith('//')) return false;
  // Disallow backslashes, control chars, or protocol injection tricks
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001F\u007F\\]/.test(value)) return false;
  return true;
}

const notificationSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
    category: {
      type: String,
      enum: NOTIFICATION_CATEGORIES,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: NOTIFICATION_TITLE_MAX,
    },
    body: {
      type: String,
      required: true,
      trim: true,
      maxlength: NOTIFICATION_BODY_MAX,
    },
    link: {
      type: String,
      required: true,
      trim: true,
      maxlength: NOTIFICATION_LINK_MAX,
      validate: {
        validator: isValidInternalNotificationLink,
        message: 'Notification link must be an internal path starting with "/".',
      },
    },
    actor: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    data: {
      type: Schema.Types.Mixed,
      default: () => ({}),
      validate: {
        validator(val) {
          if (val === undefined || val === null) return true;
          if (typeof val !== 'object' || Array.isArray(val)) return false;
          try {
            return Buffer.byteLength(JSON.stringify(val), 'utf8') <= NOTIFICATION_DATA_MAX_BYTES;
          } catch {
            return false;
          }
        },
        message: 'Notification data must be an object within 1KB.',
      },
    },
    inApp: {
      type: Boolean,
      default: true,
    },
    collapseKey: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    count: {
      type: Number,
      default: 1,
      min: 1,
    },
    readAt: {
      type: Date,
      default: null,
    },
    emailStatus: {
      type: String,
      enum: NOTIFICATION_EMAIL_STATUSES,
      default: 'none',
    },
    emailAfter: {
      type: Date,
      default: null,
    },
    emailAttempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    emailSentAt: {
      type: Date,
      default: null,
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

notificationSchema.index({ user: 1, createdAt: -1, _id: -1 });
notificationSchema.index({ user: 1, readAt: 1, createdAt: -1, _id: -1 });
notificationSchema.index(
  { emailStatus: 1, emailAfter: 1 },
  { partialFilterExpression: { emailStatus: 'pending' } },
);
notificationSchema.index(
  { user: 1, collapseKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      collapseKey: { $type: 'string' },
      readAt: null,
    },
  },
);
notificationSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: NOTIFICATION_TTL_SECONDS },
);

const Notification =
  mongoose.models.Notification ||
  mongoose.model('Notification', notificationSchema);

export default Notification;
