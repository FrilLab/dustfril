import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  exploreFolder,
  listExploredFolder,
  revealInFileManager,
  searchExplored,
} from '../../../lib/tauri';
import { trail } from '../../../model/explorer';
import type { Exploration, ExplorerEntry, ExplorerListing } from '../../../types/explorer';
import { useExplorer } from '../hooks/useExplorer';
import { ExplorerView } from './ExplorerView';

vi.mock('../../../lib/tauri', () => ({
  cancelOperation: vi.fn(),
  chooseWorkspaceFolder: vi.fn(),
  exploreFolder: vi.fn(),
  listExploredFolder: vi.fn(),
  revealInFileManager: vi.fn(),
  searchExplored: vi.fn(),
}));

function entry(path: string, overrides: Partial<ExplorerEntry> = {}): ExplorerEntry {
  return {
    name: path.split('/').pop() ?? path,
    path,
    kind: 'directory',
    logicalBytes: 4096,
    allocatedBytes: 4096,
    files: 2,
    modifiedMs: 0,
    canOpen: true,
    ...overrides,
  };
}

const exploration: Exploration = {
  id: 'tree-1',
  root: entry('/work'),
  gaps: { unreadable: 3, unreadableSamples: [], otherVolumes: 0, inCloud: 0, excluded: 0 },
  cancelled: false,
  elapsedMs: 5,
};
const listings: Record<string, ExplorerListing> = {
  '/work': {
    folder: entry('/work'),
    entries: [entry('/work/app'), entry('/work/a.dmg', { kind: 'file', canOpen: false })],
    omitted: 0,
    omittedBytes: 0,
  },
  '/work/app': {
    folder: entry('/work/app'),
    entries: [entry('/work/app/target', { label: 'projectArtifact' })],
    omitted: 12,
    omittedBytes: 2048,
  },
};

const onReviewRelated = vi.fn();

function View() {
  return (
    <ExplorerView
      explorer={useExplorer()}
      folders={['/work']}
      busy={false}
      onReviewRelated={onReviewRelated}
    />
  );
}

describe('ExplorerView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(exploreFolder).mockResolvedValue(exploration);
    vi.mocked(listExploredFolder).mockImplementation((_id, path) =>
      Promise.resolve(listings[path]),
    );
  });

  it('hands files and folders over to the review of related files', async () => {
    render(<View />);
    fireEvent.click(screen.getByRole('button', { name: /work/ }));
    for (const path of ['/work/app', '/work/a.dmg']) {
      fireEvent.click(await screen.findByRole('button', { name: `Review related files ${path}` }));
      expect(onReviewRelated).toHaveBeenLastCalledWith(path);
    }
  });

  it('explores only on request, opens folders, and reports gaps', async () => {
    render(<View />);
    expect(exploreFolder).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /work/ }));

    fireEvent.click(await screen.findByRole('button', { name: 'Open app' }));
    expect(await screen.findByText('Project artifact')).toBeInTheDocument();
    expect(screen.getByText('3 items could not be read.')).toBeInTheDocument();
    expect(screen.getByText(/12 smaller items take up 2.0 KB/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'work' }));
    expect(await screen.findByText('a.dmg')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open a.dmg' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show in file manager /work/a.dmg' }));
    expect(revealInFileManager).toHaveBeenCalledWith('/work/a.dmg');
  });

  it('searches installers with the chosen conditions', async () => {
    vi.mocked(searchExplored).mockResolvedValue([
      entry('/work/old/tool.dmg', { kind: 'file', canOpen: false, label: 'installer' }),
    ]);
    render(<View />);
    fireEvent.click(screen.getByRole('button', { name: /work/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Installers and archives' }));

    expect(await screen.findByText('tool.dmg')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Unchanged for' }), {
      target: { value: '365' },
    });
    await waitFor(() =>
      expect(searchExplored).toHaveBeenLastCalledWith('tree-1', {
        filter: 'installers',
        text: '',
        minimumBytes: 0,
        unchangedForDays: 365,
      }),
    );
  });

  it('opens a folder from the search results, however late it is listed', async () => {
    vi.mocked(searchExplored).mockResolvedValue([entry('/work/app')]);
    render(<View />);
    fireEvent.click(screen.getByRole('button', { name: /work/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Project artifacts' }));
    await screen.findByRole('list', { name: 'Matches' });
    let answer = (_: ExplorerListing) => {};
    vi.mocked(listExploredFolder).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open app' }));
    await screen.findByRole('list', { name: 'Folder contents' });
    await act(async () => answer(listings['/work/app']));

    expect(screen.getByText('Project artifact')).toBeInTheDocument();
    expect(screen.getByText(/12 smaller items/)).toBeInTheDocument();
  });

  it('looks for files and folders when another page asks for a name', async () => {
    function Asked() {
      const explorer = useExplorer();
      const [open, setOpen] = useState(false);
      return open ? (
        <ExplorerView explorer={explorer} folders={['/work']} busy={false} />
      ) : (
        <button
          onClick={() => {
            explorer.setInitialSearch('MyApp');
            setOpen(true);
          }}
        >
          ask
        </button>
      );
    }
    vi.mocked(searchExplored).mockResolvedValue([entry('/work/MyApp')]);
    render(<Asked />);
    fireEvent.click(screen.getByText('ask'));
    fireEvent.click(screen.getByRole('button', { name: /work/ }));

    expect(await screen.findByRole('button', { name: 'Open MyApp' })).toBeInTheDocument();
    expect(vi.mocked(searchExplored).mock.calls[0][1]).toMatchObject({
      filter: 'all',
      text: 'MyApp',
    });
  });

  it('builds the folder trail from the explored root', () => {
    expect(trail('/', '/Users/me')).toEqual(['/', '/Users', '/Users/me']);
    expect(trail('/work', '/work')).toEqual(['/work']);
  });
});
