import { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowRight,
  Calendar,
  Filter,
  GripVertical,
  MoreHorizontal,
  Plus,
  X,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Dropdown,
  Input,
  Select,
} from '../ui';

const COLUMNS = [
  { id: 'todo', label: 'To Do' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'review', label: 'Review' },
  { id: 'done', label: 'Done' },
];

const PRIORITY_BADGE = {
  high: { label: 'High', variant: 'danger' },
  medium: { label: 'Medium', variant: 'warning' },
  low: { label: 'Low', variant: 'neutral' },
};

function formatDueDate(iso) {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
  } catch {
    return null;
  }
}

function isOverdue(iso, column) {
  if (!iso || column === 'done') return false;
  const due = new Date(iso);
  if (Number.isNaN(due.getTime())) return false;
  const todayUtcEnd = new Date();
  todayUtcEnd.setUTCHours(0, 0, 0, 0);
  return due.getTime() < todayUtcEnd.getTime();
}

function TaskCardContent({
  task,
  isActiveProject,
  onSelectTask,
  onQuickMove,
  dragHandleProps = null,
  isOverlay = false,
}) {
  const priorityMeta = PRIORITY_BADGE[task.priority] || PRIORITY_BADGE.medium;
  const dueLabel = formatDueDate(task.dueDate);
  const overdue = isOverdue(task.dueDate, task.column);
  const visibleLabels = Array.isArray(task.labels) ? task.labels.slice(0, 3) : [];
  const extraLabelCount =
    Array.isArray(task.labels) && task.labels.length > 3
      ? task.labels.length - 3
      : 0;

  const moveItems = COLUMNS.filter((c) => c.id !== task.column).map((col) => ({
    id: `move-${col.id}`,
    label: `Move to ${col.label}`,
    icon: <ArrowRight className="h-3.5 w-3.5" />,
    onClick: () => onQuickMove?.(task, col.id),
  }));

  return (
    <div
      className={`rounded-md border border-border bg-surface-raised p-3 flex flex-col gap-2.5 transition-colors ${
        isOverlay ? 'shadow-lg' : 'hover:border-muted/60'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {isActiveProject && (
            <button
              type="button"
              aria-label={`Drag task #${task.number}`}
              className="text-muted hover:text-foreground p-0.5 rounded-sm cursor-grab active:cursor-grabbing shrink-0 touch-none"
              {...(dragHandleProps || {})}
            >
              <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <span className="text-xs font-mono tabular-nums text-muted">
            #{task.number}
          </span>
          <Badge variant={priorityMeta.variant}>{priorityMeta.label}</Badge>
        </div>

        {isActiveProject && !isOverlay && (
          <div
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <Dropdown
              align="right"
              trigger={
                <button
                  type="button"
                  aria-label={`Move task #${task.number}`}
                  className="h-7 w-7 inline-flex items-center justify-center rounded-sm text-muted hover:text-foreground hover:bg-surface transition-colors cursor-pointer"
                >
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                </button>
              }
              items={moveItems}
            />
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => onSelectTask?.(task)}
        className="text-left text-sm font-medium text-foreground hover:text-accent-text leading-snug line-clamp-2 cursor-pointer focus:outline-none"
      >
        {task.title}
      </button>

      {(visibleLabels.length > 0 || dueLabel || task.assignee) && (
        <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            {visibleLabels.map((lbl) => (
              <span
                key={lbl}
                className="inline-flex items-center rounded-sm bg-surface border border-border-subtle px-1.5 py-0.5 text-xs text-muted truncate max-w-[110px]"
              >
                {lbl}
              </span>
            ))}
            {extraLabelCount > 0 && (
              <span className="text-xs font-mono tabular-nums text-muted">
                +{extraLabelCount}
              </span>
            )}
            {dueLabel && (
              <span
                className={`inline-flex items-center gap-1 text-xs font-mono tabular-nums ${
                  overdue ? 'text-danger-text font-semibold' : 'text-muted'
                }`}
              >
                <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{dueLabel}</span>
              </span>
            )}
          </div>

          {task.assignee && (
            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
              <Avatar
                src={task.assignee.avatar?.url || ''}
                name={task.assignee.name}
                size="xs"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SortableTaskCard({
  task,
  isActiveProject,
  onSelectTask,
  onQuickMove,
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    disabled: !isActiveProject,
    data: {
      type: 'task',
      task,
    },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <TaskCardContent
        task={task}
        isActiveProject={isActiveProject}
        onSelectTask={onSelectTask}
        onQuickMove={onQuickMove}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

function BoardColumn({
  column,
  tasks,
  isActiveProject,
  onCreateTask,
  onSelectTask,
  onQuickMove,
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    data: {
      type: 'column',
      column: column.id,
    },
  });

  const [adding, setAdding] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    const cleaned = draftTitle.replace(/\s+/g, ' ').trim();
    if (cleaned.length < 2) return;
    setSubmitting(true);
    try {
      await onCreateTask({
        title: cleaned,
        column: column.id,
      });
      setDraftTitle('');
      setAdding(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label={`${column.label} column`}
      className={`min-w-[290px] w-[85vw] sm:w-[320px] lg:min-w-0 lg:w-auto shrink-0 snap-center rounded-lg border flex flex-col bg-surface ${
        isOver ? 'border-accent' : 'border-border'
      }`}
    >
      <div className="px-3.5 py-3 border-b border-border-subtle flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="font-display text-sm font-semibold text-foreground truncate">
            {column.label}
          </h3>
          <span className="text-xs font-mono tabular-nums text-muted rounded-full bg-surface-raised border border-border-subtle px-2 py-0.5">
            {tasks.length}
          </span>
        </div>

        {isActiveProject && (
          <button
            type="button"
            aria-label={`Add task to ${column.label}`}
            onClick={() => setAdding((prev) => !prev)}
            className="h-7 w-7 inline-flex items-center justify-center rounded-sm text-muted hover:text-foreground hover:bg-surface-raised transition-colors cursor-pointer"
          >
            {adding ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {isActiveProject && adding && (
        <form
          onSubmit={handleQuickAdd}
          className="p-2.5 border-b border-border-subtle flex flex-col gap-2 bg-surface-raised"
        >
          <Input
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="Task title..."
            minLength={2}
            maxLength={120}
            autoFocus
            disabled={submitting}
          />
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={submitting}
              onClick={() => {
                setAdding(false);
                setDraftTitle('');
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={submitting}
              disabled={draftTitle.trim().length < 2}
            >
              Add
            </Button>
          </div>
        </form>
      )}

      <div
        ref={setNodeRef}
        className="flex-1 p-2.5 flex flex-col gap-2.5 min-h-[180px]"
      >
        <SortableContext
          items={tasks.map((t) => t.id)}
          strategy={verticalListSortingStrategy}
        >
          {tasks.length === 0 ? (
            <div className="flex-1 rounded-md border border-dashed border-border-subtle flex items-center justify-center p-4 text-center">
              <span className="text-xs text-muted">
                {isActiveProject ? 'No tasks here yet' : 'Empty column'}
              </span>
            </div>
          ) : (
            tasks.map((task) => (
              <SortableTaskCard
                key={task.id}
                task={task}
                isActiveProject={isActiveProject}
                onSelectTask={onSelectTask}
                onQuickMove={onQuickMove}
              />
            ))
          )}
        </SortableContext>
      </div>
    </section>
  );
}

export function KanbanBoard({
  project,
  tasks = [],
  currentUserId,
  onCreateTask,
  onMoveTask,
  onSelectTask,
}) {
  const isActiveProject = project?.status === 'active';

  const [onlyMine, setOnlyMine] = useState(false);
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [activeDragId, setActiveDragId] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const hasFilters =
    onlyMine || assigneeFilter !== 'all' || priorityFilter !== 'all';

  const fullByColumn = useMemo(() => {
    const grouped = { todo: [], in_progress: [], review: [], done: [] };
    for (const t of tasks) {
      if (grouped[t.column]) grouped[t.column].push(t);
    }
    for (const colId of Object.keys(grouped)) {
      grouped[colId].sort((a, b) => {
        if (a.position !== b.position) return a.position - b.position;
        return a.number - b.number;
      });
    }
    return grouped;
  }, [tasks]);

  const filteredByColumn = useMemo(() => {
    const grouped = { todo: [], in_progress: [], review: [], done: [] };
    for (const col of COLUMNS) {
      grouped[col.id] = fullByColumn[col.id].filter((t) => {
        if (onlyMine && t.assigneeId !== currentUserId) return false;
        if (assigneeFilter === 'unassigned' && t.assigneeId) return false;
        if (
          assigneeFilter !== 'all' &&
          assigneeFilter !== 'unassigned' &&
          t.assigneeId !== assigneeFilter
        ) {
          return false;
        }
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) {
          return false;
        }
        return true;
      });
    }
    return grouped;
  }, [fullByColumn, onlyMine, assigneeFilter, priorityFilter, currentUserId]);

  const activeDragTask = useMemo(
    () => tasks.find((t) => t.id === activeDragId) || null,
    [tasks, activeDragId],
  );

  const memberOptions = useMemo(() => {
    const opts = [
      { value: 'all', label: 'All assignees' },
      { value: 'unassigned', label: 'Unassigned' },
    ];
    for (const m of project?.members || []) {
      if (m.user?.id) {
        opts.push({ value: m.user.id, label: m.user.name });
      }
    }
    return opts;
  }, [project?.members]);

  const handleQuickMove = async (task, targetColumn) => {
    const targetList = fullByColumn[targetColumn] || [];
    const last = targetList[targetList.length - 1] || null;
    const optimisticPosition = last ? last.position + 1024 : 1024;
    await onMoveTask(task.id, {
      column: targetColumn,
      beforeTaskId: last?.id || null,
      afterTaskId: null,
      optimisticPosition,
      version: task.version,
    });
  };

  const handleDragEnd = async ({ active, over }) => {
    setActiveDragId(null);
    if (!over || !isActiveProject) return;

    const dragged = tasks.find((t) => t.id === active.id);
    if (!dragged) return;

    const overType = over.data?.current?.type;
    let targetColumn = dragged.column;

    if (overType === 'column') {
      targetColumn = over.id;
    } else {
      const overTask = tasks.find((t) => t.id === over.id);
      if (!overTask) return;
      targetColumn = overTask.column;
    }

    const fullTargetList = (fullByColumn[targetColumn] || []).filter(
      (t) => t.id !== dragged.id,
    );

    if (overType === 'column' || hasFilters) {
      const last = fullTargetList[fullTargetList.length - 1] || null;
      if (dragged.column === targetColumn && !hasFilters) {
        // Dropped onto same column container below cards -> move to end only if not already last
        const origList = fullByColumn[targetColumn] || [];
        if (origList[origList.length - 1]?.id === dragged.id) return;
      }
      await onMoveTask(dragged.id, {
        column: targetColumn,
        beforeTaskId: last?.id || null,
        afterTaskId: null,
        optimisticPosition: last ? last.position + 1024 : 1024,
        version: dragged.version,
      });
      return;
    }

    const overId = over.id;
    if (overId === dragged.id) return;

    const overIdx = fullTargetList.findIndex((t) => t.id === overId);
    if (overIdx === -1) return;

    let beforeTask = null;
    let afterTask = null;

    if (dragged.column === targetColumn) {
      const origCol = fullByColumn[targetColumn] || [];
      const activeOrigIdx = origCol.findIndex((t) => t.id === dragged.id);
      const overOrigIdx = origCol.findIndex((t) => t.id === overId);

      if (activeOrigIdx < overOrigIdx) {
        // Moved downwards: place immediately AFTER overTask
        beforeTask = fullTargetList[overIdx];
        afterTask = fullTargetList[overIdx + 1] || null;
      } else {
        // Moved upwards: place immediately BEFORE overTask
        beforeTask = overIdx > 0 ? fullTargetList[overIdx - 1] : null;
        afterTask = fullTargetList[overIdx];
      }
    } else {
      // Cross-column drop onto overTask: place immediately BEFORE overTask
      beforeTask = overIdx > 0 ? fullTargetList[overIdx - 1] : null;
      afterTask = fullTargetList[overIdx];
    }

    const low = beforeTask ? beforeTask.position : 0;
    const high = afterTask ? afterTask.position : null;
    const optimisticPosition =
      high === null ? low + 1024 : (low + high) / 2;

    await onMoveTask(dragged.id, {
      column: targetColumn,
      beforeTaskId: beforeTask?.id || null,
      afterTaskId: afterTask?.id || null,
      optimisticPosition,
      version: dragged.version,
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Filter toolbar */}
      <div className="rounded-lg border border-border bg-surface p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-muted pr-1">
            <Filter className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Filter</span>
          </div>

          <Button
            type="button"
            variant={onlyMine ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setOnlyMine((prev) => !prev)}
          >
            My tasks
          </Button>

          <div className="w-40">
            <Select
              aria-label="Filter by assignee"
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              options={memberOptions}
            />
          </div>

          <div className="w-36">
            <Select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All priorities' },
                { value: 'high', label: 'High priority' },
                { value: 'medium', label: 'Medium priority' },
                { value: 'low', label: 'Low priority' },
              ]}
            />
          </div>

          {hasFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setOnlyMine(false);
                setAssigneeFilter('all');
                setPriorityFilter('all');
              }}
            >
              Clear
            </Button>
          )}
        </div>

        <div className="text-xs font-mono tabular-nums text-muted">
          {tasks.length} / 200 tasks
        </div>
      </div>

      {/* Responsive 4-column board (horizontal snap on mobile, 4-col grid on lg+) */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={({ active }) => setActiveDragId(active.id)}
        onDragCancel={() => setActiveDragId(null)}
        onDragEnd={handleDragEnd}
      >
        <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-2 lg:grid lg:grid-cols-4 lg:overflow-visible">
          {COLUMNS.map((col) => (
            <BoardColumn
              key={col.id}
              column={col}
              tasks={filteredByColumn[col.id] || []}
              isActiveProject={isActiveProject}
              onCreateTask={onCreateTask}
              onSelectTask={onSelectTask}
              onQuickMove={handleQuickMove}
            />
          ))}
        </div>

        <DragOverlay>
          {activeDragTask ? (
            <TaskCardContent
              task={activeDragTask}
              isActiveProject={false}
              isOverlay
            />
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
