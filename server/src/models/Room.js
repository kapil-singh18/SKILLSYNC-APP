import mongoose from 'mongoose';
import {
  ROOM_DEFAULT_MAX_MEMBERS,
  ROOM_INVITE_CODE_LENGTH,
  ROOM_MAX_MEMBERS_CAP,
  ROOM_MAX_TAGS,
  ROOM_MIN_MEMBERS,
  ROOM_NAME_MAX,
  ROOM_NAME_MIN,
  ROOM_ROLES,
  ROOM_STATUSES,
  ROOM_TAG_MAX,
  ROOM_TOPIC_MAX,
  ROOM_VISIBILITIES,
} from '../config/chat.js';

const { Schema } = mongoose;

const roomMemberSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      enum: ROOM_ROLES,
      default: 'member',
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    lastReadAt: {
      type: Date,
      default: Date.now,
    },
    lastReadMessageId: {
      type: Schema.Types.ObjectId,
      ref: 'Message',
      default: null,
    },
  },
  { _id: false },
);

const roomSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: ROOM_NAME_MIN,
      maxlength: ROOM_NAME_MAX,
    },
    topic: {
      type: String,
      trim: true,
      maxlength: ROOM_TOPIC_MAX,
      default: '',
    },
    tags: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: ROOM_TAG_MAX,
        },
      ],
      default: [],
      validate: {
        validator(val) {
          return Array.isArray(val) && val.length <= ROOM_MAX_TAGS;
        },
        message: `Maximum ${ROOM_MAX_TAGS} tags allowed per room.`,
      },
    },
    visibility: {
      type: String,
      enum: ROOM_VISIBILITIES,
      default: 'public',
    },
    owner: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    members: {
      type: [roomMemberSchema],
      default: [],
    },
    maxMembers: {
      type: Number,
      min: ROOM_MIN_MEMBERS,
      max: ROOM_MAX_MEMBERS_CAP,
      default: ROOM_DEFAULT_MAX_MEMBERS,
    },
    inviteCode: {
      type: String,
      minlength: ROOM_INVITE_CODE_LENGTH,
      maxlength: ROOM_INVITE_CODE_LENGTH,
      unique: true,
      sparse: true,
    },
    status: {
      type: String,
      enum: ROOM_STATUSES,
      default: 'active',
    },
    lastMessageAt: {
      type: Date,
      default: null,
    },
    linkedProject: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

roomSchema.index({ 'members.user': 1, status: 1 });
roomSchema.index({ visibility: 1, status: 1, lastMessageAt: -1 });
roomSchema.index({ owner: 1, status: 1 });
roomSchema.index({ linkedProject: 1 }, { sparse: true });
roomSchema.index({ name: 'text', tags: 'text' });

const Room = mongoose.models.Room || mongoose.model('Room', roomSchema);

export default Room;
