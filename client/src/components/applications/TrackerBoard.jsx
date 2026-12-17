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
  ChevronDown,
  ChevronUp,
  ExternalLink,
  GripVertical,
  MoreHorizontal,
} from 'lucide-react';
import { TRACKER_COLUMNS, TRACKER_STATUS_META } from '../../api/applications';
import { Badge, Button, Dropdown } from '../ui';

const ALL_MOVE_STATUSES = [
  ...TRACKER_COLUMNS,
  { id: 'withdrawn', label: 'Withdrawn' },
];

function isValidHttpsUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    return new URL(url.trim()).protocol === 'https:';
  } catch {
    return false;
  }
}

function formatShortDate(iso) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(dt);
}

function TrackerCardContent({
  item,
  onSelect,
  onMoveStatus,
  dragHandleProps = null,
  isOverlay = false,
}) {
  const job = item.job || {};
  const validUrl = isValidHttpsUrl(job.redirectUrl);
  const nextActionLabel = formatShortDate(item.nextActionAt);

  const moveItems = ALL_MOVE_STATUSES.filter((s) => s.id !== item.status).map(
    (col) => ({
      id: `move-${col.id}`,
      label: `Move to ${col.label}`,
      icon: <ArrowRight className="h-3.5 w-3.5" />,
      onClick: () => onMoveStatus?.(item.id, col.id),
    }),
  );

  return (
    <div
      className={`rounded-md border border-border bg-surface-raised p-3 flex flex-col gap-2 transition-colors ${
        isOverlay ? 'shadow-lg' : 'hover:border-muted/60'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            aria-label={`Drag ${job.title || 'application'}`}
            className="text-muted hover:text-foreground p-0.5 rounded-sm cursor-grab active:cursor-grabbing shrink-0 touch-none"
            {...(dragHandleProps || {})}
          >
            <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span className="text-xs font-medium text-muted truncate">
            {job.company || (job.source === 'adzuna' ? 'Adzuna role' : 'Manual')}
          </span>
        </div>

        {!isOverlay && (
          <div
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <Dropdown
              align="right"
              trigger={
                <button
                  type="button"
                  aria-label={`Move ${job.title || 'application'}`}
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
        onClick={() => onSelect?.(item)}
        className="text-left text-sm font-semibold text-foreground hover:text-accent-text leading-snug line-clamp-2 cursor-pointer focus:outline-none"
      >
        {job.title}
      </button>

      {(job.location || nextActionLabel || validUrl) && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs text-muted">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {job.location && (
              <span className="truncate max-w-[140px]">{job.location}</span>
            )}
            {nextActionLabel && (
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-accent-text">
                <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{nextActionLabel}</span>
              </span>
            )}
          </div>

          {validUrl && (
            <a
              href={job.redirectUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label="Open external job link"
              onClick={(e) => e.stopPropagation()}
              className="text-muted hover:text-accent-text p-0.5 shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      )}
    </div>
  );
}

function SortableTrackerCard({ item, onSelect, onMoveStatus }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: item.id,
    data: {
      type: 'application',
      item,
    },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <TrackerCardContent
        item={item}
        onSelect={onSelect}
        onMoveStatus={onMoveStatus}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

function TrackerColumn({ column, items, onSelect, onMoveStatus }) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    data: {
      type: 'column',
      column: column.id,
    },
  });

  return (
    <section
      aria-label={`${column.label} column`}
      className={`min-w-[260px] w-[82vw] sm:w-[290px] lg:min-w-0 lg:w-auto shrink-0 snap-center rounded-lg border flex flex-col bg-surface ${
        isOver ? 'border-accent' : 'border-border'
      }`}
    >
      <div className="px-3.5 py-3 border-b border-border-subtle flex items-center justify-between gap-2">
        <h3 className="font-display text-sm font-semibold text-foreground truncate">
          {column.label}
        </h3>
        <span className="text-xs font-mono tabular-nums text-muted rounded-full bg-surface-raised border border-border-subtle px-2 py-0.5">
          {items.length}
        </span>
      </div>

      <div
        ref={setNodeRef}
        className="flex-1 p-2.5 flex flex-col gap-2.5 min-h-[160px]"
      >
        <SortableContext
          items={items.map((i) => i.id)}
          strategy={verticalListSortingStrategy}
        >
          {items.length === 0 ? (
            <div className="flex-1 rounded-md border border-dashed border-border-subtle flex items-center justify-center p-4 text-center">
              <span className="text-xs text-muted">Drop or move here</span>
            </div>
          ) : (
            items.map((item) => (
              <SortableTrackerCard
                key={item.id}
                item={item}
                onSelect={onSelect}
                onMoveStatus={onMoveStatus}
              />
            ))
          )}
        </SortableContext>
      </div>
    </section>
  );
}

export function TrackerBoard({ items = [], onSelect, onMoveStatus }) {
  const [activeDragId, setActiveDragId] = useState(null);
  const [showWithdrawn, setShowWithdrawn] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const byColumn = useMemo(() => {
    const grouped = {
      saved: [],
      applied: [],
      interviewing: [],
      offer: [],
      rejected: [],
      withdrawn: [],
    };
    for (const item of items) {
      if (grouped[item.status]) {
        grouped[item.status].push(item);
      }
    }
    return grouped;
  }, [items]);

  const activeDragItem = useMemo(
    () => items.find((i) => i.id === activeDragId) || null,
    [items, activeDragId],
  );

  const handleDragEnd = async ({ active, over }) => {
    setActiveDragId(null);
    if (!over) return;

    const dragged = items.find((i) => i.id === active.id);
    if (!dragged) return;

    let targetColumn;
    if (over.data?.current?.type === 'column') {
      targetColumn = over.id;
    } else {
      const overItem = items.find((i) => i.id === over.id);
      if (!overItem) return;
      targetColumn = overItem.status;
    }

    if (targetColumn && targetColumn !== dragged.status) {
      await onMoveStatus?.(dragged.id, targetColumn);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={({ active }) => setActiveDragId(active.id)}
        onDragCancel={() => setActiveDragId(null)}
        onDragEnd={handleDragEnd}
      >
        <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 lg:grid lg:grid-cols-5 lg:overflow-visible">
          {TRACKER_COLUMNS.map((col) => (
            <TrackerColumn
              key={col.id}
              column={col}
              items={byColumn[col.id] || []}
              onSelect={onSelect}
              onMoveStatus={onMoveStatus}
            />
          ))}
        </div>

        <DragOverlay>
          {activeDragItem ? (
            <TrackerCardContent item={activeDragItem} isOverlay />
          ) : null}
        </DragOverlay>
      </DndContext>

      {byColumn.withdrawn.length > 0 && (
        <div className="rounded-lg border border-border bg-surface p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-foreground">
                Withdrawn
              </span>
              <Badge variant={TRACKER_STATUS_META.withdrawn.variant}>
                <span className="font-mono tabular-nums">
                  {byColumn.withdrawn.length}
                </span>
              </Badge>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowWithdrawn((prev) => !prev)}
            >
              <span>{showWithdrawn ? 'Hide' : 'Show'}</span>
              {showWithdrawn ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
          </div>

          {showWithdrawn && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {byColumn.withdrawn.map((item) => (
                <TrackerCardContent
                  key={item.id}
                  item={item}
                  onSelect={onSelect}
                  onMoveStatus={onMoveStatus}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
