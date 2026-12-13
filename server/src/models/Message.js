import mongoose from 'mongoose';
import {
  CHAT_CLIENT_ID_MAX_LENGTH,
  CHAT_MESSAGE_MAX_LENGTH,
} from '../config/chat.js';

const { Schema } = mongoose;

const messageSchema = new Schema(
  {
    conversation: {
      type: Schema.Types.ObjectId,
      ref: 'Conversation',
    },
    room: {
      type: Schema.Types.ObjectId,
      ref: 'Room',
    },
    sender: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    text: {
      type: String,
      trim: true,
      maxlength: CHAT_MESSAGE_MAX_LENGTH,
      default: '',
    },
    clientId: {
      type: String,
      maxlength: CHAT_CLIENT_ID_MAX_LENGTH,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
  },
);

messageSchema.pre('validate', function checkMessageConstraints() {
  const hasConversation = Boolean(this.conversation);
  const hasRoom = Boolean(this.room);

  if (hasConversation === hasRoom) {
    this.invalidate(
      'conversation',
      'Message must belong to either a conversation or a room, not both or neither.',
    );
  }

  if (!this.deletedAt && (!this.text || this.text.trim().length < 1)) {
    this.invalidate('text', 'Message text cannot be empty.');
  }
});

messageSchema.index({ conversation: 1, createdAt: -1, _id: -1 });
messageSchema.index({ room: 1, createdAt: -1, _id: -1 });
messageSchema.index(
  { sender: 1, clientId: 1 },
  {
    unique: true,
    partialFilterExpression: { clientId: { $type: 'string' } },
  },
);

const Message =
  mongoose.models.Message || mongoose.model('Message', messageSchema);

export default Message;
