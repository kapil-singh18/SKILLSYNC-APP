import mongoose from 'mongoose';
import {
  AVAILABILITY_MAX_MINUTE,
  AVAILABILITY_MAX_WEEKDAY,
  AVAILABILITY_MIN_WEEKDAY,
  AVAILABILITY_STEP_MINUTES,
} from '../config/sessions.js';

const { Schema } = mongoose;

const availabilityRuleSchema = new Schema(
  {
    mentor: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    weekday: {
      type: Number,
      required: true,
      min: AVAILABILITY_MIN_WEEKDAY,
      max: AVAILABILITY_MAX_WEEKDAY,
      validate: {
        validator: Number.isInteger,
        message: 'Weekday must be an integer between 0 and 6.',
      },
    },
    startMinute: {
      type: Number,
      required: true,
      min: 0,
      max: AVAILABILITY_MAX_MINUTE - AVAILABILITY_STEP_MINUTES,
      validate: {
        validator: (v) =>
          Number.isInteger(v) && v % AVAILABILITY_STEP_MINUTES === 0,
        message: 'Start minute must be a 15-minute multiple between 0 and 1425.',
      },
    },
    endMinute: {
      type: Number,
      required: true,
      min: AVAILABILITY_STEP_MINUTES,
      max: AVAILABILITY_MAX_MINUTE,
      validate: [
        {
          validator: (v) =>
            Number.isInteger(v) && v % AVAILABILITY_STEP_MINUTES === 0,
          message: 'End minute must be a 15-minute multiple between 15 and 1440.',
        },
        {
          validator: function validateEndAfterStart(v) {
            return typeof this.startMinute === 'number' && v > this.startMinute;
          },
          message: 'End time must be after start time.',
        },
      ],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  },
);

availabilityRuleSchema.index({ mentor: 1, weekday: 1, startMinute: 1 });

const AvailabilityRule =
  mongoose.models.AvailabilityRule ||
  mongoose.model('AvailabilityRule', availabilityRuleSchema);

export default AvailabilityRule;
