import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelOperation, exportReport, scanDependencyStorage } from '../../../lib/tauri';
import type { DependencyStorage, InstalledPackage } from '../../../types/dependencyStorage';
import { useReviewScan } from '../hooks/useReviewScan';
import { SharedDownloads } from '../components/SharedDownloads';
import { DependencyStorageView } from './DependencyStorageView';

vi.mock('../../../lib/tauri', () => ({
  cancelOperation: vi.fn().mockResolvedValue(true),
  exportReport: vi.fn(),
  revealInFileManager: vi.fn(),
  scanDependencyStorage: vi.fn(),
}));

const footprint = {
  logicalBytes: 2048,
  allocatedBytes: 2048,
  exclusiveBytes: null,
  externallyLinkedBytes: 1024,
  files: 1,
  cloudPlaceholders: 0,
  mountsSkipped: 0,
  partial: false,
};

function installed(name: string, overrides: Partial<InstalledPackage> = {}): InstalledPackage {
  return {
    name,
    version: '1.0.0',
    path: `/work/node_modules/${name}`,
    scope: 'transitive',
    inLockfile: true,
    footprint,
    ...overrides,
  };
}

const storage: DependencyStorage = {
  installations: [
    {
      project: 'app',
      path: '/work/node_modules',
      lockfile: {
        state: 'compared',
        detail: { kind: 'PnpmLockYaml', notInLockfile: 1, notInstalled: 3 },
      },
      footprint,
      packageCount: 2,
      externalLinks: 1,
      packages: [
        installed('original', { alias: 'renamed', scope: 'direct', source: 'npm.example' }),
        installed('stale', { inLockfile: false }),
      ],
      omitted: 4,
      omittedBytes: 1024,
      duplicates: [{ name: 'dep', versions: ['1.0.0', '2.0.0'], copies: 3, logicalBytes: 1024 }],
      unidentified: 0,
      partial: false,
    },
  ],
  crates: {
    path: '/home/.cargo/registry',
    crateCount: 1,
    logicalBytes: 4096,
    lockfilesRead: 0,
    notObservedBytes: null,
    crates: [
      {
        name: 'serde',
        version: '1.0.2',
        source: 'crates.io',
        archiveBytes: 1024,
        unpackedBytes: 3072,
        reference: 'unknown',
      },
    ],
    omitted: 0,
    omittedBytes: 0,
  },
  globals: [
    {
      manager: 'npm',
      path: '/lib/node_modules',
      removeCommand: 'npm uninstall --global <name>',
      packages: [installed('typescript', { inLockfile: null, scope: 'direct' })],
    },
  ],
  warnings: ['One lockfile was not read.'],
  cancelled: false,
  elapsedMs: 5,
};

function View() {
  return (
    <DependencyStorageView
      scan={useReviewScan(scanDependencyStorage)}
      workspaces={['/work']}
      busy={false}
    />
  );
}

function Downloads() {
  const scan = useReviewScan(scanDependencyStorage);
  return (
    <>
      <button onClick={() => void scan.scan({ workspaces: [], scope: 'shared' })}>start</button>
      <SharedDownloads scan={scan} />
    </>
  );
}

describe('SharedDownloads', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists crates and global packages one by one without offering removal', async () => {
    vi.mocked(scanDependencyStorage).mockResolvedValue({ ...storage, installations: [] });
    render(<Downloads />);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'start' }));

    expect(await screen.findByText('4.1 KB in 1 crates')).toBeInTheDocument();
    expect(screen.getByText(/Part of the Cargo caches above/)).toBeInTheDocument();
    expect(screen.getByText(/Use is unknown/)).toBeInTheDocument();
    expect(screen.getByText('serde')).toBeInTheDocument();
    expect(screen.getByText('Global npm packages')).toBeInTheDocument();
    expect(screen.getByText('npm uninstall --global <name>')).toBeInTheDocument();
    expect(screen.getByText('typescript')).toBeInTheDocument();
    expect(screen.getByText('One lockfile was not read.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(remove|delete|clean)/i })).not.toBeInTheDocument();
  });

  it('can be stopped, and says when nothing was found', async () => {
    let finish: (value: DependencyStorage) => void = () => undefined;
    vi.mocked(scanDependencyStorage).mockImplementationOnce(
      () => new Promise((resolve) => (finish = resolve)),
    );
    render(<Downloads />);
    fireEvent.click(screen.getByRole('button', { name: 'start' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    expect(cancelOperation).toHaveBeenCalledWith(vi.mocked(scanDependencyStorage).mock.calls[0][1]);
    await act(async () =>
      finish({
        ...storage,
        installations: [],
        globals: [],
        warnings: [],
        crates: { ...storage.crates, crateCount: 0, crates: [] },
        cancelled: true,
      }),
    );
    expect(screen.getByRole('button', { name: 'Partial result' })).toHaveAccessibleDescription(
      /sizes are minimums/,
    );
    expect(screen.getByText('No crates or global packages were found.')).toBeInTheDocument();
  });
});

describe('DependencyStorageView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(scanDependencyStorage).mockResolvedValue(storage);
  });

  it('measures on request and reports without offering removal', async () => {
    render(<View />);
    expect(scanDependencyStorage).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Measure Dependencies' }));

    expect(await screen.findByText(/Compared with pnpm-lock.yaml: 1 installed/)).toBeInTheDocument();
    expect(screen.getByText('Direct · installed as renamed · npm.example')).toBeInTheDocument();
    expect(screen.getByText('Transitive · not in the lockfile')).toBeInTheDocument();
    expect(screen.getByText(/1.0 KB is shared with files outside/)).toBeInTheDocument();
    expect(screen.getByText(/4 smaller packages/)).toBeInTheDocument();
    expect(screen.getByText('1.0.0 · 2.0.0 · 3 copies · 1.0 KB')).toBeInTheDocument();
    // The file to edit is the one beside the folder.
    expect(
      screen.getByRole('button', { name: 'Open package.json /work/package.json' }),
    ).toBeInTheDocument();
    expect(vi.mocked(scanDependencyStorage).mock.calls[0][0]).toEqual({
      workspaces: ['/work'],
      scope: 'projects',
    });
    expect(screen.getByText('One lockfile was not read.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(remove|delete|clean)/i })).not.toBeInTheDocument();
  });

  it('exports full paths only when asked', async () => {
    vi.mocked(exportReport).mockResolvedValue(true);
    render(<View />);
    fireEvent.click(screen.getByRole('button', { name: 'Measure Dependencies' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Export JSON…' }));
    expect(exportReport).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(exportReport).toHaveBeenLastCalledWith('dustfril-dependencies.json', storage, false);

    fireEvent.click(screen.getByRole('button', { name: 'Export JSON…' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include full paths' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(exportReport).toHaveBeenLastCalledWith('dustfril-dependencies.json', storage, true),
    );
  });
});
