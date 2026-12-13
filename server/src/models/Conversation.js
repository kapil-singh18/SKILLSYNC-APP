import mongoose from 'mongoose';
import { CHAT_LAST_MESSAGE_PREVIEW_LENGTH } from '../config/chat.js';

const { Schema } = mongoose;

const readPointerSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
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
    lastEmailedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false },
);

const conversationSchema = new Schema(
  {
    participants: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: 'User',
          required: true,
        },
      ],
      required: true,
      validate: {
        validator(val) {
          if (!Array.isArray(val) || val.length !== 2) return false;
          return val[0].toString() !== val[1].toString();
        },
        message: 'Conversation must have exactly 2 distinct participants.',
      },
    },
    lastMessage: {
      text: {
        type: String,
        maxlength: CHAT_LAST_MESSAGE_PREVIEW_LENGTH,
        default: '',
      },
      sender: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        default: null,
      },
      createdAt: {
        type: Date,
        default: null,
      },
    },
    lastMessageAt: {
      type: Date,
      default: null,
    },
    reads: {
      type: [readPointerSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

conversationSchema.pre('validate', function sortParticipants() {
  if (Array.isArray(this.participants) && this.participants.length === 2) {
    this.participants = [...this.participants].sort((a, b) => {
      const sa = a.toString();
      const sb = b.toString();
      return sa < sb ? -1 : sa > sb ? 1 : 0;
    });
  }
});

conversationSchema.index(
  { 'participants.0': 1, 'participants.1': 1 },
  { unique: true },
);
conversationSchema.index({ participants: 1, lastMessageAt: -1 });

const Conversation =
  mongoose.models.Conversation ||
  mongoose.model('Conversation', conversationSchema);

export default Conversation;
