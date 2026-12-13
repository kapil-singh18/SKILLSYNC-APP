import mongoose from 'mongoose';

const dismissalSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  dismissedUser: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

dismissalSchema.index({ user: 1, dismissedUser: 1 }, { unique: true });

const Dismissal = mongoose.model('Dismissal', dismissalSchema);

export default Dismissal;
