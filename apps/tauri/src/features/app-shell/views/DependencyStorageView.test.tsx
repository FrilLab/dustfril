import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { exportReport, scanDependencyStorage } from '../../../lib/tauri';
import type { DependencyStorage, InstalledPackage } from '../../../types/dependencyStorage';
import { useReviewScan } from '../hooks/useReviewScan';
import { DependencyStorageView } from './DependencyStorageView';

vi.mock('../../../lib/tauri', () => ({
  cancelOperation: vi.fn(),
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
    expect(screen.getByText(/Use is unknown/)).toBeInTheDocument();
    expect(screen.getByText('npm uninstall --global <name>')).toBeInTheDocument();
    expect(screen.getByText('One lockfile was not read.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /remove|delete|clean/i })).not.toBeInTheDocument();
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
