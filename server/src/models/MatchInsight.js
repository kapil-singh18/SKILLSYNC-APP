import mongoose from 'mongoose';
import { INSIGHT_MAX_CHARS } from '../config/matching.js';

const matchInsightSchema = new mongoose.Schema({
  pairKey: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120,
  },
  type: {
    type: String,
    enum: ['peer', 'mentor'],
    required: true,
  },
  direction: {
    type: String,
    required: true,
    trim: true,
    maxlength: 64,
  },
  text: {
    type: String,
    required: true,
    trim: true,
    maxlength: INSIGHT_MAX_CHARS,
  },
  inputHash: {
    type: String,
    required: true,
    trim: true,
    maxlength: 128,
  },
  model: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
});

matchInsightSchema.index({ pairKey: 1, type: 1, direction: 1 }, { unique: true });
matchInsightSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const MatchInsight = mongoose.model('MatchInsight', matchInsightSchema);

export default MatchInsight;
