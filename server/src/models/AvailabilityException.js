import mongoose from 'mongoose';
import { EXCEPTION_NOTE_MAX } from '../config/sessions.js';

const { Schema } = mongoose;

const availabilityExceptionSchema = new Schema(
  {
    mentor: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    date: {
      type: String,
      required: true,
      trim: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format.'],
    },
    type: {
      type: String,
      enum: ['blocked'],
      default: 'blocked',
      required: true,
    },
    note: {
      type: String,
      trim: true,
      maxlength: EXCEPTION_NOTE_MAX,
      default: '',
    },
  },
  {
    timestamps: true,
  },
);

availabilityExceptionSchema.index({ mentor: 1, date: 1 }, { unique: true });

const AvailabilityException =
  mongoose.models.AvailabilityException ||
  mongoose.model('AvailabilityException', availabilityExceptionSchema);

export default AvailabilityException;
