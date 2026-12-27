import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { suggestDirectories } from '../../../lib/tauri';
import { ALL_WORKSPACES } from '../../../model/workspaces';
import { PathCombobox } from './PathCombobox';

vi.mock('../../../lib/tauri', () => ({ suggestDirectories: vi.fn().mockResolvedValue([]) }));

type Props = Parameters<typeof PathCombobox>[0];

function setup(overrides: Partial<Props> = {}) {
  const props: Props = {
    root: '/Users/me/code/app',
    home: '/Users/me',
    workspaces: ['/Users/me/code/app', '/data/other project'],
    showAll: false,
    allowAll: true,
    busy: false,
    onSelectScope: vi.fn(),
    onOpenPath: vi.fn().mockResolvedValue(undefined),
    onBrowse: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  const view = render(<PathCombobox {...props} />);
  return {
    props,
    field: screen.getByRole('combobox', { name: 'Workspace' }) as HTMLInputElement,
    update: (next: Partial<Props>) => view.rerender(<PathCombobox {...props} {...next} />),
  };
}

const optionNames = () => screen.getAllByRole('option').map((option) => option.textContent);

describe('PathCombobox', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('shows a path below the home folder with a tilde', () => {
    const { field, update } = setup();
    expect(field).toHaveValue('~/code/app');
    expect(field).toHaveAttribute('aria-expanded', 'false');

    update({ root: '/Users/me' });
    expect(field).toHaveValue('~');
    // A sibling that only shares the first letters is not below it.
    update({ root: '/Users/meow' });
    expect(field).toHaveValue('/Users/meow');
  });

  it('goes to the parent folder, and says why when that fails', async () => {
    const { props, update } = setup();
    vi.mocked(props.onOpenPath).mockRejectedValueOnce('Cannot access path');
    const up = screen.getByRole('button', { name: 'Parent folder' });
    fireEvent.click(up);
    expect(props.onOpenPath).toHaveBeenCalledWith('/Users/me/code');
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot access path');

    update({ root: '/' });
    expect(up).toBeDisabled();
    update({ showAll: true });
    expect(up).toBeDisabled();
    update({ busy: true });
    expect(up).toBeDisabled();
  });

  it('opens on focus with separate groups and marks the open folder', () => {
    const { field } = setup();
    act(() => field.focus());

    expect(field).toHaveAttribute('aria-expanded', 'true');
    expect(field).toHaveAttribute('aria-controls', screen.getByRole('listbox').id);
    const saved = within(screen.getByRole('group', { name: 'Saved workspaces' }));
    expect(saved.getAllByRole('option')).toHaveLength(3);
    expect(saved.getByRole('option', { name: /^app/ })).toHaveAttribute('aria-current', 'true');
    expect(
      within(screen.getByRole('group', { name: 'Home folder' })).getByRole('option'),
    ).toHaveTextContent('~/Users/me');
    expect(suggestDirectories).not.toHaveBeenCalled();
  });

  it('selects saved workspaces, all of them, or the home folder', () => {
    const { field, props } = setup();
    const choose = (name: RegExp) => {
      fireEvent.click(field);
      fireEvent.click(screen.getByRole('option', { name }));
    };

    choose(/^other project/);
    expect(props.onSelectScope).toHaveBeenLastCalledWith('/data/other project');
    choose(/^All saved workspaces/);
    expect(props.onSelectScope).toHaveBeenLastCalledWith(ALL_WORKSPACES);
    choose(/^~/);
    expect(props.onOpenPath).toHaveBeenCalledWith('/Users/me');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('offers all workspaces only where they can be shown together', () => {
    const { field } = setup({ allowAll: false });
    fireEvent.click(field);
    expect(screen.queryByRole('option', { name: 'All saved workspaces' })).not.toBeInTheDocument();
  });

  it('is operated with the arrow keys and Enter', () => {
    const { field, props } = setup();

    fireEvent.keyDown(field, { key: 'ArrowDown' });
    expect(field).not.toHaveAttribute('aria-activedescendant');
    fireEvent.keyDown(field, { key: 'ArrowUp' });
    const last = screen.getByRole('option', { name: /^~/ });
    expect(last).toHaveAttribute('aria-selected', 'true');
    expect(field).toHaveAttribute('aria-activedescendant', last.id);
    fireEvent.keyDown(field, { key: 'ArrowDown' });
    fireEvent.keyDown(field, { key: 'ArrowDown' });
    fireEvent.keyDown(field, { key: 'ArrowDown' });
    fireEvent.keyDown(field, { key: 'Enter' });

    expect(props.onSelectScope).toHaveBeenCalledWith('/data/other project');
    expect(props.onOpenPath).not.toHaveBeenCalled();
  });

  it('suggests folders once typing pauses', async () => {
    vi.useFakeTimers();
    vi.mocked(suggestDirectories).mockResolvedValue(['/Users/me/code', '/Users/me/code-old']);
    const { field, props } = setup();

    for (const value of ['~/c', '~/co']) {
      fireEvent.change(field, { target: { value } });
    }
    expect(suggestDirectories).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(200));

    expect(suggestDirectories).toHaveBeenCalledOnce();
    expect(suggestDirectories).toHaveBeenCalledWith('~/co');
    // Saved workspaces stay listed only while they match.
    expect(optionNames()).toEqual(['app~/code/app', 'code~/code', 'code-old~/code-old']);
    fireEvent.click(screen.getByRole('option', { name: /^code-old/ }));
    expect(props.onOpenPath).toHaveBeenCalledWith('/Users/me/code-old');
  });

  it('explains an invalid path until it is edited', async () => {
    const { field } = setup({
      onOpenPath: vi.fn().mockRejectedValue('Path does not exist: /missing'),
    });
    fireEvent.change(field, { target: { value: '/missing' } });
    fireEvent.keyDown(field, { key: 'Enter' });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Path does not exist: /missing');
    expect(field).toHaveValue('/missing');
    expect(field).toBeInvalid();
    expect(field).toHaveAttribute('aria-describedby', alert.id);
    fireEvent.change(field, { target: { value: '/missin' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('restores the open folder on Escape without closing other panels', () => {
    const outside = vi.fn();
    window.addEventListener('keydown', outside);
    const { field, props } = setup();
    fireEvent.change(field, { target: { value: '/else' } });
    fireEvent.keyDown(field, { key: 'Escape' });

    expect(field).toHaveValue('~/code/app');
    expect(outside).not.toHaveBeenCalled();
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(outside).toHaveBeenCalledOnce();
    expect(props.onOpenPath).not.toHaveBeenCalled();
    window.removeEventListener('keydown', outside);
  });

  it('discards the text when the field is left, but not with the window', () => {
    const { field } = setup();
    act(() => field.focus());
    fireEvent.change(field, { target: { value: '/half' } });

    // The field remains the active element when the window loses focus.
    fireEvent.blur(field);
    expect(field).toHaveValue('/half');
    fireEvent.focus(field);
    act(() => field.blur());
    expect(field).toHaveValue('~/code/app');
  });

  it('leaves Enter to an input method that is composing', () => {
    const { field, props } = setup();
    fireEvent.change(field, { target: { value: '~/작업' } });
    fireEvent.keyDown(field, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(field, { key: 'Enter', keyCode: 229 });
    expect(props.onOpenPath).not.toHaveBeenCalled();
  });

  it('names the scope when every workspace is shown together', () => {
    const { field } = setup({ showAll: true });
    expect(field).toHaveValue('');
    expect(field).toHaveAttribute('placeholder', 'All saved workspaces');
  });

  it('cannot be used while an operation runs', async () => {
    const { field, props, update } = setup();
    fireEvent.change(field, { target: { value: '/else' } });
    update({ busy: true });

    expect(field).toBeDisabled();
    expect(field).toHaveValue('~/code/app');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open Folder…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Show folders' })).toBeDisabled();
    update({ busy: false });
    fireEvent.click(screen.getByRole('button', { name: 'Open Folder…' }));
    await waitFor(() => expect(props.onBrowse).toHaveBeenCalledOnce());
  });
});
