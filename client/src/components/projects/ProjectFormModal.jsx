import { useEffect, useState } from 'react';
import { Button, Input, Modal, Select, Textarea } from '../ui';
import { LookingForInput } from './LookingForInput';

export function ProjectFormModal({
  open,
  onClose,
  mode = 'create',
  initialProject = null,
  onSubmit,
}) {
  const isEdit = mode === 'edit' && Boolean(initialProject);
  const minMembersAllowed = isEdit
    ? Math.max(2, initialProject.memberCount || 2)
    : 2;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState('private');
  const [maxMembers, setMaxMembers] = useState('8');
  const [lookingFor, setLookingFor] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (isEdit) {
      setTitle(initialProject.title || '');
      setDescription(initialProject.description || '');
      setVisibility(initialProject.visibility || 'private');
      setMaxMembers(String(initialProject.maxMembers || 8));
      setLookingFor(
        Array.isArray(initialProject.lookingFor)
          ? [...initialProject.lookingFor]
          : [],
      );
    } else {
      setTitle('');
      setDescription('');
      setVisibility('private');
      setMaxMembers('8');
      setLookingFor([]);
    }
    setError('');
  }, [open, isEdit, initialProject]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const cleanTitle = title.replace(/\s+/g, ' ').trim();
    if (cleanTitle.length < 3 || cleanTitle.length > 80) {
      setError('Project title must be between 3 and 80 characters.');
      return;
    }

    const parsedMax = Number(maxMembers);
    if (
      !Number.isInteger(parsedMax) ||
      parsedMax < minMembersAllowed ||
      parsedMax > 20
    ) {
      setError(
        `Team size limit must be between ${minMembersAllowed} and 20 members.`,
      );
      return;
    }

    setBusy(true);
    try {
      const payload = {
        title: cleanTitle,
        description: description.trim(),
        visibility,
        maxMembers: parsedMax,
        lookingFor,
        ...(isEdit ? { version: initialProject.version } : {}),
      };
      await onSubmit(payload);
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Unable to save project.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose?.()}
      size="lg"
      title={isEdit ? 'Edit project settings' : 'Create team project'}
      description={
        isEdit
          ? 'Update your project details, visibility, team capacity, and open skill needs.'
          : 'Start a shared Kanban workspace with a dedicated private team chat room.'
      }
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="project-form"
            variant="primary"
            loading={busy}
          >
            {isEdit ? 'Save changes' : 'Create project'}
          </Button>
        </>
      }
    >
      <form id="project-form" onSubmit={handleSubmit} className="flex flex-col gap-4 max-h-[70vh] overflow-y-auto pr-1">
        <Input
          label="Project title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g., Distributed Rate Limiter Lab"
          minLength={3}
          maxLength={80}
          required
        />

        <Textarea
          label="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe the project goal, architecture, and what collaborators will build together."
          rows={3}
          maxLength={1000}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select
            label="Visibility"
            value={visibility}
            onChange={(e) => setVisibility(e.target.value)}
            options={[
              { value: 'private', label: 'Private (Invite only)' },
              { value: 'public', label: 'Public (Open in Explore)' },
            ]}
          />

          <Input
            label="Max team members"
            type="number"
            min={minMembersAllowed}
            max={20}
            value={maxMembers}
            onChange={(e) => setMaxMembers(e.target.value)}
            hint={`Between ${minMembersAllowed} and 20 members`}
            required
          />
        </div>

        <LookingForInput
          value={lookingFor}
          onChange={setLookingFor}
          disabled={busy}
        />

        {error && (
          <p className="text-xs text-danger-text" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
