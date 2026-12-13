import mongoose from 'mongoose';
import {
  TASK_COLUMNS,
  TASK_DESCRIPTION_MAX,
  TASK_LABEL_MAX_LEN,
  TASK_MAX_LABELS,
  TASK_PRIORITIES,
  TASK_TITLE_MAX,
  TASK_TITLE_MIN,
} from '../config/projects.js';

const { Schema } = mongoose;

const taskSchema = new Schema(
  {
    project: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    number: {
      type: Number,
      required: true,
      min: 1,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: TASK_TITLE_MIN,
      maxlength: TASK_TITLE_MAX,
    },
    description: {
      type: String,
      trim: true,
      maxlength: TASK_DESCRIPTION_MAX,
      default: '',
    },
    column: {
      type: String,
      enum: TASK_COLUMNS,
      default: 'todo',
    },
    position: {
      type: Number,
      required: true,
    },
    priority: {
      type: String,
      enum: TASK_PRIORITIES,
      default: 'medium',
    },
    assignee: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    labels: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: TASK_LABEL_MAX_LEN,
        },
      ],
      default: [],
      validate: {
        validator(val) {
          return Array.isArray(val) && val.length <= TASK_MAX_LABELS;
        },
        message: `Maximum ${TASK_MAX_LABELS} labels allowed per task.`,
      },
    },
    dueDate: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
  },
  { timestamps: true },
);

taskSchema.index({ project: 1, column: 1, position: 1 });
taskSchema.index({ assignee: 1, column: 1, dueDate: 1 });
taskSchema.index({ project: 1, number: 1 }, { unique: true });

const Task = mongoose.models.Task || mongoose.model('Task', taskSchema);

export default Task;
