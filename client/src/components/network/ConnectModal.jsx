import { useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { Avatar, Badge, Button, Modal, Textarea } from '../ui';
import { useConnectionStore } from '../../store/connectionStore';

function ConnectModalDialog({
  onClose,
  targetUser,
  type = 'peer',
  onSuccess,
}) {
  const send = useConnectionStore((s) => s.send);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const isMentorship = type === 'mentorship';
  const title = isMentorship ? 'Request mentorship' : 'Send connection request';
  const description = isMentorship
    ? `Introduce your goals to ${targetUser.name} so they know how they can help.`
    : `Send an optional short note to introduce yourself to ${targetUser.name}.`;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);

    try {
      const created = await send({
        userId: targetUser.id,
        type,
        message: message.trim(),
      });
      setSent(true);
      onSuccess?.(created);
    } catch (err) {
      setError(err.message || 'Could not send request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={sent ? 'Request sent' : title}
      description={sent ? undefined : description}
      footer={
        sent ? (
          <Button type="button" variant="primary" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={submitting}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="connect-request-form"
              variant="primary"
              loading={submitting}
            >
              {isMentorship ? 'Send mentorship request' : 'Send request'}
            </Button>
          </>
        )
      }
    >
      {sent ? (
        <div className="flex flex-col items-center text-center gap-3 py-4">
          <div className="h-12 w-12 rounded-full bg-success-subtle text-success-foreground flex items-center justify-center">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="font-display text-base font-semibold text-foreground">
            {isMentorship ? 'Mentorship request sent' : 'Connection request sent'}
          </p>
          <p className="text-sm text-muted max-w-sm">
            {targetUser.name} will see your request in their Network inbox. You can manage pending requests anytime under Network &gt; Requests.
          </p>
        </div>
      ) : (
        <form
          id="connect-request-form"
          onSubmit={handleSubmit}
          className="flex flex-col gap-4"
        >
          <div className="flex items-center gap-3 pb-3 border-b border-border-subtle">
            <Avatar
              src={targetUser.avatar?.url || ''}
              name={targetUser.name}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-medium text-foreground truncate">
                  {targetUser.name}
                </span>
                <Badge variant="accent" className="capitalize">
                  {targetUser.role}
                </Badge>
              </div>
              {targetUser.headline && (
                <p className="text-xs text-muted truncate">
                  {targetUser.headline}
                </p>
              )}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-md bg-danger-subtle border border-danger/30 p-3 text-sm text-danger-text flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <Textarea
            label="Personal note (optional)"
            placeholder={
              isMentorship
                ? 'Share what you are working on and what guidance would help most...'
                : 'Say hello and mention what you would like to collaborate on...'
            }
            value={message}
            maxLength={300}
            rows={4}
            disabled={submitting}
            hint={`${message.length}/300 characters`}
            onChange={(e) => setMessage(e.target.value)}
          />
        </form>
      )}
    </Modal>
  );
}

export function ConnectModal({
  open,
  onClose,
  targetUser,
  type = 'peer',
  onSuccess,
}) {
  if (!open || !targetUser) return null;
  return (
    <ConnectModalDialog
      key={`${targetUser.id}-${type}`}
      onClose={onClose}
      targetUser={targetUser}
      type={type}
      onSuccess={onSuccess}
    />
  );
}
