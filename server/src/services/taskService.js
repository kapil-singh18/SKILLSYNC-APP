import {
  MY_TASKS_MAX_LIMIT,
  PROJECT_MAX_TASKS,
  TASK_POSITION_EPSILON,
  TASK_POSITION_STEP,
} from '../config/projects.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import AppError from '../utils/AppError.js';
import { emitToProject } from './chat/realtime.js';
import { notify } from './notifications/notify.js';
import {
  assertProjectActive,
  assertProjectMember,
  formatTask,
  isProjectMember,
  normalizeTaskLabels,
  PROJECT_USER_PROJECTION,
  toIdString,
} from './projects/helpers.js';

async function loadPopulatedTask(taskId) {
  return Task.findById(taskId)
    .populate('assignee', PROJECT_USER_PROJECTION)
    .populate('createdBy', PROJECT_USER_PROJECTION)
    .lean();
}

function assertAssigneeIsMember(project, assigneeId) {
  if (!assigneeId) return;
  if (!isProjectMember(project, assigneeId)) {
    throw new AppError(
      'Assignee must be an active member of this project.',
      422,
      'INVALID_ASSIGNEE',
    );
  }
}

export async function createTask(
  user,
  projectId,
  {
    title,
    description = '',
    column = 'todo',
    priority = 'medium',
    assignee = null,
    labels = [],
    dueDate = null,
  },
) {
  const userIdStr = user._id.toString();
  const project = await Project.findById(projectId).lean();
  assertProjectMember(project, userIdStr);
  assertProjectActive(project);

  assertAssigneeIsMember(project, assignee);

  const existingCount = await Task.countDocuments({ project: project._id });
  if (existingCount >= PROJECT_MAX_TASKS) {
    throw new AppError(
      `A project can contain at most ${PROJECT_MAX_TASKS} tasks.`,
      429,
      'TASK_LIMIT_REACHED',
    );
  }

  const [updatedProject, lastTaskInColumn] = await Promise.all([
    Project.findOneAndUpdate(
      { _id: project._id, status: 'active' },
      { $inc: { taskCounter: 1 } },
      { returnDocument: 'after' },
    ).lean(),
    Task.findOne({ project: project._id, column })
      .sort({ position: -1, number: -1 })
      .select('position')
      .lean(),
  ]);

  if (!updatedProject) {
    throw new AppError(
      'Completed or archived projects are read-only.',
      409,
      'PROJECT_NOT_ACTIVE',
    );
  }

  const nextPosition =
    lastTaskInColumn && typeof lastTaskInColumn.position === 'number'
      ? lastTaskInColumn.position + TASK_POSITION_STEP
      : TASK_POSITION_STEP;

  const now = new Date();
  const created = await Task.create({
    project: project._id,
    number: updatedProject.taskCounter,
    title,
    description,
    column,
    position: nextPosition,
    priority,
    assignee: assignee || null,
    labels: normalizeTaskLabels(labels),
    dueDate: dueDate ? new Date(dueDate) : null,
    createdBy: user._id,
    completedAt: column === 'done' ? now : null,
    version: 1,
  });

  const populated = await loadPopulatedTask(created._id);
  const formatted = formatTask(populated);

  emitToProject(project._id, 'task:created', {
    projectId: project._id.toString(),
    task: formatted,
  });

  if (assignee && assignee.toString() !== userIdStr) {
    await notify({
      type: 'project_task_assigned',
      userId: assignee,
      actor: user._id,
      data: {
        projectId: project._id.toString(),
        projectTitle: project.title,
        taskNumber: formatted.number,
        taskTitle: formatted.title,
      },
    });
  }

  return { task: formatted };
}

export async function updateTask(user, projectId, taskId, updates) {
  const userIdStr = user._id.toString();
  const [project, task] = await Promise.all([
    Project.findById(projectId).lean(),
    Task.findOne({ _id: taskId, project: projectId }).lean(),
  ]);

  assertProjectMember(project, userIdStr);
  assertProjectActive(project);

  if (!task) {
    throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND');
  }

  if (task.version !== updates.version) {
    const latest = await loadPopulatedTask(task._id);
    throw new AppError(
      'This task was updated by someone else.',
      409,
      'VERSION_CONFLICT',
      { latest: formatTask(latest) },
    );
  }

  if (updates.assignee !== undefined && updates.assignee !== null) {
    assertAssigneeIsMember(project, updates.assignee);
  }

  const prevAssignee = task.assignee ? task.assignee.toString() : null;
  const set = {};
  if (updates.title !== undefined) set.title = updates.title;
  if (updates.description !== undefined) set.description = updates.description;
  if (updates.priority !== undefined) set.priority = updates.priority;
  if (updates.assignee !== undefined) set.assignee = updates.assignee || null;
  if (updates.labels !== undefined) set.labels = normalizeTaskLabels(updates.labels);
  if (updates.dueDate !== undefined) {
    set.dueDate = updates.dueDate ? new Date(updates.dueDate) : null;
  }

  if (updates.column !== undefined && updates.column !== task.column) {
    set.column = updates.column;
    set.completedAt = updates.column === 'done' ? new Date() : null;
    const lastTask = await Task.findOne({
      project: project._id,
      column: updates.column,
      _id: { $ne: task._id },
    })
      .sort({ position: -1, number: -1 })
      .select('position')
      .lean();
    set.position =
      lastTask && typeof lastTask.position === 'number'
        ? lastTask.position + TASK_POSITION_STEP
        : TASK_POSITION_STEP;
  }

  const updated = await Task.findOneAndUpdate(
    { _id: task._id, project: project._id, version: updates.version },
    { $set: set, $inc: { version: 1 } },
    { returnDocument: 'after' },
  )
    .populate('assignee', PROJECT_USER_PROJECTION)
    .populate('createdBy', PROJECT_USER_PROJECTION)
    .lean();

  if (!updated) {
    const latest = await loadPopulatedTask(task._id);
    throw new AppError(
      'This task was updated by someone else.',
      409,
      'VERSION_CONFLICT',
      { latest: formatTask(latest) },
    );
  }

  const formatted = formatTask(updated);

  emitToProject(project._id, 'task:updated', {
    projectId: project._id.toString(),
    task: formatted,
  });

  const nextAssignee = formatted.assigneeId;
  if (
    nextAssignee &&
    nextAssignee !== prevAssignee &&
    nextAssignee !== userIdStr
  ) {
    await notify({
      type: 'project_task_assigned',
      userId: nextAssignee,
      actor: user._id,
      data: {
        projectId: project._id.toString(),
        projectTitle: project.title,
        taskNumber: formatted.number,
        taskTitle: formatted.title,
      },
    });
  }

  return { task: formatted };
}

async function rebalanceColumnTasks(columnTasks) {
  if (!Array.isArray(columnTasks) || columnTasks.length === 0) return [];
  const ops = [];
  const rebalanced = [];
  for (let i = 0; i < columnTasks.length; i += 1) {
    const nextPos = (i + 1) * TASK_POSITION_STEP;
    const doc = columnTasks[i];
    ops.push({
      updateOne: {
        filter: { _id: doc._id },
        update: { $set: { position: nextPos } },
      },
    });
    rebalanced.push({ id: doc._id.toString(), position: nextPos });
  }
  await Task.bulkWrite(ops);
  return rebalanced;
}

export async function moveTask(
  user,
  projectId,
  taskId,
  { column, beforeTaskId = null, afterTaskId = null, version },
) {
  const userIdStr = user._id.toString();
  const [project, task] = await Promise.all([
    Project.findById(projectId).lean(),
    Task.findOne({ _id: taskId, project: projectId }).lean(),
  ]);

  assertProjectMember(project, userIdStr);
  assertProjectActive(project);

  if (!task) {
    throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND');
  }

  if (task.version !== version) {
    const latest = await loadPopulatedTask(task._id);
    throw new AppError(
      'This task was updated by someone else.',
      409,
      'VERSION_CONFLICT',
      { latest: formatTask(latest) },
    );
  }

  if (beforeTaskId && afterTaskId && beforeTaskId === afterTaskId) {
    throw new AppError(
      'beforeTaskId and afterTaskId cannot be the same task.',
      422,
      'INVALID_MOVE_TARGET',
    );
  }

  const columnTasks = await Task.find({
    project: project._id,
    column,
    _id: { $ne: task._id },
  })
    .sort({ position: 1, _id: 1 })
    .select('_id position')
    .lean();

  let beforeIdx = -1;
  let afterIdx = -1;

  if (beforeTaskId) {
    beforeIdx = columnTasks.findIndex((t) => t._id.toString() === beforeTaskId);
    if (beforeIdx === -1) {
      throw new AppError(
        'Reference beforeTaskId was not found in the target column.',
        422,
        'INVALID_MOVE_TARGET',
      );
    }
  }

  if (afterTaskId) {
    afterIdx = columnTasks.findIndex((t) => t._id.toString() === afterTaskId);
    if (afterIdx === -1) {
      throw new AppError(
        'Reference afterTaskId was not found in the target column.',
        422,
        'INVALID_MOVE_TARGET',
      );
    }
  }

  if (beforeIdx !== -1 && afterIdx !== -1 && beforeIdx >= afterIdx) {
    throw new AppError(
      'Invalid neighbor ordering in target column.',
      422,
      'INVALID_MOVE_TARGET',
    );
  }

  const computeBounds = (list) => {
    if (!beforeTaskId && !afterTaskId) {
      const tail = list.length > 0 ? list[list.length - 1].position : 0;
      return { low: tail, high: null };
    }
    if (beforeIdx !== -1 && afterIdx !== -1) {
      return { low: list[beforeIdx].position, high: list[afterIdx].position };
    }
    if (afterIdx !== -1) {
      return {
        low: afterIdx > 0 ? list[afterIdx - 1].position : 0,
        high: list[afterIdx].position,
      };
    }
    // Only beforeIdx provided -> immediately after beforeIdx
    return {
      low: list[beforeIdx].position,
      high:
        beforeIdx + 1 < list.length ? list[beforeIdx + 1].position : null,
    };
  };

  let rebalancedPositions = [];
  let workingList = columnTasks;
  let { low, high } = computeBounds(workingList);
  let nextPosition;

  if (high === null) {
    nextPosition = low + TASK_POSITION_STEP;
  } else {
    let gap = high - low;
    let mid = (low + high) / 2;
    if (gap <= TASK_POSITION_EPSILON || mid <= low || mid >= high) {
      rebalancedPositions = await rebalanceColumnTasks(workingList);
      workingList = workingList.map((doc, idx) => ({
        ...doc,
        position: (idx + 1) * TASK_POSITION_STEP,
      }));
      ({ low, high } = computeBounds(workingList));
      mid = high === null ? low + TASK_POSITION_STEP : (low + high) / 2;
    }
    nextPosition = mid;
  }

  const completedAt =
    column === 'done'
      ? task.column === 'done' && task.completedAt
        ? task.completedAt
        : new Date()
      : null;

  const updated = await Task.findOneAndUpdate(
    { _id: task._id, project: project._id, version },
    {
      $set: {
        column,
        position: nextPosition,
        completedAt,
      },
      $inc: { version: 1 },
    },
    { returnDocument: 'after' },
  )
    .populate('assignee', PROJECT_USER_PROJECTION)
    .populate('createdBy', PROJECT_USER_PROJECTION)
    .lean();

  if (!updated) {
    const latest = await loadPopulatedTask(task._id);
    throw new AppError(
      'This task was updated by someone else.',
      409,
      'VERSION_CONFLICT',
      { latest: formatTask(latest) },
    );
  }

  const formatted = formatTask(updated);

  emitToProject(project._id, 'task:moved', {
    projectId: project._id.toString(),
    task: formatted,
    ...(rebalancedPositions.length > 0 ? { rebalancedPositions } : {}),
  });

  return {
    task: formatted,
    ...(rebalancedPositions.length > 0 ? { rebalancedPositions } : {}),
  };
}

export async function deleteTask(user, projectId, taskId) {
  const userIdStr = user._id.toString();
  const [project, task] = await Promise.all([
    Project.findById(projectId).lean(),
    Task.findOne({ _id: taskId, project: projectId }).lean(),
  ]);

  assertProjectMember(project, userIdStr);
  assertProjectActive(project);

  if (!task) {
    throw new AppError('Task not found.', 404, 'TASK_NOT_FOUND');
  }

  await Task.deleteOne({ _id: task._id, project: project._id });

  emitToProject(project._id, 'task:deleted', {
    projectId: project._id.toString(),
    taskId: task._id.toString(),
  });

  return {
    deleted: true,
    taskId: task._id.toString(),
  };
}

export async function listMyAssignedTasks(user) {
  const activeProjects = await Project.find({
    'members.user': user._id,
    status: 'active',
  })
    .select('_id title')
    .lean();

  if (activeProjects.length === 0) {
    return { tasks: [] };
  }

  const projectMap = new Map(
    activeProjects.map((p) => [p._id.toString(), p.title]),
  );

  const tasks = await Task.find({
    project: { $in: activeProjects.map((p) => p._id) },
    assignee: user._id,
    column: { $ne: 'done' },
  })
    .populate('assignee', PROJECT_USER_PROJECTION)
    .populate('createdBy', PROJECT_USER_PROJECTION)
    .lean();

  const priorityRank = { high: 0, medium: 1, low: 2 };

  tasks.sort((a, b) => {
    const aDue = a.dueDate ? new Date(a.dueDate).getTime() : Number.POSITIVE_INFINITY;
    const bDue = b.dueDate ? new Date(b.dueDate).getTime() : Number.POSITIVE_INFINITY;
    if (aDue !== bDue) return aDue - bDue;

    const aPrio = priorityRank[a.priority] ?? 1;
    const bPrio = priorityRank[b.priority] ?? 1;
    if (aPrio !== bPrio) return aPrio - bPrio;

    return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
  });

  const limited = tasks.slice(0, MY_TASKS_MAX_LIMIT).map((t) => ({
    ...formatTask(t),
    projectTitle: projectMap.get(toIdString(t.project)) || 'Project',
  }));

  return { tasks: limited };
}
