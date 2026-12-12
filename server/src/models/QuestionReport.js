import mongoose from 'mongoose';

const questionReportSchema = new mongoose.Schema(
  {
    question: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AssessmentQuestion',
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

questionReportSchema.index({ question: 1, user: 1 }, { unique: true });

const QuestionReport = mongoose.model('QuestionReport', questionReportSchema);

export default QuestionReport;
