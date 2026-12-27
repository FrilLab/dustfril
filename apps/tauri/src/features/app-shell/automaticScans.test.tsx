import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as tauri from '../../lib/tauri';
import { reviewCandidate, reviewPlan } from '../../test/review';
import type { DependencyStorage } from '../../types/dependencyStorage';
import type { Review } from '../../types/review';
import { AppShell } from './AppShell';

vi.mock('../../lib/tauri');

const crates = reviewCandidate({
  id: 'item-1',
  provider: 'developerCaches',
  owner: 'Cargo',
  name: 'Downloaded crates',
  path: '/home/.cargo/registry/cache',
  category: 'cache',
  selectedByDefault: false,
});
const review = (id: string, candidates: Review['candidates'] = []): Review => ({
  id,
  scope: '/home',
  candidates,
  warnings: [],
});
const downloads = (bytes: number): DependencyStorage => ({
  installations: [],
  crates: {
    path: '/home/.cargo/registry',
    crateCount: 1,
    logicalBytes: bytes,
    lockfilesRead: 1,
    notObservedBytes: 0,
    crates: [],
    omitted: 0,
    omittedBytes: 0,
  },
  globals: [],
  warnings: [],
  cancelled: false,
  elapsedMs: 1,
});

const requests = (scan: typeof tauri.reviewDeveloperCaches | typeof tauri.scanDependencyStorage) =>
  vi.mocked(scan).mock.calls.map(([request]) => request);
const open = (page: RegExp) => fireEvent.click(screen.getByRole('button', { name: page }));
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));

function save(...workspaces: string[]) {
  vi.mocked(tauri.loadPreferences).mockResolvedValue({
    workspaces: workspaces.map((path) => ({ path })),
    exclusions: [],
    kept: [],
    thresholds: [],
  } as Awaited<ReturnType<typeof tauri.loadPreferences>>);
}

async function start() {
  render(<AppShell />);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Check everything' })).toBeEnabled(),
  );
}

describe('scans that start on their own', () => {
  beforeEach(() => {
    save('/work');
    vi.mocked(tauri.defaultRoot).mockResolvedValue('/home');
    vi.mocked(tauri.suggestDirectories).mockResolvedValue([]);
    vi.mocked(tauri.loadActivityHistory).mockResolvedValue([]);
    vi.mocked(tauri.loadVolumes).mockResolvedValue([]);
    vi.mocked(tauri.loadDiskLayout).mockResolvedValue(null);
    vi.mocked(tauri.refreshStorageVolume).mockResolvedValue({
      totalBytes: 10,
      usedBytes: 5,
      availableBytes: 5,
    });
    vi.mocked(tauri.listFolder).mockImplementation(async (path) => ({
      path,
      parent: '/',
      entries: [],
      unreadable: 0,
    }));
    vi.mocked(tauri.measureFolder).mockImplementation(() => new Promise(() => undefined));
    vi.mocked(tauri.summarizeCleanup).mockResolvedValue({ groups: [] });
    vi.mocked(tauri.cancelOperation).mockResolvedValue(true);
    vi.mocked(tauri.continueReview).mockResolvedValue(null);
    vi.mocked(tauri.reviewDeveloperCaches).mockResolvedValue(review('caches', [crates]));
    vi.mocked(tauri.scanDependencyStorage).mockResolvedValue(downloads(2000));
    vi.mocked(tauri.reviewLeftovers).mockResolvedValue({
      supported: true,
      review: review('leftovers'),
      unreadable: [],
    });
  });
  afterEach(() => {
    // What stops on unmounting still needs its answers.
    cleanup();
    vi.resetAllMocks();
  });

  it('reads each global page once, when it is first shown, and selects nothing', async () => {
    await start();
    expect(tauri.reviewDeveloperCaches).not.toHaveBeenCalled();

    open(/^Cleanup/);
    expect(
      await screen.findByRole('checkbox', { name: 'Select Cargo Downloaded crates' }),
    ).not.toBeChecked();
    expect(await screen.findByText('2.0 KB in 1 crates')).toBeInTheDocument();
    expect(tauri.reviewLeftovers).not.toHaveBeenCalled();
    tab('Leftovers');
    expect(await screen.findByText('No leftovers were found')).toBeInTheDocument();

    open(/^History/);
    open(/^Cleanup/);
    tab('Caches');
    expect(screen.getByText('2.0 KB in 1 crates')).toBeInTheDocument();
    expect(requests(tauri.reviewDeveloperCaches)).toEqual([{ workspaces: [], scope: 'shared' }]);
    expect(requests(tauri.scanDependencyStorage)).toEqual([
      { workspaces: ['/work'], scope: 'shared' },
    ]);
    expect(tauri.reviewLeftovers).toHaveBeenCalledOnce();
  });

  it('does not repeat a failed scan, and offers it instead', async () => {
    vi.mocked(tauri.reviewDeveloperCaches).mockRejectedValueOnce('caches are unavailable');
    await start();
    open(/^Cleanup/);
    expect(await screen.findByText('caches are unavailable')).toBeInTheDocument();
    open(/^History/);
    open(/^Cleanup/);
    expect(tauri.reviewDeveloperCaches).toHaveBeenCalledOnce();
    expect(tauri.scanDependencyStorage).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Scan Caches' }));
    expect(
      await screen.findByRole('checkbox', { name: 'Select Cargo Downloaded crates' }),
    ).toBeInTheDocument();
  });

  it('tries the crates again with the caches after they could not be read', async () => {
    vi.mocked(tauri.scanDependencyStorage).mockRejectedValueOnce('crates are unavailable');
    await start();
    open(/^Cleanup/);
    expect(await screen.findByText('crates are unavailable')).toBeInTheDocument();
    expect(tauri.scanDependencyStorage).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole('button', { name: 'Scan again' }));
    expect(await screen.findByText('2.0 KB in 1 crates')).toBeInTheDocument();
    expect(screen.queryByText('crates are unavailable')).not.toBeInTheDocument();
    expect(tauri.scanDependencyStorage).toHaveBeenCalledTimes(2);
  });

  it('waits for a running analysis and says so', async () => {
    let finish: (reason: string) => void = () => undefined;
    vi.mocked(tauri.analyzeWorkspace).mockImplementation(
      () => new Promise((_, reject) => (finish = reject)),
    );
    await start();
    open(/^Workspace/);
    open(/^Analyze Workspace/);
    await waitFor(() => expect(tauri.analyzeWorkspace).toHaveBeenCalled());
    open(/^Cleanup/);
    expect(
      screen.getByText('This starts when the running work is finished.'),
    ).toBeInTheDocument();
    expect(tauri.reviewDeveloperCaches).not.toHaveBeenCalled();

    await act(async () => finish('it failed'));
    await waitFor(() => expect(tauri.reviewDeveloperCaches).toHaveBeenCalledOnce());
    expect(
      screen.queryByText('This starts when the running work is finished.'),
    ).not.toBeInTheDocument();
  });

  it('measures the crates again after a cleanup removed some, and nothing else', async () => {
    vi.mocked(tauri.prepareCleanup).mockResolvedValue(
      reviewPlan({ items: [{ candidate: crates, useState: { state: 'notObserved' } }] }),
    );
    vi.mocked(tauri.executeCleanup).mockResolvedValue({
      deletedPaths: [crates.path],
      failedPaths: [],
      freedSizeBytes: 0,
      trashedSizeBytes: 4096,
    });
    await start();
    open(/^Cleanup/);
    expect(await screen.findByText('2.0 KB in 1 crates')).toBeInTheDocument();
    vi.mocked(tauri.scanDependencyStorage).mockResolvedValue(downloads(1000));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Cargo Downloaded crates' }));
    fireEvent.click(screen.getByRole('button', { name: 'Review cleanup' }));
    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Move to Trash' });
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);

    expect(await screen.findByText('1.0 KB in 1 crates')).toBeInTheDocument();
    expect(tauri.scanDependencyStorage).toHaveBeenCalledTimes(2);
    expect(tauri.reviewDeveloperCaches).toHaveBeenCalledOnce();
  });

  it('reads a saved home folder only when asked', async () => {
    save('/home');
    await start();
    open(/^Cleanup/);
    expect(await screen.findByText('2.0 KB in 1 crates')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Scan again' }));
    await waitFor(() => expect(tauri.scanDependencyStorage).toHaveBeenCalledTimes(2));
    expect(requests(tauri.scanDependencyStorage)).toEqual([
      { workspaces: [], scope: 'shared' },
      { workspaces: ['/home'], scope: 'shared' },
    ]);
  });

  it('measures the projects of the open folder on request, and forgets them with it', async () => {
    vi.mocked(tauri.resolveWorkspacePath).mockImplementation(async (path) => path);
    vi.mocked(tauri.reviewDeveloperCaches).mockResolvedValue(
      review('projects', [{ ...crates, owner: 'web', name: 'Next.js build cache' }]),
    );
    await start();
    open(/^Workspace/);
    tab('Dependencies & Caches');
    fireEvent.click(screen.getByRole('button', { name: 'Project Caches' }));
    expect(tauri.reviewDeveloperCaches).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Scan Project Caches' }));
    expect(
      await screen.findByRole('checkbox', { name: 'Select web Next.js build cache' }),
    ).toBeInTheDocument();
    expect(requests(tauri.reviewDeveloperCaches)).toEqual([
      { workspaces: ['/work'], scope: 'projects' },
    ]);

    const folder = screen.getByRole('combobox', { name: 'Workspace' });
    fireEvent.focus(folder);
    fireEvent.change(folder, { target: { value: '/other' } });
    fireEvent.keyDown(folder, { key: 'Enter' });
    await waitFor(() =>
      expect(
        screen.queryByRole('checkbox', { name: 'Select web Next.js build cache' }),
      ).not.toBeInTheDocument(),
    );
  });
});
