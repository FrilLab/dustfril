import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Preferences } from '../../../types/workspaces';
import type { FolderSize } from '../hooks/useFolderSize';
import { SavedWorkspaces } from './ScopePanel';

const lastScan = { finishedMs: Date.UTC(2026, 8, 1), artifacts: 2, logicalBytes: 1000 ** 3 };

function renderPanel(
  workspaces: Preferences['workspaces'],
  sizeOf: (path: string) => FolderSize = () => ({ state: 'unknown' }),
) {
  const props = {
    preferences: { workspaces, exclusions: [], kept: ['/work/kept'], thresholds: [] },
    busy: false,
    sizeOf,
    onOpenWorkspace: vi.fn(),
    onAddFolder: vi.fn(),
    onChange: vi.fn(),
  };
  render(<SavedWorkspaces {...props} />);
  return props;
}

describe('SavedWorkspaces', () => {
  it('opens and removes a saved workspace', () => {
    const props = renderPanel([{ path: '/work/api' }]);

    fireEvent.click(screen.getByRole('button', { name: 'api' }));
    expect(props.onOpenWorkspace).toHaveBeenCalledWith('/work/api');
    fireEvent.click(screen.getByRole('button', { name: 'Remove /work/api from saved workspaces' }));
    expect(props.onChange).toHaveBeenCalledWith({ type: 'removeWorkspace', path: '/work/api' });
    fireEvent.click(screen.getByRole('button', { name: 'Add folder' }));
    expect(props.onAddFolder).toHaveBeenCalledWith('addWorkspace');
  });

  it('explains itself only on request when nothing is saved', () => {
    renderPanel([]);

    const text = 'Add the folders that hold your projects to scan them together.';
    expect(screen.getByRole('button', { name: 'Add folder' })).toBeEnabled();
    expect(screen.queryByText(text)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: text }));
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('tells folders with the same name apart and says when a size is partial', () => {
    renderPanel(
      [{ path: '/work/one/app' }, { path: 'C:\\two\\app' }],
      (path) => ({ state: 'known', bytes: 1000 ** 3, atLeast: path !== '/work/one/app' }),
    );

    expect(screen.getByRole('button', { name: 'one/app' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'two/app' })).toBeInTheDocument();
    expect(screen.getByText('1.0 GB')).toBeInTheDocument();
    expect(screen.getByText('1.0 GB or more')).toBeInTheDocument();
  });

  it('never shows the size of the artifacts as the size of the folder', () => {
    renderPanel([{ path: '/work/api', lastScan: { ...lastScan, partial: false } }]);

    expect(screen.queryByText(/GB|Never scanned|Not measured/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'api' }).title).toMatch(/Artifacts: 2, 1.0 GB/);
  });
});
