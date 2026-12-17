import { useState } from 'react';
import { AlertCircle, Plus, X } from 'lucide-react';
import {
  CURRENCY_OPTIONS,
  OPPORTUNITY_EXPERIENCE_OPTIONS,
  OPPORTUNITY_TYPE_OPTIONS,
  OPPORTUNITY_WORK_MODE_OPTIONS,
} from '../../api/opportunities';
import {
  Badge,
  Button,
  Input,
  Modal,
  Select,
  Textarea,
} from '../ui';

const CREATE_TYPE_OPTIONS = OPPORTUNITY_TYPE_OPTIONS.filter((o) => o.value !== '');
const CREATE_WORK_MODE_OPTIONS = OPPORTUNITY_WORK_MODE_OPTIONS.filter(
  (o) => o.value !== '',
);

function toDateInputValue(iso) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toISOString().slice(0, 10);
}

function buildInitialState(initialData) {
  if (!initialData) {
    return {
      title: '',
      organization: '',
      type: 'internship',
      workMode: 'remote',
      location: '',
      experienceLevel: 'entry',
      requiredSkills: [],
      stipendMin: '',
      stipendMax: '',
      currency: '',
      applyDeadline: '',
      openings: '1',
      description: '',
    };
  }

  return {
    title: initialData.title || '',
    organization: initialData.organization || '',
    type: initialData.type || 'internship',
    workMode: initialData.workMode || 'remote',
    location: initialData.location || '',
    experienceLevel: initialData.experienceLevel || 'entry',
    requiredSkills: Array.isArray(initialData.requiredSkills)
      ? [...initialData.requiredSkills]
      : [],
    stipendMin:
      typeof initialData.stipendMin === 'number'
        ? String(initialData.stipendMin)
        : '',
    stipendMax:
      typeof initialData.stipendMax === 'number'
        ? String(initialData.stipendMax)
        : '',
    currency: initialData.currency || '',
    applyDeadline: toDateInputValue(initialData.applyDeadline),
    openings: String(initialData.openings ?? 1),
    description: initialData.description || '',
  };
}

export function OpportunityFormModal({
  open,
  mode = 'create',
  initialData = null,
  quota = null,
  onClose,
  onSubmit,
}) {
  if (!open) return null;
  return (
    <OpportunityFormInner
      key={`${mode}:${initialData?.id || 'new'}:${initialData?.version ?? 0}`}
      open={open}
      mode={mode}
      initialData={initialData}
      quota={quota}
      onClose={onClose}
      onSubmit={onSubmit}
    />
  );
}

function OpportunityFormInner({
  open,
  mode,
  initialData,
  quota,
  onClose,
  onSubmit,
}) {
  const [form, setForm] = useState(() => buildInitialState(initialData));
  const [skillInput, setSkillInput] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submittingAction, setSubmittingAction] = useState('');

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (serverError) setServerError('');
  };

  const handleAddSkill = () => {
    const cleaned = skillInput.replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!cleaned) return;
    if (form.requiredSkills.length >= 10) {
      setFieldErrors((prev) => ({
        ...prev,
        requiredSkills: 'You can add up to 10 skills.',
      }));
      return;
    }
    const lower = cleaned.toLowerCase();
    if (form.requiredSkills.some((s) => s.toLowerCase() === lower)) {
      setSkillInput('');
      return;
    }
    setForm((prev) => ({
      ...prev,
      requiredSkills: [...prev.requiredSkills, cleaned],
    }));
    setSkillInput('');
    setFieldErrors((prev) => {
      if (!prev.requiredSkills) return prev;
      const next = { ...prev };
      delete next.requiredSkills;
      return next;
    });
  };

  const handleRemoveSkill = (skillToRemove) => {
    setForm((prev) => ({
      ...prev,
      requiredSkills: prev.requiredSkills.filter((s) => s !== skillToRemove),
    }));
  };

  const validateClient = () => {
    const errors = {};
    const title = form.title.trim();
    const desc = form.description.trim();
    if (title.length < 5 || title.length > 120) {
      errors.title = 'Title must be between 5 and 120 characters.';
    }
    if (desc.length < 20 || desc.length > 4000) {
      errors.description = 'Description must be between 20 and 4000 characters.';
    }
    if (form.workMode !== 'remote' && !form.location.trim()) {
      errors.location = 'Location is required for hybrid and on-site roles.';
    }
    const minVal = form.stipendMin !== '' ? Number(form.stipendMin) : null;
    const maxVal = form.stipendMax !== '' ? Number(form.stipendMax) : null;
    if (minVal !== null && (Number.isNaN(minVal) || minVal < 0)) {
      errors.stipendMin = 'Minimum stipend cannot be negative.';
    }
    if (maxVal !== null && (Number.isNaN(maxVal) || maxVal < 0)) {
      errors.stipendMax = 'Maximum stipend cannot be negative.';
    }
    if (
      minVal !== null &&
      maxVal !== null &&
      !Number.isNaN(minVal) &&
      !Number.isNaN(maxVal) &&
      maxVal < minVal
    ) {
      errors.stipendMax = 'Maximum stipend must be >= minimum stipend.';
    }
    const openingsNum = Number(form.openings);
    if (!Number.isInteger(openingsNum) || openingsNum < 1 || openingsNum > 50) {
      errors.openings = 'Openings must be a whole number from 1 to 50.';
    }
    if (form.applyDeadline) {
      const deadlineEnd = new Date(`${form.applyDeadline}T23:59:59.999Z`);
      if (Number.isNaN(deadlineEnd.getTime()) || deadlineEnd.getTime() <= Date.now()) {
        errors.applyDeadline = 'Apply deadline must be a future date.';
      }
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleAction = async (targetStatus) => {
    if (!validateClient()) return;

    const payload = {
      title: form.title.trim(),
      organization: form.organization.trim(),
      type: form.type,
      workMode: form.workMode,
      location: form.location.trim(),
      experienceLevel: form.experienceLevel,
      requiredSkills: form.requiredSkills,
      stipendMin: form.stipendMin !== '' ? Number(form.stipendMin) : null,
      stipendMax: form.stipendMax !== '' ? Number(form.stipendMax) : null,
      currency: form.currency,
      applyDeadline: form.applyDeadline
        ? new Date(`${form.applyDeadline}T23:59:59.000Z`).toISOString()
        : null,
      openings: Number(form.openings) || 1,
      description: form.description.trim(),
    };

    if (mode === 'create') {
      payload.status = targetStatus;
    } else if (initialData?.version) {
      payload.version = initialData.version;
    }

    setSubmittingAction(targetStatus);
    setServerError('');
    try {
      await onSubmit?.(payload);
    } catch (err) {
      setServerError(err?.message || 'Could not save opportunity.');
    } finally {
      setSubmittingAction('');
    }
  };

  const isBusy = Boolean(submittingAction);

  return (
    <Modal
      open={open}
      onClose={isBusy ? undefined : onClose}
      size="lg"
      title={mode === 'edit' ? 'Edit opportunity' : 'Post an opportunity'}
      description={
        mode === 'create'
          ? 'Share real internships, part-time roles, projects, or referrals with learners on SkillSync.'
          : 'Updates increment the opportunity version so applicants can see that details changed.'
      }
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2 w-full">
          <Button
            type="button"
            variant="ghost"
            disabled={isBusy}
            onClick={onClose}
          >
            Cancel
          </Button>
          {mode === 'create' ? (
            <>
              <Button
                type="button"
                variant="secondary"
                loading={submittingAction === 'draft'}
                disabled={isBusy}
                onClick={() => handleAction('draft')}
              >
                Save as draft
              </Button>
              <Button
                type="button"
                variant="primary"
                loading={submittingAction === 'open'}
                disabled={isBusy}
                onClick={() => handleAction('open')}
              >
                Publish opportunity
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="primary"
              loading={Boolean(submittingAction)}
              disabled={isBusy}
              onClick={() => handleAction('save')}
            >
              Save changes
            </Button>
          )}
        </div>
      }
    >
      <div className="max-h-[68vh] overflow-y-auto pr-1 flex flex-col gap-4">
        {mode === 'create' && quota && (
          <div className="rounded-md border border-border-subtle bg-surface px-3.5 py-2.5 text-xs text-muted flex flex-wrap items-center justify-between gap-2">
            <span>
              Open posts:{' '}
              <span className="font-mono tabular-nums font-medium text-foreground">
                {quota.openCount}/{quota.maxOpen}
              </span>
            </span>
            <span>
              Remaining today:{' '}
              <span className="font-mono tabular-nums font-medium text-foreground">
                {quota.remainingDailyCreate}/{quota.maxDailyCreate}
              </span>
            </span>
          </div>
        )}

        {serverError && (
          <div
            role="alert"
            className="rounded-md bg-danger-subtle border border-danger/30 px-3.5 py-2.5 text-sm text-danger-text flex items-start gap-2"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{serverError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Input
            label="Title"
            required
            placeholder="e.g. Frontend Engineering Intern"
            value={form.title}
            maxLength={120}
            error={fieldErrors.title}
            onChange={(e) => setField('title', e.target.value)}
          />
          <Input
            label="Organization (optional)"
            placeholder="e.g. Acme Studio or Independent"
            value={form.organization}
            maxLength={120}
            onChange={(e) => setField('organization', e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <Select
            label="Opportunity type"
            value={form.type}
            options={CREATE_TYPE_OPTIONS}
            onChange={(e) => setField('type', e.target.value)}
          />
          <Select
            label="Work mode"
            value={form.workMode}
            options={CREATE_WORK_MODE_OPTIONS}
            onChange={(e) => setField('workMode', e.target.value)}
          />
          <Select
            label="Experience level"
            value={form.experienceLevel}
            options={OPPORTUNITY_EXPERIENCE_OPTIONS}
            onChange={(e) => setField('experienceLevel', e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="sm:col-span-2">
            <Input
              label={
                form.workMode === 'remote' ? 'Location (optional)' : 'Location'
              }
              required={form.workMode !== 'remote'}
              placeholder={
                form.workMode === 'remote'
                  ? 'Anywhere / Timezone note'
                  : 'City, Country'
              }
              value={form.location}
              maxLength={120}
              error={fieldErrors.location}
              onChange={(e) => setField('location', e.target.value)}
            />
          </div>
          <Input
            label="Openings"
            type="number"
            min={1}
            max={50}
            value={form.openings}
            error={fieldErrors.openings}
            onChange={(e) => setField('openings', e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
          <Input
            label="Min stipend"
            type="number"
            min={0}
            placeholder="0"
            value={form.stipendMin}
            error={fieldErrors.stipendMin}
            onChange={(e) => setField('stipendMin', e.target.value)}
          />
          <Input
            label="Max stipend"
            type="number"
            min={0}
            placeholder="Optional"
            value={form.stipendMax}
            error={fieldErrors.stipendMax}
            onChange={(e) => setField('stipendMax', e.target.value)}
          />
          <Select
            label="Currency"
            value={form.currency}
            options={CURRENCY_OPTIONS}
            onChange={(e) => setField('currency', e.target.value)}
          />
          <Input
            label="Apply deadline"
            type="date"
            value={form.applyDeadline}
            error={fieldErrors.applyDeadline}
            onChange={(e) => setField('applyDeadline', e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Input
                label="Required skills (up to 10)"
                placeholder="Type a skill and press Add"
                value={skillInput}
                maxLength={40}
                error={fieldErrors.requiredSkills}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSkill();
                  }
                }}
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={handleAddSkill}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add</span>
            </Button>
          </div>

          {form.requiredSkills.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {form.requiredSkills.map((skill) => (
                <Badge key={skill} variant="accent" className="pr-1.5">
                  <span>{skill}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${skill}`}
                    onClick={() => handleRemoveSkill(skill)}
                    className="ml-1 rounded-full hover:text-foreground cursor-pointer"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </Badge>
              ))}
            </div>
          )}
        </div>

        <Textarea
          label="Description"
          required
          rows={5}
          placeholder="Describe responsibilities, expectations, timeline, and what learners will gain (plain text, up to 3 full URLs)."
          value={form.description}
          maxLength={4000}
          error={fieldErrors.description}
          hint={`${form.description.length}/4000 characters · No shortened links or application fees.`}
          onChange={(e) => setField('description', e.target.value)}
        />
      </div>
    </Modal>
  );
}
