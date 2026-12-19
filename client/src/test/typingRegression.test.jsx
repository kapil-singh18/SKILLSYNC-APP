import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TrackerModal } from '../components/applications/TrackerModal';
import { OpportunityFormModal } from '../components/opportunities/OpportunityFormModal';
import { ProjectFormModal } from '../components/projects/ProjectFormModal';
import { TaskDrawer } from '../components/projects/TaskDrawer';
import { Drawer, Input, Modal } from '../components/ui';

const SAMPLE_TEXT = 'SkillSyncTyping'; // 15 chars

function ModalInputHarness() {
  const [val, setVal] = useState('');
  return (
    <Modal open title="Test modal" onClose={() => {}}>
      <Input
        label="Name field"
        value={val}
        onChange={(e) => setVal(e.target.value)}
      />
    </Modal>
  );
}

function DrawerInputHarness() {
  const [val, setVal] = useState('');
  return (
    <Drawer open title="Test drawer" onClose={() => {}}>
      <Input
        label="Notes field"
        value={val}
        onChange={(e) => setVal(e.target.value)}
      />
    </Drawer>
  );
}

describe('Typing Bug Regression Suite', () => {
  it('keeps focus and full 15-char value when typing in Modal with inline onClose', async () => {
    const user = userEvent.setup();
    render(<ModalInputHarness />);

    const input = screen.getByLabelText('Name field');
    await user.click(input);
    await user.type(input, SAMPLE_TEXT);

    expect(input.value).toBe(SAMPLE_TEXT);
    expect(document.activeElement).toBe(input);
  });

  it('keeps focus and full 15-char value when typing in Drawer with inline onClose', async () => {
    const user = userEvent.setup();
    render(<DrawerInputHarness />);

    const input = screen.getByLabelText('Notes field');
    await user.click(input);
    await user.type(input, SAMPLE_TEXT);

    expect(input.value).toBe(SAMPLE_TEXT);
    expect(document.activeElement).toBe(input);
  });

  it('keeps focus across TaskDrawer task.version updates while typing', async () => {
    const user = userEvent.setup();
    const baseTask = {
      id: 'task-1',
      title: '',
      description: '',
      column: 'todo',
      priority: 'medium',
      version: 1,
    };
    const project = { id: 'proj-1', status: 'active', members: [] };

    const { rerender } = render(
      <TaskDrawer
        open
        task={baseTask}
        project={project}
        onClose={() => {}}
        onSave={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    const titleInput = screen.getByLabelText('Title');
    await user.click(titleInput);
    await user.type(titleInput, SAMPLE_TEXT.slice(0, 7));

    rerender(
      <TaskDrawer
        open
        task={{ ...baseTask, version: 2 }}
        project={project}
        onClose={() => {}}
        onSave={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    await user.type(titleInput, SAMPLE_TEXT.slice(7));
    expect(titleInput.value).toBe(SAMPLE_TEXT);
    expect(document.activeElement).toBe(titleInput);
  });

  it('keeps focus across ProjectFormModal initialProject.version updates while typing', async () => {
    const user = userEvent.setup();
    const baseProject = {
      id: 'proj-1',
      title: '',
      description: '',
      visibility: 'private',
      maxMembers: 8,
      memberCount: 2,
      lookingFor: [],
      version: 1,
    };

    const { rerender } = render(
      <ProjectFormModal
        open
        mode="edit"
        initialProject={baseProject}
        onClose={() => {}}
        onSubmit={vi.fn()}
      />,
    );

    const titleInput = screen.getByLabelText('Project title');
    await user.click(titleInput);
    await user.type(titleInput, SAMPLE_TEXT.slice(0, 6));

    rerender(
      <ProjectFormModal
        open
        mode="edit"
        initialProject={{ ...baseProject, version: 2 }}
        onClose={() => {}}
        onSubmit={vi.fn()}
      />,
    );

    await user.type(titleInput, SAMPLE_TEXT.slice(6));
    expect(titleInput.value).toBe(SAMPLE_TEXT);
    expect(document.activeElement).toBe(titleInput);
  });

  it('keeps focus across OpportunityFormModal initialData.version updates while typing', async () => {
    const user = userEvent.setup();
    const baseOpp = {
      id: 'opp-1',
      title: '',
      organization: '',
      type: 'internship',
      workMode: 'remote',
      experienceLevel: 'entry',
      openings: 1,
      description: '',
      version: 1,
    };

    const { rerender } = render(
      <OpportunityFormModal
        open
        mode="edit"
        initialData={baseOpp}
        onClose={() => {}}
        onSubmit={vi.fn()}
      />,
    );

    const titleInput = screen.getByLabelText('Title');
    await user.click(titleInput);
    await user.type(titleInput, SAMPLE_TEXT.slice(0, 8));

    rerender(
      <OpportunityFormModal
        open
        mode="edit"
        initialData={{ ...baseOpp, version: 2 }}
        onClose={() => {}}
        onSubmit={vi.fn()}
      />,
    );

    await user.type(titleInput, SAMPLE_TEXT.slice(8));
    expect(titleInput.value).toBe(SAMPLE_TEXT);
    expect(document.activeElement).toBe(titleInput);
  });

  it('keeps focus across TrackerModal item.updatedAt updates while typing', async () => {
    const user = userEvent.setup();
    const baseItem = {
      id: 'app-1',
      status: 'saved',
      notes: '',
      job: { title: 'Engineer', company: 'Acme', location: 'Remote' },
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const { rerender } = render(
      <TrackerModal
        open
        mode="edit"
        item={baseItem}
        onClose={() => {}}
        onCreate={vi.fn()}
        onUpdate={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    const notesInput = screen.getByLabelText('Notes');
    await user.click(notesInput);
    await user.type(notesInput, SAMPLE_TEXT.slice(0, 5));

    rerender(
      <TrackerModal
        open
        mode="edit"
        item={{ ...baseItem, updatedAt: '2026-01-01T00:05:00.000Z' }}
        onClose={() => {}}
        onCreate={vi.fn()}
        onUpdate={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    await user.type(notesInput, SAMPLE_TEXT.slice(5));
    expect(notesInput.value).toBe(SAMPLE_TEXT);
    expect(document.activeElement).toBe(notesInput);
  });
});
