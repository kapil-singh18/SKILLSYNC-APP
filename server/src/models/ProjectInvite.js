import mongoose from 'mongoose';
import {
  PROJECT_INVITE_KINDS,
  PROJECT_INVITE_MESSAGE_MAX,
  PROJECT_INVITE_STATUSES,
} from '../config/projects.js';

const { Schema } = mongoose;

const projectInviteSchema = new Schema(
  {
    project: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    kind: {
      type: String,
      enum: PROJECT_INVITE_KINDS,
      required: true,
    },
    invitedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    message: {
      type: String,
      trim: true,
      maxlength: PROJECT_INVITE_MESSAGE_MAX,
      default: '',
    },
    status: {
      type: String,
      enum: PROJECT_INVITE_STATUSES,
      default: 'pending',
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

projectInviteSchema.index(
  { project: 1, user: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'pending' },
  },
);
projectInviteSchema.index({ user: 1, status: 1 });
projectInviteSchema.index({ project: 1, status: 1, kind: 1, createdAt: -1 });

const ProjectInvite =
  mongoose.models.ProjectInvite ||
  mongoose.model('ProjectInvite', projectInviteSchema);

export default ProjectInvite;
