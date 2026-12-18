import mongoose from 'mongoose';
import {
  MEETING_LINK_MAX,
  SESSION_ACTIVE_STATUSES,
  SESSION_AGENDA_MAX,
  SESSION_CANCEL_REASON_MAX,
  SESSION_MENTOR_NOTE_MAX,
  SESSION_STATUSES,
  SESSION_TOPIC_MAX,
  SESSION_TOPIC_MIN,
} from '../config/sessions.js';

const { Schema } = mongoose;

const statusHistoryEntrySchema = new Schema(
  {
    status: {
      type: String,
      enum: SESSION_STATUSES,
      required: true,
    },
    at: {
      type: Date,
      required: true,
    },
    by: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 200,
      default: '',
    },
    lateCancellation: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false },
);

const sessionSchema = new Schema(
  {
    mentor: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    learner: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    connection: {
      type: Schema.Types.ObjectId,
      ref: 'Connection',
      required: true,
    },
    startsAt: {
      type: Date,
      required: true,
    },
    endsAt: {
      type: Date,
      required: true,
    },
    mentorTimezone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    learnerTimezone: {
      type: String,
      trim: true,
      maxlength: 80,
      default: 'UTC',
    },
    topic: {
      type: String,
      required: true,
      trim: true,
      minlength: SESSION_TOPIC_MIN,
      maxlength: SESSION_TOPIC_MAX,
    },
    agenda: {
      type: String,
      trim: true,
      maxlength: SESSION_AGENDA_MAX,
      default: '',
    },
    status: {
      type: String,
      enum: SESSION_STATUSES,
      default: 'requested',
      required: true,
    },
    meetingLink: {
      type: String,
      trim: true,
      maxlength: MEETING_LINK_MAX,
      default: '',
    },
    cancelReason: {
      type: String,
      trim: true,
      maxlength: SESSION_CANCEL_REASON_MAX,
      default: '',
    },
    cancelledBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    mentorNote: {
      type: String,
      trim: true,
      maxlength: SESSION_MENTOR_NOTE_MAX,
      default: '',
    },
    reminders: {
      r24hSentAt: { type: Date, default: null },
      r1hSentAt: { type: Date, default: null },
    },
    statusHistory: {
      type: [statusHistoryEntrySchema],
      default: [],
    },
    confirmedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
  },
  {
    timestamps: true,
  },
);

sessionSchema.index({ mentor: 1, startsAt: 1 });
sessionSchema.index({ learner: 1, startsAt: 1 });
sessionSchema.index({ status: 1, startsAt: 1 });
sessionSchema.index(
  { mentor: 1, startsAt: 1 },
  {
    name: 'uniq_active_mentor_slot',
    unique: true,
    partialFilterExpression: { status: { $in: SESSION_ACTIVE_STATUSES } },
  },
);

const Session =
  mongoose.models.Session || mongoose.model('Session', sessionSchema);

export default Session;
