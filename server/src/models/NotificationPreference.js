import mongoose from 'mongoose';

const { Schema } = mongoose;

const notificationPreferenceSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    emailEnabled: {
      type: Boolean,
      default: true,
    },
    categories: {
      connections: {
        inApp: { type: Boolean, default: true },
        email: { type: Boolean, default: true },
      },
      learning: {
        inApp: { type: Boolean, default: true },
        email: { type: Boolean, default: false },
      },
      applications: {
        inApp: { type: Boolean, default: true },
        email: { type: Boolean, default: true },
      },
      sessions: {
        inApp: { type: Boolean, default: true },
        email: { type: Boolean, default: true },
      },
      messages: {
        email: { type: Boolean, default: true },
      },
      system: {
        inApp: { type: Boolean, default: true },
        email: { type: Boolean, default: false },
      },
    },
  },
  {
    timestamps: true,
  },
);

const NotificationPreference =
  mongoose.models.NotificationPreference ||
  mongoose.model('NotificationPreference', notificationPreferenceSchema);

export default NotificationPreference;
