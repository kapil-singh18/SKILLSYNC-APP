import mongoose from 'mongoose';
import {
  PROJECT_DEFAULT_MAX_MEMBERS,
  PROJECT_DESCRIPTION_MAX,
  PROJECT_LOOKING_FOR_MAX_LEN,
  PROJECT_MAX_LOOKING_FOR,
  PROJECT_MAX_MEMBERS_CAP,
  PROJECT_MEMBER_ROLES,
  PROJECT_MIN_MEMBERS,
  PROJECT_STATUSES,
  PROJECT_TITLE_MAX,
  PROJECT_TITLE_MIN,
  PROJECT_VISIBILITIES,
} from '../config/projects.js';

const { Schema } = mongoose;

const projectMemberSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      enum: PROJECT_MEMBER_ROLES,
      default: 'member',
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false },
);

const projectSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: PROJECT_TITLE_MIN,
      maxlength: PROJECT_TITLE_MAX,
    },
    description: {
      type: String,
      trim: true,
      maxlength: PROJECT_DESCRIPTION_MAX,
      default: '',
    },
    status: {
      type: String,
      enum: PROJECT_STATUSES,
      default: 'active',
    },
    visibility: {
      type: String,
      enum: PROJECT_VISIBILITIES,
      default: 'private',
    },
    owner: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    members: {
      type: [projectMemberSchema],
      default: [],
    },
    lookingFor: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: PROJECT_LOOKING_FOR_MAX_LEN,
        },
      ],
      default: [],
      validate: {
        validator(val) {
          return Array.isArray(val) && val.length <= PROJECT_MAX_LOOKING_FOR;
        },
        message: `Maximum ${PROJECT_MAX_LOOKING_FOR} skills allowed in lookingFor.`,
      },
    },
    maxMembers: {
      type: Number,
      min: PROJECT_MIN_MEMBERS,
      max: PROJECT_MAX_MEMBERS_CAP,
      default: PROJECT_DEFAULT_MAX_MEMBERS,
    },
    chatRoom: {
      type: Schema.Types.ObjectId,
      ref: 'Room',
      default: null,
    },
    taskCounter: {
      type: Number,
      default: 0,
      min: 0,
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

projectSchema.index({ 'members.user': 1, status: 1 });
projectSchema.index({ visibility: 1, status: 1, updatedAt: -1 });
projectSchema.index({ lookingFor: 1 });
projectSchema.index({ owner: 1, status: 1 });
projectSchema.index({ title: 'text', description: 'text' });

const Project =
  mongoose.models.Project || mongoose.model('Project', projectSchema);

export default Project;
