import mongoose from 'mongoose';
import {
  RESUME_DOCX_MIME,
  RESUME_MAX_FILE_BYTES,
  RESUME_MAX_TEXT_CHARS,
  RESUME_MIN_TEXT_CHARS,
  RESUME_PDF_MIME,
  RESUME_STATUSES,
} from '../config/resumes.js';

const resumeFileSchema = new mongoose.Schema(
  {
    publicId: {
      type: String,
      required: true,
      trim: true,
    },
    url: {
      type: String,
      trim: true,
      default: '',
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    mimeType: {
      type: String,
      required: true,
      enum: [RESUME_PDF_MIME, RESUME_DOCX_MIME],
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
      max: RESUME_MAX_FILE_BYTES,
    },
    pageCount: {
      type: Number,
      default: null,
      min: 1,
    },
  },
  { _id: false },
);

const resumeSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
    },
    file: {
      type: resumeFileSchema,
      required: true,
    },
    textHash: {
      type: String,
      required: true,
      trim: true,
      minlength: 64,
      maxlength: 64,
    },
    textLength: {
      type: Number,
      required: true,
      min: RESUME_MIN_TEXT_CHARS,
      max: RESUME_MAX_TEXT_CHARS,
    },
    isPrimary: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: RESUME_STATUSES,
      default: 'uploaded',
    },
    failureCode: {
      type: String,
      default: null,
      trim: true,
      maxlength: 80,
    },
    analysisVersion: {
      type: Number,
      default: 0,
      min: 0,
    },
    reanalysisTimestamps: {
      type: [Date],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

resumeSchema.index({ user: 1, createdAt: -1 });
resumeSchema.index({ user: 1, textHash: 1 });
resumeSchema.index(
  { user: 1 },
  {
    unique: true,
    partialFilterExpression: { isPrimary: true },
  },
);

/**
 * Safe API representation.
 * Never exposes internal Cloudinary publicId, permanent URLs, or raw text/hashes unnecessarily.
 */
resumeSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    label: this.label,
    file: {
      originalName: this.file?.originalName || '',
      mimeType: this.file?.mimeType || RESUME_PDF_MIME,
      sizeBytes: this.file?.sizeBytes ?? 0,
      pageCount: this.file?.pageCount ?? null,
    },
    textLength: this.textLength,
    isPrimary: Boolean(this.isPrimary),
    status: this.status,
    failureCode: this.failureCode || null,
    analysisVersion: this.analysisVersion ?? 0,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const Resume = mongoose.model('Resume', resumeSchema);

export default Resume;
