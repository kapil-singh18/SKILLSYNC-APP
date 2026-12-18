import { useState } from 'react';
import { Button, Input, Modal, Textarea } from '../ui';

export function ConfirmSessionModal({
  session,
  defaultMeetingLink = '',
  open,
  onClose,
  onConfirm,
  loading = false,
}) {
  const [meetingLink, setMeetingLink] = useState(defaultMeetingLink || '');
  const [error, setError] = useState('');

  if (!session) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await onConfirm(session.id, { meetingLink: meetingLink.trim() });
      onClose();
    } catch (err) {
      setError(err?.message || 'Unable to confirm session.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Confirm session"
      description={`Confirm "${session.topic}" with ${session.learner?.name || 'your learner'}.`}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="confirm-session-form"
            variant="primary"
            loading={loading}
          >
            Confirm & share link
          </Button>
        </>
      }
    >
      <form id="confirm-session-form" onSubmit={handleSubmit} className="flex flex-col gap-3">
        <Input
          type="url"
          label="Meeting link"
          placeholder="https://meet.google.com/..."
          hint="Leave blank to use your default meeting link from Availability settings, or enter a specific https:// link."
          maxLength={300}
          value={meetingLink}
          onChange={(e) => setMeetingLink(e.target.value)}
          error={error}
        />
      </form>
    </Modal>
  );
}

export function DeclineSessionModal({
  session,
  open,
  onClose,
  onDecline,
  loading = false,
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  if (!session) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await onDecline(session.id, { reason: reason.trim() });
      onClose();
    } catch (err) {
      setError(err?.message || 'Unable to decline session.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Decline session request"
      description="The slot will reopen immediately for other bookings."
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={loading}>
            Back
          </Button>
          <Button
            type="submit"
            form="decline-session-form"
            variant="danger"
            loading={loading}
          >
            Decline request
          </Button>
        </>
      }
    >
      <form id="decline-session-form" onSubmit={handleSubmit} className="flex flex-col gap-3">
        <Textarea
          label="Reason (optional)"
          placeholder="Share a brief reason or suggest a better day..."
          rows={3}
          maxLength={200}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={error}
        />
      </form>
    </Modal>
  );
}

export function CancelSessionModal({
  session,
  isLateLearnerCancel = false,
  open,
  onClose,
  onCancel,
  loading = false,
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  if (!session) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await onCancel(session.id, { reason: reason.trim() });
      onClose();
    } catch (err) {
      setError(err?.message || 'Unable to cancel session.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cancel session"
      description={`Cancel "${session.topic}"?`}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={loading}>
            Keep session
          </Button>
          <Button
            type="submit"
            form="cancel-session-form"
            variant="danger"
            loading={loading}
          >
            Confirm cancellation
          </Button>
        </>
      }
    >
      <form id="cancel-session-form" onSubmit={handleSubmit} className="flex flex-col gap-3">
        {isLateLearnerCancel && (
          <p className="rounded-md border border-warning/40 bg-warning-subtle/40 px-3 py-2 text-xs text-foreground">
            This session starts within 2 hours, so cancelling will be recorded as a late cancellation.
          </p>
        )}
        <Textarea
          label="Reason (optional)"
          placeholder="Let the other participant know why you need to cancel..."
          rows={3}
          maxLength={200}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={error}
        />
      </form>
    </Modal>
  );
}

export function FinalizeSessionModal({
  session,
  mode = 'complete',
  open,
  onClose,
  onFinalize,
  loading = false,
}) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  if (!session) return null;

  const isNoShow = mode === 'no-show';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await onFinalize(session.id, mode, { note: note.trim() });
      onClose();
    } catch (err) {
      setError(err?.message || 'Unable to update session.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isNoShow ? 'Mark session no-show' : 'Complete session'}
      description={
        isNoShow
          ? 'Record that the participant did not attend.'
          : 'Add an optional wrap-up note and mark this session completed.'
      }
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="finalize-session-form"
            variant={isNoShow ? 'danger' : 'primary'}
            loading={loading}
          >
            {isNoShow ? 'Mark no-show' : 'Mark completed'}
          </Button>
        </>
      }
    >
      <form id="finalize-session-form" onSubmit={handleSubmit} className="flex flex-col gap-3">
        <Textarea
          label={isNoShow ? 'Notes (optional)' : 'Mentor wrap-up note (optional)'}
          placeholder={
            isNoShow
              ? 'Optional context...'
              : 'Key takeaways, next steps, or recommended practice for your learner...'
          }
          rows={4}
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          error={error}
        />
      </form>
    </Modal>
  );
}
