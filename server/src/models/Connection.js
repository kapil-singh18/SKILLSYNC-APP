import mongoose from 'mongoose';
import { CONNECTION_STATUSES, CONNECTION_TYPES } from '../config/matching.js';

const connectionSchema = new mongoose.Schema(
  {
    requester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: CONNECTION_TYPES,
      required: true,
    },
    status: {
      type: String,
      enum: CONNECTION_STATUSES,
      default: 'pending',
    },
    message: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    respondedAt: {
      type: Date,
      default: null,
    },
    declinedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

connectionSchema.index(
  { requester: 1, recipient: 1, type: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['pending', 'accepted'] },
    },
  },
);

connectionSchema.index({ recipient: 1, status: 1, createdAt: -1 });
connectionSchema.index({ requester: 1, status: 1, createdAt: -1 });

const Connection = mongoose.model('Connection', connectionSchema);

export default Connection;
