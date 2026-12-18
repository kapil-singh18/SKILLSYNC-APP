import mongoose from 'mongoose';
import {
  BUFFER_MINUTES_OPTIONS,
  DEFAULT_BUFFER_MINUTES,
  DEFAULT_MAX_DAYS_AHEAD,
  DEFAULT_MAX_SESSIONS_PER_DAY,
  DEFAULT_MIN_NOTICE_HOURS,
  DEFAULT_SESSION_MINUTES,
  MAX_DAYS_AHEAD_OPTIONS,
  MAX_SESSIONS_PER_DAY_MAX,
  MAX_SESSIONS_PER_DAY_MIN,
  MEETING_INSTRUCTIONS_MAX,
  MEETING_LINK_MAX,
  MIN_NOTICE_HOURS_OPTIONS,
  SESSION_MINUTES_OPTIONS,
} from '../config/sessions.js';
import { parseHttpsUrl } from '../utils/sanitize.js';

const { Schema } = mongoose;

const mentorSettingsSchema = new Schema(
  {
    mentor: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    sessionMinutes: {
      type: Number,
      enum: SESSION_MINUTES_OPTIONS,
      default: DEFAULT_SESSION_MINUTES,
    },
    bufferMinutes: {
      type: Number,
      enum: BUFFER_MINUTES_OPTIONS,
      default: DEFAULT_BUFFER_MINUTES,
    },
    minNoticeHours: {
      type: Number,
      enum: MIN_NOTICE_HOURS_OPTIONS,
      default: DEFAULT_MIN_NOTICE_HOURS,
    },
    maxDaysAhead: {
      type: Number,
      enum: MAX_DAYS_AHEAD_OPTIONS,
      default: DEFAULT_MAX_DAYS_AHEAD,
    },
    maxSessionsPerDay: {
      type: Number,
      min: MAX_SESSIONS_PER_DAY_MIN,
      max: MAX_SESSIONS_PER_DAY_MAX,
      default: DEFAULT_MAX_SESSIONS_PER_DAY,
      validate: {
        validator: Number.isInteger,
        message: 'Max sessions per day must be an integer.',
      },
    },
    meetingLink: {
      type: String,
      trim: true,
      maxlength: MEETING_LINK_MAX,
      default: '',
      validate: {
        validator: (v) => v === '' || parseHttpsUrl(v) !== null,
        message: 'Meeting link must be a valid https:// URL.',
      },
    },
    meetingInstructions: {
      type: String,
      trim: true,
      maxlength: MEETING_INSTRUCTIONS_MAX,
      default: '',
    },
    acceptingBookings: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  },
);

const MentorSettings =
  mongoose.models.MentorSettings ||
  mongoose.model('MentorSettings', mentorSettingsSchema);

export default MentorSettings;
