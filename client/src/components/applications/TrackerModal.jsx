import { useEffect, useState } from 'react';
import { AlertCircle, Bookmark, Trash2 } from 'lucide-react';
import { TRACKER_COLUMNS } from '../../api/applications';
import { useJobStore } from '../../store/jobStore';
import {
  Button,
  Input,
  Modal,
  Select,
  Tabs,
  Textarea,
} from '../ui';

const TRACKED_STATUS_OPTIONS = [
  ...TRACKER_COLUMNS.map((c) => ({ value: c.id, label: c.label })),
  { value: 'withdrawn', label: 'Withdrawn' },
];

function toDateInput(iso) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toISOString().slice(0, 10);
}

export function TrackerModal({
  open,
  mode = 'add',
  item = null,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}) {
  if (!open) return null;
  return (
    <TrackerModalInner
      key={`${mode}:${item?.id || 'new'}:${item?.updatedAt || ''}`}
      open={open}
      mode={mode}
      item={item}
      onClose={onClose}
      onCreate={onCreate}
      onUpdate={onUpdate}
      onDelete={onDelete}
    />
  );
}

function TrackerModalInner({
  open,
  mode,
  item,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}) {
  const savedJobs = useJobStore((s) => s.savedJobs);
  const savedStatus = useJobStore((s) => s.savedStatus);
  const fetchSaved = useJobStore((s) => s.fetchSaved);

  const isEdit = mode === 'edit' && Boolean(item);
  const [sourceTab, setSourceTab] = useState('manual');
  const [title, setTitle] = useState(() => (isEdit ? item.job?.title || '' : ''));
  const [company, setCompany] = useState(() =>
    isEdit ? item.job?.company || '' : '',
  );
  const [location, setLocation] = useState(() =>
    isEdit ? item.job?.location || '' : '',
  );
  const [redirectUrl, setRedirectUrl] = useState(() =>
    isEdit ? item.job?.redirectUrl || '' : '',
  );
  const [status, setStatus] = useState(() =>
    isEdit ? item.status || 'saved' : 'saved',
  );
  const [notes, setNotes] = useState(() => (isEdit ? item.notes || '' : ''));
  const [nextActionAt, setNextActionAt] = useState(() =>
    isEdit ? toDateInput(item.nextActionAt) : '',
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pickingSavedId, setPickingSavedId] = useState('');

  useEffect(() => {
    if (mode !== 'edit') {
      fetchSaved({ page: 1 }).catch(() => {});
    }
  }, [mode, fetchSaved]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (mode === 'add') {
      if (title.trim().length < 2) {
        setError('Role title must be at least 2 characters.');
        return;
      }
      if (redirectUrl.trim()) {
        try {
          const parsed = new URL(redirectUrl.trim());
          if (parsed.protocol !== 'https:') {
            setError('Job link must start with https://.');
            return;
          }
        } catch {
          setError('Please enter a valid https:// URL.');
          return;
        }
      }
    }

    setSaving(true);
    try {
      if (mode === 'add') {
        await onCreate?.({
          title: title.trim(),
          company: company.trim(),
          location: location.trim(),
          redirectUrl: redirectUrl.trim(),
          status,
          notes: notes.trim(),
          nextActionAt: nextActionAt
            ? new Date(`${nextActionAt}T12:00:00.000Z`).toISOString()
            : null,
        });
      } else if (item) {
        await onUpdate?.(item.id, {
          status,
          notes: notes.trim(),
          nextActionAt: nextActionAt
            ? new Date(`${nextActionAt}T12:00:00.000Z`).toISOString()
            : null,
        });
      }
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Could not save tracked application.');
    } finally {
      setSaving(false);
    }
  };

  const handlePickSavedJob = async (savedJob) => {
    if (!savedJob?.savedId || pickingSavedId) return;
    setPickingSavedId(savedJob.savedId);
    setError('');
    try {
      await onCreate?.({
        savedJobId: savedJob.savedId,
        status: 'saved',
      });
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Could not add saved job to tracker.');
    } finally {
      setPickingSavedId('');
    }
  };

  const handleDelete = async () => {
    if (!item) return;
    setSaving(true);
    try {
      await onDelete?.(item.id);
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Could not delete entry.');
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? undefined : onClose}
      size="md"
      title={mode === 'edit' ? item?.job?.title || 'Edit application' : 'Add to tracker'}
      description={
        mode === 'edit'
          ? [item?.job?.company, item?.job?.location].filter(Boolean).join(' · ') ||
            'Update status, notes, or next follow-up date.'
          : 'Track an external role manually or pick from your saved Adzuna jobs.'
      }
      footer={
        mode === 'edit' || sourceTab === 'manual' ? (
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            {mode === 'edit' ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    loading={saving}
                    onClick={handleDelete}
                  >
                    Confirm delete
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={saving}
                    onClick={() => setConfirmDelete(false)}
                  >
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={saving}
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 className="h-4 w-4 text-danger-text" aria-hidden="true" />
                  <span className="text-danger-text">Delete</span>
                </Button>
              )
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={saving}
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="tracker-modal-form"
                variant="primary"
                loading={saving}
              >
                {mode === 'edit' ? 'Save changes' : 'Add application'}
              </Button>
            </div>
          </div>
        ) : (
          <Button type="button" variant="ghost" onClick={onClose}>
            Close
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-4 max-h-[65vh] overflow-y-auto pr-1">
        {error && (
          <div
            role="alert"
            className="rounded-md bg-danger-subtle border border-danger/30 px-3 py-2 text-xs text-danger-text flex items-start gap-2"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {mode === 'add' && (
          <Tabs
            value={sourceTab}
            onChange={setSourceTab}
            items={[
              { value: 'manual', label: 'Manual entry' },
              {
                value: 'saved',
                label:
                  savedJobs.length > 0
                    ? `Saved Adzuna (${savedJobs.length})`
                    : 'Saved Adzuna',
              },
            ]}
          />
        )}

        {mode === 'add' && sourceTab === 'saved' ? (
          savedStatus === 'loading' && savedJobs.length === 0 ? (
            <p className="text-sm text-muted py-4 text-center">
              Loading saved jobs...
            </p>
          ) : savedJobs.length === 0 ? (
            <div className="py-6 text-center flex flex-col items-center gap-2 text-sm text-muted">
              <Bookmark className="h-5 w-5" aria-hidden="true" />
              <span>You have no saved Adzuna jobs yet.</span>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {savedJobs.map((sj) => (
                <div
                  key={sj.savedId}
                  className="rounded-md border border-border bg-surface p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">
                      {sj.title}
                    </p>
                    <p className="text-xs text-muted truncate">
                      {[sj.company, sj.location].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={Boolean(sj.tracked)}
                    loading={pickingSavedId === sj.savedId}
                    onClick={() => handlePickSavedJob(sj)}
                  >
                    {sj.tracked ? 'Tracked' : 'Track'}
                  </Button>
                </div>
              ))}
            </div>
          )
        ) : (
          <form
            id="tracker-modal-form"
            onSubmit={handleSubmit}
            className="flex flex-col gap-3.5"
          >
            {mode === 'add' && (
              <>
                <Input
                  label="Role title"
                  required
                  placeholder="e.g. Junior Backend Engineer"
                  value={title}
                  maxLength={160}
                  onChange={(e) => setTitle(e.target.value)}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Company"
                    placeholder="e.g. Example Corp"
                    value={company}
                    maxLength={120}
                    onChange={(e) => setCompany(e.target.value)}
                  />
                  <Input
                    label="Location"
                    placeholder="e.g. Remote or Bengaluru"
                    value={location}
                    maxLength={120}
                    onChange={(e) => setLocation(e.target.value)}
                  />
                </div>
                <Input
                  label="Job posting URL (https://)"
                  type="url"
                  placeholder="https://company.example/careers/role"
                  value={redirectUrl}
                  maxLength={2048}
                  onChange={(e) => setRedirectUrl(e.target.value)}
                />
              </>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Stage"
                value={status}
                options={TRACKED_STATUS_OPTIONS}
                onChange={(e) => setStatus(e.target.value)}
              />
              <Input
                label="Next action date"
                type="date"
                value={nextActionAt}
                onChange={(e) => setNextActionAt(e.target.value)}
              />
            </div>

            <Textarea
              label="Notes"
              rows={3}
              maxLength={1000}
              value={notes}
              placeholder="Referral contact, interview prep notes, follow-up reminders..."
              hint={`${notes.length}/1000 characters`}
              onChange={(e) => setNotes(e.target.value)}
            />
          </form>
        )}
      </div>
    </Modal>
  );
}
