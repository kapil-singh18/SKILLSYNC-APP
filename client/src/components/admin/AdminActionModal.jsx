import { useState } from 'react';
import { Button, Modal, Textarea } from '../ui';

const MIN_REASON_LEN = 10;
const MAX_REASON_LEN = 300;

export function AdminActionModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm action',
  confirmVariant = 'danger',
  loading = false,
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const handleClose = () => {
    if (loading) return;
    setReason('');
    setError('');
    onClose?.();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleaned = reason.trim();
    if (cleaned.length < MIN_REASON_LEN) {
      setError(`Please provide a reason of at least ${MIN_REASON_LEN} characters.`);
      return;
    }
    if (cleaned.length > MAX_REASON_LEN) {
      setError(`Reason must be at most ${MAX_REASON_LEN} characters.`);
      return;
    }
    setError('');
    try {
      await onConfirm(cleaned);
      setReason('');
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Could not complete admin action.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={title}
      description={description}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            onClick={handleClose}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="admin-action-reason-form"
            variant={confirmVariant}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form
        id="admin-action-reason-form"
        onSubmit={handleSubmit}
        className="flex flex-col gap-3"
      >
        <Textarea
          label="Audit reason (required)"
          placeholder="Explain why this administrative action is being taken..."
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            if (error) setError('');
          }}
          rows={3}
          maxLength={MAX_REASON_LEN}
          error={error}
          hint={`${reason.trim().length}/${MAX_REASON_LEN} characters (minimum ${MIN_REASON_LEN}). Recorded permanently in the audit log.`}
          disabled={loading}
        />
      </form>
    </Modal>
  );
}
