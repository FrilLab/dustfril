import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  chooseWorkspaceFolder,
  inspectDocker,
  listOldFiles,
  listToolStores,
} from '../../../lib/tauri';
import type { DockerReport } from '../../../types/inventory';
import { useReviewScan } from '../hooks/useReviewScan';
import { DockerView, OldFilesView, ToolStoresView } from './InventoryViews';

vi.mock('../../../lib/tauri', () => ({
  cancelOperation: vi.fn(),
  chooseWorkspaceFolder: vi.fn(),
  exportReport: vi.fn(),
  inspectDocker: vi.fn(),
  listOldFiles: vi.fn(),
  listToolStores: vi.fn(),
  openWebPage: vi.fn(),
  revealInFileManager: vi.fn(),
}));

const footprint = {
  logicalBytes: 4096,
  allocatedBytes: 2048,
  exclusiveBytes: null,
  externallyLinkedBytes: 0,
  files: 1,
  cloudPlaceholders: 0,
  mountsSkipped: 0,
  partial: false,
};

const docker: DockerReport = {
  contexts: [
    { name: 'desktop', current: true, local: true },
    { name: 'colima', current: false, local: true },
    { name: 'server', current: false, local: false },
  ],
  usage: {
    context: 'desktop',
    totals: [{ kind: 'volume', count: 1, active: 0, bytes: 3000, reclaimableBytes: 3000 }],
    items: [
      { kind: 'volume', name: 'db-data', bytes: 3000, sharedBytes: null, inUse: false, detail: '' },
    ],
    omitted: 0,
  },
  problem: null,
  disks: [{ name: 'Docker Desktop', path: '/vms', footprint }],
  commands: [{ command: 'docker --context desktop image prune', effect: 'Removes images.' }],
};

function Docker() {
  return <DockerView scan={useReviewScan(inspectDocker)} busy={false} />;
}

function Stores() {
  return <ToolStoresView scan={useReviewScan(listToolStores)} busy={false} />;
}

function Files({ workspaces }: { workspaces: string[] }) {
  return (
    <OldFilesView scan={useReviewScan(listOldFiles)} workspaces={workspaces} busy={false} />
  );
}

function expectNoRemoval() {
  expect(
    screen.queryByRole('button', { name: /^(remove|delete|clean|move|prune)/i }),
  ).not.toBeInTheDocument();
}

describe('inventories', () => {
  beforeEach(() => vi.clearAllMocks());

  it('separates usage inside Docker from the disk on this Mac', async () => {
    vi.mocked(inspectDocker).mockResolvedValue(docker);
    render(<Docker />);
    expect(inspectDocker).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Measure Docker' }));

    expect(await screen.findByText('db-data')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'On this Mac' })).toHaveTextContent('2.0 KB');
    expect(screen.getByText('docker --context desktop image prune')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /server/ })).toBeDisabled();
    expectNoRemoval();

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'colima' } });
    fireEvent.click(screen.getByRole('button', { name: 'Scan again' }));
    await waitFor(() =>
      expect(inspectDocker).toHaveBeenLastCalledWith(
        'colima',
        expect.any(String),
        expect.any(Function),
      ),
    );
  });

  it('explains a stopped Docker and still shows its disk', async () => {
    vi.mocked(inspectDocker).mockResolvedValue({
      ...docker,
      usage: null,
      commands: [],
      problem: 'Docker is not running in this context.',
    });
    render(<Docker />);
    fireEvent.click(screen.getByRole('button', { name: 'Measure Docker' }));
    expect(await screen.findByText('Docker is not running in this context.')).toBeInTheDocument();
    expect(screen.getByText('Docker Desktop')).toBeInTheDocument();
    expect(screen.queryByText('Inside Docker')).not.toBeInTheDocument();
  });

  it('shows how each model is removed with its own tool', async () => {
    vi.mocked(listToolStores).mockResolvedValue({
      stores: [
        {
          tool: 'Ollama',
          path: '/models',
          footprint,
          items: [
            {
              name: 'llama:8b',
              path: '/models/manifest',
              bytes: 4096,
              sharedBytes: 1024,
              modifiedMs: 0,
              detail: 'model',
              remove: { command: 'ollama rm llama:8b', effect: 'Removes the model.' },
            },
          ],
          impact: 'Downloaded again.',
          documentation: 'https://docs.ollama.com/cli',
          notes: [],
        },
      ],
      notFound: ['Playwright: nothing at /x'],
      cancelled: false,
    });
    render(<Stores />);
    fireEvent.click(screen.getByRole('button', { name: 'Measure Models and Browsers' }));
    expect(await screen.findByText('ollama rm llama:8b')).toBeInTheDocument();
    expect(screen.getByText(/1.0 KB shared with other models/)).toBeInTheDocument();
    expect(screen.getByText('Playwright: nothing at /x')).toBeInTheDocument();
    expectNoRemoval();
  });

  it('goes back to the workspaces after another folder was scanned', async () => {
    vi.mocked(chooseWorkspaceFolder).mockResolvedValue('/downloads');
    vi.mocked(listOldFiles).mockResolvedValue({
      repositories: [],
      archives: [],
      archivesOmitted: 0,
      warnings: [],
      cancelled: false,
    });
    render(<Files workspaces={['/work']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose Folder…' }));
    await screen.findByRole('button', { name: 'Scan again' });
    fireEvent.click(screen.getByRole('button', { name: 'Scan Workspaces' }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Scan Workspaces' })).toBeNull(),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Scan again' }));

    await waitFor(() => expect(listOldFiles).toHaveBeenCalledTimes(3));
    expect(vi.mocked(listOldFiles).mock.calls.map(([folders]) => folders)).toEqual([
      ['/downloads'],
      ['/work'],
      ['/work'],
    ]);
  });

  it('lists old files of a chosen folder with what would be lost', async () => {
    vi.mocked(chooseWorkspaceFolder).mockResolvedValue('/downloads');
    vi.mocked(listOldFiles).mockResolvedValue({
      repositories: [
        {
          path: '/downloads/side',
          worktreeOf: '/work/main',
          branch: 'feature',
          footprint: null,
          lastActivityMs: null,
          concerns: ['The folder is gone, but Git still lists the worktree.'],
          remove: { command: 'git worktree prune --dry-run', effect: 'Shows entries.' },
        },
      ],
      archives: [{ path: '/downloads/old.dmg', kind: 'installer', bytes: 4096, modifiedMs: 0 }],
      archivesOmitted: 0,
      warnings: [],
      cancelled: false,
    });
    render(<Files workspaces={[]} />);
    expect(screen.getByRole('button', { name: 'Scan Workspaces' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Choose Folder…' }));

    expect(await screen.findByText('/downloads/old.dmg')).toBeInTheDocument();
    expect(vi.mocked(listOldFiles).mock.calls[0]?.[0]).toEqual(['/downloads']);
    expect(screen.getByText('Folder is gone')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show in file manager /downloads/side' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Scan Workspaces' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Scan again' }));
    await waitFor(() => expect(listOldFiles).toHaveBeenCalledTimes(2));
    expect(vi.mocked(listOldFiles).mock.calls[1]?.[0]).toEqual(['/downloads']);
    await screen.findByText('/downloads/old.dmg');
    expectNoRemoval();
  });
});
