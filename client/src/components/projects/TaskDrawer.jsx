import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Drawer,
  Input,
  Select,
  Textarea,
} from '../ui';
import { TagInput } from '../profile';

const COLUMN_OPTIONS = [
  { value: 'todo', label: 'To Do' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'review', label: 'Review' },
  { value: 'done', label: 'Done' },
];

const PRIORITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

function formatDateTime(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function TaskDrawer({
  open,
  task,
  project,
  onClose,
  onSave,
  onDelete,
}) {
  const isEditable = project?.status === 'active';

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [column, setColumn] = useState('todo');
  const [priority, setPriority] = useState('medium');
  const [assigneeId, setAssigneeId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [labels, setLabels] = useState([]);
  const [conflictLatest, setConflictLatest] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const applyTaskToForm = useCallback((src) => {
    if (!src) return;
    setTitle(src.title || '');
    setDescription(src.description || '');
    setColumn(src.column || 'todo');
    setPriority(src.priority || 'medium');
    setAssigneeId(src.assigneeId || '');
    setDueDate(src.dueDate ? String(src.dueDate).slice(0, 10) : '');
    setLabels(Array.isArray(src.labels) ? [...src.labels] : []);
  }, []);

  const lastSyncedRef = useRef({ open: false, id: null, version: null });
  const conflictRef = useRef(null);
  conflictRef.current = conflictLatest;

  useEffect(() => {
    if (!open || !task) {
      lastSyncedRef.current = { open: false, id: null, version: null };
      return;
    }

    const prev = lastSyncedRef.current;
    const isNewTaskOrOpen = !prev.open || prev.id !== task.id;
    const isVersionBump = prev.version !== task.version;

    if (isNewTaskOrOpen) {
      applyTaskToForm(task);
      setConflictLatest(null);
      setConfirmDelete(false);
      setError('');
      lastSyncedRef.current = {
        open: true,
        id: task.id,
        version: task.version,
      };
    } else if (isVersionBump && !conflictRef.current) {
      applyTaskToForm(task);
      lastSyncedRef.current = {
        open: true,
        id: task.id,
        version: task.version,
      };
    }
  }, [open, task, applyTaskToForm]);

  if (!task) return null;

  const memberOptions = [
    { value: '', label: 'Unassigned' },
    ...(project?.members || [])
      .filter((m) => m.user?.id)
      .map((m) => ({
        value: m.user.id,
        label: m.user.name,
      })),
  ];

  const handleSave = async (e) => {
    e.preventDefault();
    if (!isEditable) return;
    setError('');
    setConflictLatest(null);

    const cleanTitle = title.replace(/\s+/g, ' ').trim();
    if (cleanTitle.length < 2 || cleanTitle.length > 120) {
      setError('Task title must be between 2 and 120 characters.');
      return;
    }

    setBusy(true);
    try {
      await onSave(task.id, {
        version: task.version,
        title: cleanTitle,
        description: description.trim(),
        column,
        priority,
        assignee: assigneeId || null,
        dueDate: dueDate ? `${dueDate}T12:00:00.000Z` : null,
        labels,
      });
      onClose?.();
    } catch (err) {
      if (err?.code === 'VERSION_CONFLICT' && err?.details?.latest) {
        setConflictLatest(err.details.latest);
        setError('This task was updated by someone else before your save.');
      } else {
        setError(err?.message || 'Unable to save task changes.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLoadLatest = () => {
    if (!conflictLatest) return;
    applyTaskToForm(conflictLatest);
    setConflictLatest(null);
    setError('');
  };

  const handleDelete = async () => {
    setBusy(true);
    setError('');
    try {
      await onDelete(task.id);
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Unable to delete task.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={() => !busy && onClose?.()}
      side="right"
      title={`Task #${task.number}`}
      className="w-full sm:w-[460px]"
    >
      <div className="p-5 flex flex-col gap-5">
        {conflictLatest && (
          <div
            role="alert"
            className="rounded-md border border-warning bg-warning-subtle p-3 flex flex-col gap-2"
          >
            <div className="flex items-start gap-2 text-xs text-warning-foreground">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Updated by someone else while you were editing. Load the latest version to avoid overwriting team changes.
              </span>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleLoadLatest}
              className="self-start"
            >
              Load latest
            </Button>
          </div>
        )}

        <form onSubmit={handleSave} className="flex flex-col gap-4">
          <Input
            label="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            minLength={2}
            maxLength={120}
            disabled={!isEditable || busy}
            required
          />

          <Textarea
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            maxLength={1000}
            placeholder="Add acceptance criteria, implementation notes, or context..."
            disabled={!isEditable || busy}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Column"
              value={column}
              onChange={(e) => setColumn(e.target.value)}
              options={COLUMN_OPTIONS}
              disabled={!isEditable || busy}
            />
            <Select
              label="Priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              options={PRIORITY_OPTIONS}
              disabled={!isEditable || busy}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Assignee"
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              options={memberOptions}
              disabled={!isEditable || busy}
            />
            <Input
              label="Due date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              disabled={!isEditable || busy}
            />
          </div>

          <TagInput
            label="Labels"
            value={labels}
            onChange={setLabels}
            maxItems={5}
            maxLength={24}
            placeholder="e.g., backend, bug"
            disabled={!isEditable || busy}
          />

          {error && (
            <p className="text-xs text-danger-text" role="alert">
              {error}
            </p>
          )}

          {isEditable && (
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-border-subtle">
              {!confirmDelete ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => setConfirmDelete(true)}
                  className="text-danger-text hover:bg-danger-subtle"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Delete</span>
                </Button>
              ) : (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    loading={busy}
                    onClick={handleDelete}
                  >
                    Confirm delete
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => setConfirmDelete(false)}
                  >
                    Cancel
                  </Button>
                </div>
              )}

              <Button
                type="submit"
                variant="primary"
                loading={busy}
                disabled={Boolean(conflictLatest)}
              >
                Save task
              </Button>
            </div>
          )}
        </form>

        <div className="pt-4 border-t border-border-subtle flex flex-col gap-1.5 text-xs text-muted">
          <div className="flex items-center justify-between">
            <span>Version</span>
            <Badge variant="neutral" className="font-mono tabular-nums">
              v{task.version}
            </Badge>
          </div>
          {task.createdBy?.name && (
            <div className="flex items-center justify-between">
              <span>Created by</span>
              <span className="text-foreground font-medium">
                {task.createdBy.name}
              </span>
            </div>
          )}
          {task.createdAt && (
            <div className="flex items-center justify-between">
              <span>Created</span>
              <span>{formatDateTime(task.createdAt)}</span>
            </div>
          )}
          {task.completedAt && (
            <div className="flex items-center justify-between">
              <span>Completed</span>
              <span>{formatDateTime(task.completedAt)}</span>
            </div>
          )}
        </div>
      </div>
    </Drawer>
  );
}
