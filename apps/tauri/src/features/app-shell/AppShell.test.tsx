import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from './AppShell';
import {
  analyzeWorkspace,
  cancelOperation,
  changeCleanupAge,
  continueWorkspace,
  changePreferences,
  defaultRoot,
  loadPreferences,
  chooseWorkspaceFolder,
  clearActivityHistory,
  damagedActivityHistory,
  loadDependencyInventory,
  executeCleanup,
  prepareCleanup,
  exploreFolder,
  searchExplored,
  reviewDeveloperCaches,
  reviewLeftovers,
  onFileDrag,
  reviewRelated,
  loadArtifactSnapshotHistory,
  loadActivityHistory,
  refreshStorageVolume,
  resolveWorkspacePath,
  previewVulnerabilityLookup,
  scanVulnerabilities,
  checkEnvironment,
  securityScan,
  suggestDirectories,
  summarizeCleanup,
  scanExecutableIntegrity,
  workflowSecurityScan,
  listFolder,
} from '../../lib/tauri';
import type {
  ArtifactSnapshotHistory,
  IntegrityScanResponse,
  WorkspaceAnalysisResponse,
} from '../../types/workflow';
import type { Review } from '../../types/review';
import type { Preferences, ScanProgress } from '../../types/workspaces';
import { reviewCandidate, reviewPlan } from '../../test/review';

/** Checkboxes of single artifacts, without the one above the list. */
const artifactBox = /for cleanup$/;

vi.mock('../../lib/tauri', () => ({
  continueReview: vi.fn().mockResolvedValue(null),
  continueWorkspace: vi.fn().mockResolvedValue(null),
  openTrash: vi.fn(),
  loadDiagnostics: vi.fn().mockResolvedValue({ version: '0.1.0' }),
  analyzeWorkspace: vi.fn(),
  changeCleanupAge: vi.fn(),
  damagedActivityHistory: vi.fn().mockResolvedValue(null),
  loadDependencyInventory: vi.fn(),
  chooseWorkspaceFolder: vi.fn(),
  defaultRoot: vi.fn().mockResolvedValue('/workspace'),
  resolveWorkspacePath: vi.fn((path: string) => Promise.resolve(path)),
  suggestDirectories: vi.fn().mockResolvedValue([]),
  executeCleanup: vi.fn(),
  prepareCleanup: vi.fn(),
  cancelOperation: vi.fn().mockResolvedValue(true),
  loadPreferences: vi
    .fn()
    .mockResolvedValue({ workspaces: [], exclusions: [], kept: [], thresholds: [] }),
  changePreferences: vi.fn(),
  loadVolumes: vi.fn().mockResolvedValue([]),
  loadDiskLayout: vi.fn().mockResolvedValue(null),
  reviewRelated: vi.fn(),
  reviewLeftovers: vi.fn(),
  summarizeCleanup: vi.fn().mockResolvedValue({ groups: [] }),
  exploreFolder: vi.fn(),
  searchExplored: vi.fn(),
  listExploredFolder: vi.fn().mockRejectedValue('not kept'),
  listInstalledApplications: vi.fn().mockResolvedValue({
    supported: true,
    applications: [],
    unreadable: 0,
    unreadableFolders: [],
  }),
  measureInstalledApplications: vi.fn(),
  onFileDrag: vi.fn().mockResolvedValue(() => undefined),
  scanDependencyStorage: vi.fn(),
  suggestForGoal: vi.fn(),
  exportReport: vi.fn(),
  inspectDocker: vi.fn(),
  checkEnvironment: vi.fn(),
  inspectProject: vi.fn(),
  listToolStores: vi.fn(),
  listOldFiles: vi.fn(),
  listFolder: vi.fn((path: string | null) =>
    Promise.resolve({ path, parent: '/', entries: [], unreadable: 0 }),
  ),
  measureFolder: vi.fn().mockResolvedValue({ cancelled: false, footprint: {} }),
  listAnalyzers: vi.fn().mockResolvedValue([]),
  reviewDeveloperCaches: vi
    .fn()
    .mockResolvedValue({ id: 'caches', scope: '/', candidates: [], warnings: [] }),
  loadArtifactSnapshotHistory: vi.fn().mockResolvedValue({
    entries: [],
    retainedSnapshotCount: 0,
    retentionLimit: 32,
  }),
  refreshStorageVolume: vi.fn().mockResolvedValue({
    totalBytes: 100 * 1000 ** 3,
    usedBytes: 88 * 1000 ** 3,
    availableBytes: 12 * 1000 ** 3,
  }),
  workflowSecurityScan: vi.fn(),
  loadActivityHistory: vi.fn().mockResolvedValue([]),
  clearActivityHistory: vi.fn().mockResolvedValue(undefined),
  securityScan: vi.fn(),
  previewVulnerabilityLookup: vi.fn(),
  scanVulnerabilities: vi.fn(),
  scanExecutableIntegrity: vi.fn(),
}));

const analyzedArtifact = {
  path: '/workspace/dustfril/target',
  ecosystem: 'Rust' as const,
  project: {
    root: '/workspace/dustfril',
    displayName: 'dustfril',
    ecosystem: 'Rust' as const,
  },
  sizeBytes: 11 * 1000 ** 3,
  lastModifiedMs: Date.UTC(2026, 8, 1),
  ageDays: 30,
  recommendation: 'Keep' as const,
};

const analyzedNodeArtifact = {
  ...analyzedArtifact,
  path: '/workspace/dustfril/node_modules',
  ecosystem: 'Node' as const,
  project: {
    ...analyzedArtifact.project,
    ecosystem: 'Node' as const,
  },
  sizeBytes: 7 * 1000 ** 3,
  recommendation: 'SafeToClean' as const,
};

const historyEntry = {
  id: 'scan-1',
  timestampMs: Date.UTC(2026, 8, 3, 4, 5),
  kind: 'Scan' as const,
  result: {
    success: true,
    details: { path: '/workspace', artifacts: 1, size: 1024 },
  },
};

function saved(...paths: string[]): Preferences {
  return {
    workspaces: paths.map((path) => ({ path })),
    exclusions: [],
    kept: [],
    thresholds: [],
  };
}

const emptyAnalysis: WorkspaceAnalysisResponse = {
  analysis: { artifacts: [], totalSizeBytes: 0 },
  cleanupPlan: { reviewId: 'review-1', candidates: [], reclaimableSizeBytes: 0 },
  storageSummary: { status: 'unavailable', reason: 'not needed' },
};

/** The app knows its folder, so work can start. */
const untilReady = () =>
  waitFor(() => expect(screen.getByRole('button', { name: /^Check everything/ })).toBeEnabled());

/** Analyzes from the Workspace page and comes back. */
function analyzeFromOverview(action = 'Analyze Workspace') {
  // The checks of the Overview can name the workspace too.
  const pages = within(screen.getByRole('navigation'));
  fireEvent.click(pages.getByRole('button', { name: /^Workspace/ }));
  fireEvent.click(screen.getByRole('button', { name: action }));
  fireEvent.click(pages.getByRole('button', { name: /^Overview/ }));
}

describe('AppShell navigation and workflows', () => {
  afterEach(() => vi.clearAllMocks());

  it('runs the GitHub Actions scan only after an explicit click', async () => {
    vi.mocked(workflowSecurityScan).mockResolvedValue({
      workflows: [],
      findings: [],
      notices: [],
    });

    render(<AppShell />);
    await untilReady();
    fireEvent.click(screen.getByRole('button', { name: 'Security' }));
    fireEvent.click(screen.getByRole('tab', { name: 'GitHub Actions' }));

    expect(workflowSecurityScan).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Analyze Workspace' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Scan Workflows' }));

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'No workflow files found' })).toBeInTheDocument(),
    );
    expect(workflowSecurityScan).toHaveBeenCalledWith(
      { root: '/workspace', ecosystems: [] },
      expect.any(String),
    );
    expect(loadActivityHistory).toHaveBeenCalledOnce();
  });

  it('moves the open folder when a folder in the workspace is clicked', async () => {
    vi.mocked(listFolder).mockResolvedValueOnce({
      path: '/workspace',
      parent: '/',
      entries: [
        {
          name: 'web',
          path: '/workspace/web',
          kind: 'directory',
          hidden: false,
          modifiedMs: null,
          sizeBytes: null,
        },
      ],
      unreadable: 0,
    });
    render(<AppShell />);
    await untilReady();
    fireEvent.click(screen.getByRole('button', { name: 'Workspace' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open web' }));

    await waitFor(() => expect(listFolder).toHaveBeenLastCalledWith('/workspace/web'));
    expect(screen.getByRole('combobox', { name: 'Workspace' })).toHaveValue('~/web');
    expect(analyzeWorkspace).not.toHaveBeenCalled();
  });

  it('shows volume capacity on launch without scanning', async () => {
    render(<AppShell />);

    expect(await screen.findByText('88 GB used of 100 GB')).toBeInTheDocument();
    expect(screen.getByText('Available 12 GB')).toBeInTheDocument();
    expect(refreshStorageVolume).toHaveBeenCalledWith('/workspace');
    expect(analyzeWorkspace).not.toHaveBeenCalled();
  });

  it.each([
    'Overview',
    'Workspace',
    'Cleanup',
    'Security',
    'History',
    'Settings',
  ])('navigates to %s without starting workspace analysis', async (title) => {
    render(<AppShell />);
    await untilReady();

    const navButton = screen.getByRole('button', { name: new RegExp(`^${title}`) });
    fireEvent.click(navButton);

    expect(navButton).toHaveAttribute('aria-current', 'page');
    if (title === 'Cleanup') {
      // Its first page only reads, so it starts without another click.
      expect(vi.mocked(reviewDeveloperCaches).mock.calls.map(([request]) => request)).toEqual([
        { workspaces: [], scope: 'shared' },
      ]);
      expect(screen.getByRole('heading', { name: 'Developer caches' })).toBeInTheDocument();
    } else {
      expect(reviewDeveloperCaches).not.toHaveBeenCalled();
    }
    expect(reviewLeftovers).not.toHaveBeenCalled();
    expect(analyzeWorkspace).not.toHaveBeenCalled();
  });

  it('goes to a folder of the path at the bottom from any page', async () => {
    vi.mocked(resolveWorkspacePath).mockImplementation(async (path) => path);
    vi.mocked(defaultRoot).mockResolvedValueOnce('/Users/me/code/project');
    render(<AppShell />);
    await untilReady();
    const step = (name: string) =>
      within(screen.getByRole('contentinfo')).getByRole('button', { name });
    const root = () => screen.getByRole('combobox', { name: 'Workspace' });
    const folderTab = { name: 'Folder view', selected: true };
    fireEvent.click(screen.getByRole('button', { name: /^Security/ }));

    // A folder that is gone changes nothing, and says why.
    vi.mocked(resolveWorkspacePath).mockRejectedValueOnce('Path is not a directory: /Users/me');
    fireEvent.click(step('me'));
    expect(await screen.findByText(/not a directory/)).toBeInTheDocument();
    expect(screen.queryByRole('tab', folderTab)).toBeNull();

    fireEvent.click(step('code'));
    expect(await screen.findByRole('tab', folderTab)).toBeInTheDocument();
    expect(resolveWorkspacePath).toHaveBeenLastCalledWith('/Users/me/code');
    expect(root()).toHaveValue('/Users/me/code');

    // The open folder itself leads to its folder view.
    fireEvent.click(screen.getByRole('button', { name: /^Security/ }));
    fireEvent.click(step('code'));
    expect(await screen.findByRole('tab', folderTab)).toBeInTheDocument();
  });

  it('opens the related files of an item in the folder view', async () => {
    const root = {
      name: 'workspace',
      path: '/workspace',
      kind: 'directory' as const,
      logicalBytes: 1,
      allocatedBytes: 1,
      files: 1,
      modifiedMs: 0,
      canOpen: true,
    };
    const entry = { ...root, name: 'old', path: '/workspace/old' };
    vi.mocked(exploreFolder).mockResolvedValue({
      id: 'tree',
      root,
      gaps: { unreadable: 0, unreadableSamples: [], otherVolumes: 0, inCloud: 0, excluded: 0 },
      cancelled: false,
      elapsedMs: 1,
    });
    vi.mocked(searchExplored).mockResolvedValue([entry]);
    vi.mocked(reviewRelated).mockResolvedValue({
      id: 'related',
      scope: entry.path,
      warnings: [],
      target: {
        kind: 'ordinaryDirectory',
        name: 'old',
        path: entry.path,
        detail: 'Nothing outside it is listed.',
        candidateId: 'item-0',
      },
      candidates: [
        reviewCandidate({ path: entry.path, category: 'primary', selectedByDefault: false }),
      ],
    });

    render(<AppShell />);
    await untilReady();
    fireEvent.click(screen.getByRole('button', { name: /^Workspace/ }));
    fireEvent.click(screen.getByRole('tab', { name: 'Largest files' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Review related files /workspace/old' }),
    );

    expect(
      await screen.findByRole('button', { name: 'Nothing outside it is listed.' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Related Files' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('checkbox', { name: 'Select app target' })).not.toBeChecked();
    expect(reviewRelated).toHaveBeenCalledWith(
      '/workspace/old',
      expect.any(String),
      expect.any(Function),
    );
  });

  it('reads a folder on while another page is open, with a way to stop it', async () => {
    vi.mocked(exploreFolder).mockReturnValue(new Promise(() => {}));
    render(<AppShell />);
    await untilReady();
    fireEvent.click(screen.getByRole('button', { name: /^Workspace/ }));
    expect(screen.getByRole('tab', { name: 'Folder view' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(exploreFolder).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab', { name: 'Largest files' }));
    expect(exploreFolder).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /^Settings/ }));
    expect(screen.getByText('Reading the folder…')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(cancelOperation).toHaveBeenCalledWith(vi.mocked(exploreFolder).mock.calls[0][1]);

    // The page comes back as it was left.
    fireEvent.click(screen.getByRole('button', { name: /^Workspace/ }));
    expect(screen.getByRole('tab', { name: 'Largest files' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(exploreFolder).toHaveBeenCalledTimes(1);
  });

  it('loads artifact history through a read-only query without starting a scan', async () => {
    render(<AppShell />);
    await untilReady();

    fireEvent.click(screen.getByRole('button', { name: /^History/ }));
    fireEvent.click(screen.getByRole('tab', { name: 'Artifact History' }));

    await waitFor(() => expect(loadArtifactSnapshotHistory).toHaveBeenCalledWith('/workspace'));
    expect(analyzeWorkspace).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Artifact History' })).toBeInTheDocument();
  });

  it('keeps an integrity result available after navigating away while scanning', async () => {
    let resolveScan: ((response: IntegrityScanResponse) => void) | undefined;
    vi.mocked(scanExecutableIntegrity).mockImplementation(
      () =>
        new Promise<IntegrityScanResponse>((resolve) => {
          resolveScan = resolve;
        }),
    );

    render(<AppShell />);
    await untilReady();

    fireEvent.click(screen.getByRole('button', { name: 'Security' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Executable Integrity' }));
    fireEvent.click(screen.getByRole('button', { name: 'Run integrity scan' }));
    await waitFor(() => expect(scanExecutableIntegrity).toHaveBeenCalledOnce());

    fireEvent.click(screen.getByRole('button', { name: 'Overview' }));
    expect(screen.queryByRole('heading', { name: 'git' })).not.toBeInTheDocument();

    await act(async () => {
      resolveScan?.({
        checks: [{ requestedTool: 'git', status: 'contentChanged' }],
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Security' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'git' })).toBeInTheDocument());
    expect(screen.getByText('Content changed')).toBeInTheDocument();
  });

  it('opens the exact Overview artifact in Workspace without selecting it', async () => {
    vi.mocked(analyzeWorkspace).mockResolvedValue({
      analysis: {
        artifacts: [analyzedArtifact],
        totalSizeBytes: analyzedArtifact.sizeBytes,
      },
      cleanupPlan: {
        reviewId: 'review-1',
        candidates: [
          {
            id: 'item-0',
            path: analyzedArtifact.path,
            ecosystem: analyzedArtifact.ecosystem,
            project: analyzedArtifact.project,
            sizeBytes: analyzedArtifact.sizeBytes,
            ageDays: analyzedArtifact.ageDays,
            recommendation: analyzedArtifact.recommendation,
            selectedByDefault: false,
          },
        ],
        reclaimableSizeBytes: 0,
      },
      storageSummary: {
        status: 'available',
        totalBytes: 512 * 1000 ** 3,
        usedBytes: 318 * 1000 ** 3,
        availableBytes: 194 * 1000 ** 3,
        detectedDevelopmentBytes: 11 * 1000 ** 3,
        detectedSharePercent: 3.4591194968553455,
        partial: false,
        warnings: [],
        recommendedBytes: 0,
        scopePath: '/workspace/dustfril',
        categories: ['Rust'],
      },
    });

    render(<AppShell />);
    await untilReady();
    analyzeFromOverview();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Inspect dustfril target' })).toBeInTheDocument(),
    );

    expect(screen.queryByRole('button', { name: 'Review cleanup' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^History/ }));
    expect(screen.queryByRole('button', { name: 'Review cleanup' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Workspace/ }));
    expect(screen.getByRole('button', { name: 'Review cleanup' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Overview' }));
    fireEvent.click(screen.getByRole('button', { name: 'Inspect dustfril target' }));

    expect(screen.getByRole('button', { name: /^Workspace/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('complementary', { name: 'Artifact inspector' })).toBeInTheDocument();
    expect(screen.getAllByText('/workspace/dustfril/target').length).toBeGreaterThan(0);
    expect(screen.getByRole('checkbox', { name: artifactBox })).not.toBeChecked();
  });

  it('runs Supply Chain only after an explicit click and refreshes one history result', async () => {
    vi.mocked(securityScan).mockResolvedValue({
      findings: [],
      lifecycleScripts: [],
      lifecycleWarnings: [],
      lockfiles: [
        { path: '/workspace/package-lock.json', kind: 'PackageLockJson', status: 'Clean' },
      ],
      manifests: ['/workspace/package.json'],
    });

    render(<AppShell />);
    await untilReady();
    fireEvent.click(screen.getByRole('button', { name: 'Security' }));

    expect(screen.getByText(/^Checks the (packages|workflow files)/)).toBeInTheDocument();
    expect(securityScan).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Scan Supply Chain' }));
    await waitFor(() => expect(securityScan).toHaveBeenCalledOnce());
    expect(securityScan).toHaveBeenCalledWith(
      {
        root: '/workspace',
        ecosystems: [
          'Rust',
          'Node',
          'Java',
          'CMake',
          'DotNet',
          'Python',
          'Swift',
          'Dart',
          'Flutter',
          'Kotlin',
          'Php',
          'Elixir',
          'Zig',
          'Go',
          'Ruby',
        ],
      },
      expect.any(String),
    );
    expect(
      screen.getByRole('heading', { name: 'Scan completed with zero findings' }),
    ).toBeInTheDocument();
    expect(scanVulnerabilities).not.toHaveBeenCalled();
  });

  it('asks OSV only after its own click and without starting the offline scan', async () => {
    vi.mocked(scanVulnerabilities).mockResolvedValue({
      status: 'complete',
      vulnerabilities: [],
      checkedPackages: 3,
      totalPackages: 3,
      unsentPackages: 0,
      lockfiles: ['/workspace/package-lock.json'],
      unchecked: [],
      errors: [],
    });

    render(<AppShell />);
    await untilReady();
    fireEvent.click(screen.getByRole('button', { name: 'Security' }));
    expect(scanVulnerabilities).not.toHaveBeenCalled();

    vi.mocked(previewVulnerabilityLookup).mockResolvedValue({
      packages: [{ ecosystem: 'npm', name: 'lodash', version: '4.17.15', lockfiles: [] }],
      withheld: [],
      lockfiles: ['/workspace/package-lock.json'],
      unchecked: [],
      fingerprint: 'list-1',
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Known Vulnerabilities' }));
    fireEvent.click(screen.getByRole('button', { name: /^Check for Vulnerabilities/ }));
    const send = await screen.findByRole('button', { name: 'Agree and send (1)' });
    expect(scanVulnerabilities).not.toHaveBeenCalled();
    fireEvent.click(send);

    expect(await screen.findByText('3 / 3')).toBeInTheDocument();
    expect(scanVulnerabilities).toHaveBeenCalledOnce();
    expect(vi.mocked(scanVulnerabilities).mock.calls[0]?.[0]).toEqual({
      root: '/workspace',
      ecosystems: ['Node', 'Rust'],
      consent: { fingerprint: 'list-1', leaveOut: [] },
    });
    expect(securityScan).not.toHaveBeenCalled();
  });

  it('goes to a page with the keyboard and leaves text fields alone', async () => {
    render(<AppShell />);
    await waitFor(() => expect(loadPreferences).toHaveBeenCalled());
    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
    const input = screen.getByRole('combobox', { name: 'Go to or run' });
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: 'docker' } });
    const matches = () => within(screen.getByRole('listbox')).queryAllByRole('option');
    expect(matches()).toHaveLength(1);
    // The Enter key that ends a composition is not a command.
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('tab', { name: 'Disk Usage', selected: true })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Docker', pressed: true })).toBeInTheDocument();

    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
    fireEvent.change(screen.getByRole('combobox', { name: 'Go to or run' }), {
      target: { value: 'delete' },
    });
    expect(matches()).toHaveLength(0);
    fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens a folder that is dropped on any page, except on Related Files', async () => {
    type Handler = Parameters<typeof onFileDrag>[0];
    const handlers = new Set<Handler>();
    vi.mocked(onFileDrag).mockImplementation(async (handler) => {
      handlers.add(handler);
      return () => handlers.delete(handler);
    });
    const position = {} as Extract<Parameters<Handler>[0], { type: 'drop' }>['position'];
    const drag = (type: 'enter' | 'drop', ...paths: string[]) =>
      act(async () => handlers.forEach((handler) => handler({ type, paths, position })));

    vi.mocked(resolveWorkspacePath).mockImplementation(async (path) => path);
    render(<AppShell />);
    await screen.findByRole('button', { name: 'Add Workspace' });
    fireEvent.click(screen.getByRole('button', { name: 'Security' }));

    await drag('enter', '/dropped');
    expect(screen.getByText('Drop to open this folder')).toBeInTheDocument();
    await drag('drop', '/dropped');
    expect(screen.queryByText('Drop to open this folder')).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Workspace' })).toHaveValue('/dropped');
    expect(screen.getByRole('button', { name: 'Security' })).toHaveAttribute('aria-current');
    expect(analyzeWorkspace).not.toHaveBeenCalled();

    vi.mocked(resolveWorkspacePath).mockRejectedValueOnce('Path is not a directory: /a.txt');
    await drag('drop', '/a.txt');
    expect(screen.getByRole('alert')).toHaveTextContent('/a.txt');
    expect(screen.getByRole('combobox', { name: 'Workspace' })).toHaveValue('/dropped');
    await drag('drop', '/one', '/two');
    expect(screen.getByRole('alert')).toHaveTextContent('Drop one item at a time.');

    vi.mocked(resolveWorkspacePath).mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Cleanup' }));
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Related Files' }));
    await waitFor(() => expect(handlers.size).toBe(2));
    await drag('drop', '/Applications/Slack.app');
    expect(vi.mocked(reviewRelated).mock.calls[0]?.[0]).toBe('/Applications/Slack.app');
    expect(resolveWorkspacePath).not.toHaveBeenCalled();
  });

  it('keeps settings that other pages follow', async () => {
    vi.mocked(changePreferences).mockResolvedValue({
      workspaces: [],
      exclusions: [],
      kept: [],
      thresholds: [],
      historyDays: 90,
    });
    render(<AppShell />);
    await screen.findByRole('button', { name: 'Add Workspace' });
    fireEvent.keyDown(document.body, { key: ',', ctrlKey: true });
    const history = screen.getByRole('combobox', { name: 'Keep activity for' });
    expect(history).toHaveDisplayValue('No time limit');
    fireEvent.change(history, { target: { value: '90' } });
    expect(changePreferences).toHaveBeenCalledWith({ type: 'keepHistory', days: 90 });
    await waitFor(() => expect(history).toHaveDisplayValue('90 days'));

    fireEvent.change(screen.getByRole('combobox', { name: 'Search engine' }), {
      target: { value: 'bing' },
    });
    expect(localStorage.getItem('dustfril.searchEngine')).toBe('bing');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('protects a folder from the settings page and opens quick navigation from the top', async () => {
    vi.mocked(changePreferences).mockResolvedValue({
      workspaces: [],
      exclusions: [],
      kept: [],
      thresholds: [],
    });
    vi.mocked(loadPreferences).mockResolvedValueOnce({
      workspaces: [],
      exclusions: [],
      kept: ['/work/kept'],
      thresholds: [],
    });
    render(<AppShell />);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Remove /work/kept from kept folders' }),
    );
    expect(changePreferences).toHaveBeenCalledWith({ type: 'stopKeeping', path: '/work/kept' });

    fireEvent.click(screen.getByRole('button', { name: /^Go to or run/ }));
    expect(screen.getByRole('combobox', { name: 'Go to or run' })).toHaveFocus();
  });

  it('clears activity history only after confirmation', async () => {
    vi.mocked(loadActivityHistory).mockResolvedValueOnce([historyEntry]);

    render(<AppShell />);
    await waitFor(() => expect(loadActivityHistory).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: /^History/ }));

    fireEvent.click(screen.getByRole('button', { name: 'Clear History' }));
    fireEvent.click(screen.getByRole('alertdialog').querySelector('button') as HTMLButtonElement);
    expect(clearActivityHistory).not.toHaveBeenCalled();
    expect(screen.getByRole('row', { name: /Inspect Scan activity/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear History' }));
    const dialog = screen.getByRole('alertdialog');
    fireEvent.click(dialog.querySelectorAll('button')[1] as HTMLButtonElement);

    expect(await screen.findByText('No activity yet')).toBeInTheDocument();
    expect(clearActivityHistory).toHaveBeenCalledOnce();
  });

  describe('running all security checks', () => {
    const start = async () => {
      render(<AppShell />);
      await screen.findByRole('button', { name: 'Add Workspace' });
      fireEvent.click(screen.getByRole('button', { name: 'Security' }));
      fireEvent.click(screen.getByRole('button', { name: 'Run all checks' }));
      await waitFor(() => expect(securityScan).toHaveBeenCalledOnce());
    };

    beforeEach(() => {
      vi.mocked(workflowSecurityScan).mockResolvedValue({
        workflows: [],
        findings: [],
        notices: [],
      });
      vi.mocked(checkEnvironment).mockResolvedValue({
        findings: [],
        omitted: 0,
        repositories: 1,
        files: 3,
        searchPath: [],
        notices: [],
      });
      vi.mocked(scanExecutableIntegrity).mockResolvedValue({ checks: [] });
    });

    it('runs the local ones one after another, also after a failure, and never a lookup', async () => {
      vi.mocked(securityScan).mockRejectedValue('Broken manifest');
      await start();
      await waitFor(() => expect(scanExecutableIntegrity).toHaveBeenCalledOnce());
      expect(workflowSecurityScan).toHaveBeenCalledOnce();
      expect(checkEnvironment).toHaveBeenCalledOnce();
      expect(scanVulnerabilities).not.toHaveBeenCalled();
      expect(await screen.findByText('Broken manifest')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Run all checks' })).toBeEnabled();
    });

    it('leaves out the rest when it is stopped', async () => {
      let fail: (reason: string) => void = () => undefined;
      vi.mocked(securityScan).mockReturnValue(new Promise((_, reject) => (fail = reject)));
      await start();
      fireEvent.click(screen.getByRole('button', { name: 'Stop all' }));
      expect(cancelOperation).toHaveBeenCalledWith(vi.mocked(securityScan).mock.calls[0][1]);
      fail('Operation cancelled');
      await screen.findByRole('button', { name: 'Run all checks' });
      expect(workflowSecurityScan).not.toHaveBeenCalled();
      expect(checkEnvironment).not.toHaveBeenCalled();
    });
  });

  it('confirms and executes only the filtered ecosystem artifacts', async () => {
    vi.mocked(analyzeWorkspace).mockResolvedValue({
      analysis: {
        artifacts: [analyzedArtifact, analyzedNodeArtifact],
        totalSizeBytes: analyzedArtifact.sizeBytes + analyzedNodeArtifact.sizeBytes,
      },
      cleanupPlan: {
        reviewId: 'review-1',
        candidates: [
          {
            id: 'item-0',
            path: analyzedArtifact.path,
            ecosystem: analyzedArtifact.ecosystem,
            project: analyzedArtifact.project,
            sizeBytes: analyzedArtifact.sizeBytes,
            ageDays: analyzedArtifact.ageDays,
            recommendation: analyzedArtifact.recommendation,
            selectedByDefault: true,
          },
          {
            id: 'item-1',
            path: analyzedNodeArtifact.path,
            ecosystem: analyzedNodeArtifact.ecosystem,
            project: analyzedNodeArtifact.project,
            sizeBytes: analyzedNodeArtifact.sizeBytes,
            ageDays: analyzedNodeArtifact.ageDays,
            recommendation: analyzedNodeArtifact.recommendation,
            selectedByDefault: true,
          },
        ],
        reclaimableSizeBytes: analyzedNodeArtifact.sizeBytes,
      },
      storageSummary: {
        status: 'available',
        totalBytes: 512 * 1000 ** 3,
        usedBytes: 318 * 1000 ** 3,
        availableBytes: 194 * 1000 ** 3,
        detectedDevelopmentBytes: analyzedArtifact.sizeBytes + analyzedNodeArtifact.sizeBytes,
        detectedSharePercent: 5.660377358490566,
        partial: false,
        warnings: [],
        recommendedBytes: analyzedNodeArtifact.sizeBytes,
        scopePath: '/workspace/dustfril',
        categories: ['Rust', 'Node'],
      },
    });
    vi.mocked(prepareCleanup).mockResolvedValue(
      reviewPlan({
        items: [
          {
            candidate: reviewCandidate({ path: analyzedArtifact.path }),
            useState: { state: 'notObserved' },
          },
        ],
      }),
    );
    vi.mocked(executeCleanup).mockResolvedValue({
      deletedPaths: [analyzedArtifact.path],
      failedPaths: [],
      freedSizeBytes: analyzedArtifact.sizeBytes,
    });

    render(<AppShell />);
    await untilReady();
    fireEvent.click(screen.getByRole('button', { name: /^Workspace/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Workspace' }));
    await waitFor(() => expect(screen.getAllByRole('checkbox', { name: artifactBox })).toHaveLength(2));

    fireEvent.click(screen.getByRole('button', { name: /^Rust/ }));
    expect(screen.getAllByRole('checkbox', { name: artifactBox })).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Review cleanup' }));
    expect(prepareCleanup).toHaveBeenCalledWith({
      reviewId: 'review-1',
      candidateIds: ['item-0'],
      mode: 'Trash',
    });
    const dialog = screen.getByRole('dialog');
    await waitFor(() => expect(dialog).toHaveTextContent('1 selected'));

    fireEvent.click(dialog.querySelector('.button-confirm') as HTMLButtonElement);
    await waitFor(() => expect(executeCleanup).toHaveBeenCalledOnce());
    expect(vi.mocked(executeCleanup).mock.calls[0].slice(0, 2)).toEqual(['token-1', false]);
    await waitFor(() => expect(dialog).toHaveTextContent('Cleanup finished'));
  });

  it('refreshes volume capacity after permanent cleanup', async () => {
    const sizeBytes = 11 * 1000 ** 3;
    vi.mocked(analyzeWorkspace).mockResolvedValue({
      analysis: {
        artifacts: [{ ...analyzedArtifact, sizeBytes, recommendation: 'SafeToClean' }],
        totalSizeBytes: sizeBytes,
      },
      cleanupPlan: {
        reviewId: 'review-1',
        candidates: [
          {
            id: 'item-0',
            path: analyzedArtifact.path,
            ecosystem: analyzedArtifact.ecosystem,
            project: analyzedArtifact.project,
            sizeBytes,
            ageDays: analyzedArtifact.ageDays,
            recommendation: 'SafeToClean',
            selectedByDefault: true,
          },
        ],
        reclaimableSizeBytes: sizeBytes,
      },
      storageSummary: {
        status: 'available',
        totalBytes: 512 * 1000 ** 3,
        usedBytes: 318 * 1000 ** 3,
        availableBytes: 194 * 1000 ** 3,
        detectedDevelopmentBytes: sizeBytes,
        detectedSharePercent: 3.4591194968553455,
        partial: false,
        warnings: [],
        recommendedBytes: sizeBytes,
        scopePath: '/workspace/dustfril',
        categories: ['Rust'],
      },
    });
    vi.mocked(prepareCleanup).mockResolvedValue(
      reviewPlan({
        items: [
          {
            candidate: reviewCandidate({ path: analyzedArtifact.path }),
            useState: { state: 'notObserved' },
          },
        ],
      }),
    );
    vi.mocked(executeCleanup).mockResolvedValue({
      deletedPaths: [analyzedArtifact.path],
      failedPaths: [],
      freedSizeBytes: sizeBytes,
    });
    vi.mocked(refreshStorageVolume).mockResolvedValue({
      totalBytes: 512 * 1000 ** 3,
      usedBytes: 300 * 1000 ** 3,
      availableBytes: 212 * 1000 ** 3,
    });

    render(<AppShell />);
    await untilReady();
    fireEvent.click(screen.getByRole('button', { name: /^Workspace/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Workspace' }));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: artifactBox })).toBeChecked());

    fireEvent.click(screen.getByRole('button', { name: 'Delete permanently' }));
    fireEvent.click(screen.getByRole('button', { name: 'Review cleanup' }));
    await waitFor(() =>
      expect(screen.getByRole('alertdialog').querySelector('.button-confirm')).toBeEnabled(),
    );
    fireEvent.click(
      screen.getByRole('alertdialog').querySelector('.button-confirm') as HTMLButtonElement,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Overview' }));
    expect(screen.getByText('300 GB used of 512 GB')).toBeInTheDocument();
  });

  it('takes the exact totals from Core after a cleanup without scanning again', async () => {
    const gb = 1000 ** 3;
    const footprint = {
      logicalBytes: gb,
      allocatedBytes: gb,
      exclusiveBytes: 0,
      externallyLinkedBytes: gb,
      files: 1,
      cloudPlaceholders: 0,
      mountsSkipped: 0,
      partial: false,
    };
    const response = (names: string[]) => ({
      analysis: {
        artifacts: names.map((name) => ({
          ...analyzedArtifact,
          path: `/workspace/${name}/target`,
          sizeBytes: gb,
          footprint,
        })),
        totalSizeBytes: gb,
      },
      cleanupPlan: {
        reviewId: `review-${names.length}`,
        candidates: names.map((name) => ({
          id: `item-${name}`,
          path: `/workspace/${name}/target`,
          ecosystem: analyzedArtifact.ecosystem,
          project: { ...analyzedArtifact.project, displayName: name },
          sizeBytes: gb,
          ageDays: 100,
          recommendation: 'SafeToClean' as const,
          selectedByDefault: name === 'a',
        })),
        reclaimableSizeBytes: gb,
      },
      storageSummary: {
        status: 'available' as const,
        totalBytes: 100 * gb,
        usedBytes: 50 * gb,
        availableBytes: 50 * gb,
        detectedDevelopmentBytes: gb,
        detectedSharePercent: 2,
        partial: false,
        warnings: [],
        recommendedBytes: gb,
        scopePath: '/workspace',
        categories: ['Rust' as const],
      },
    });
    vi.mocked(analyzeWorkspace).mockResolvedValue(response(['a', 'b']));
    vi.mocked(continueWorkspace).mockResolvedValueOnce(response(['b']));
    vi.mocked(prepareCleanup).mockResolvedValue(
      reviewPlan({
        items: [
          {
            candidate: reviewCandidate({ path: '/workspace/a/target' }),
            useState: { state: 'notObserved' },
          },
        ],
      }),
    );
    vi.mocked(executeCleanup).mockResolvedValue({
      deletedPaths: ['/workspace/a/target'],
      failedPaths: [],
      freedSizeBytes: gb,
    });
    vi.mocked(refreshStorageVolume).mockResolvedValue({
      totalBytes: 100 * gb,
      usedBytes: 50 * gb,
      availableBytes: 50 * gb,
    });

    render(<AppShell />);
    await untilReady();
    fireEvent.click(screen.getByRole('button', { name: /^Workspace/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Workspace' }));
    await waitFor(() => expect(screen.getAllByRole('checkbox', { name: artifactBox })).toHaveLength(2));
    fireEvent.click(screen.getByRole('button', { name: 'Review cleanup' }));
    const dialog = screen.getByRole('dialog');
    await waitFor(() => expect(dialog).toHaveTextContent('1 selected'));
    fireEvent.click(dialog.querySelector('.button-confirm') as HTMLButtonElement);

    await waitFor(() =>
      expect(vi.mocked(continueWorkspace).mock.calls[0]?.slice(0, 2)).toEqual(['review-2', 30]),
    );
    expect(analyzeWorkspace).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Overview' }));
    // The file is still there, in the artifact that was kept.
    expect(await screen.findByText('Workspace artifacts (1.0 GB)')).toBeInTheDocument();
  });

  it('stops a check from the header and says that it did not finish', async () => {
    let reject: ((error: string) => void) | undefined;
    vi.mocked(securityScan).mockImplementation(
      () => new Promise((_resolve, rejectScan) => (reject = rejectScan)),
    );
    render(<AppShell />);
    await untilReady();
    vi.mocked(loadActivityHistory).mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Security' }));
    fireEvent.click(screen.getByRole('button', { name: 'Scan Supply Chain' }));
    // The check goes on, and can be stopped, on every page.
    fireEvent.click(screen.getByRole('button', { name: 'Overview' }));
    expect(screen.getByRole('button', { name: 'Check everything' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));

    expect(cancelOperation).toHaveBeenCalledWith(vi.mocked(securityScan).mock.calls[0][1]);
    expect(screen.getByRole('button', { name: 'Stopping…' })).toBeDisabled();
    await act(async () => reject?.('Operation cancelled'));

    expect(screen.queryByRole('button', { name: 'Stopping…' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Security' }));
    expect(screen.getByRole('heading', { name: 'The check was stopped' })).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Scan completed with zero findings' }),
    ).not.toBeInTheDocument();
    expect(loadActivityHistory).not.toHaveBeenCalled();
  });

  it('shows the error of a check only on the page of that check', async () => {
    vi.mocked(loadDependencyInventory).mockRejectedValue('malformed package-lock.json');
    render(<AppShell />);
    await untilReady();
    const openInventory = () => {
      fireEvent.click(screen.getByRole('button', { name: /^Workspace/ }));
      fireEvent.click(screen.getByRole('tab', { name: 'Dependencies & Caches' }));
      fireEvent.click(screen.getByRole('button', { name: 'Inventory' }));
    };
    openInventory();
    fireEvent.click(screen.getByRole('button', { name: 'Load Inventory' }));
    expect(await screen.findByText('malformed package-lock.json')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Installed Size' }));
    expect(screen.queryByText('malformed package-lock.json')).not.toBeInTheDocument();
    for (const page of [/^Overview/, /^Cleanup/, /^History/]) {
      fireEvent.click(screen.getByRole('button', { name: page }));
      expect(screen.queryByText('malformed package-lock.json')).not.toBeInTheDocument();
    }

    // Other work does not remove it.
    vi.mocked(analyzeWorkspace).mockResolvedValue(emptyAnalysis);
    fireEvent.click(screen.getByRole('button', { name: /^Overview/ }));
    analyzeFromOverview();
    await untilReady();
    openInventory();
    expect(screen.getByText('malformed package-lock.json')).toBeInTheDocument();
  });

  it('shows a history that cannot be read only on the history page', async () => {
    vi.mocked(loadActivityHistory)
      .mockRejectedValueOnce('history is locked')
      .mockRejectedValueOnce('history is locked');
    render(<AppShell />);
    await untilReady();
    expect(screen.queryByText('history is locked')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^History/ }));
    expect(await screen.findByText('history is locked')).toBeInTheDocument();
    expect(damagedActivityHistory).toHaveBeenCalled();
  });

  it('shows a refused settings change where it was tried', async () => {
    vi.mocked(changePreferences).mockRejectedValue('settings are read-only');
    render(<AppShell />);
    fireEvent.click(await screen.findByRole('button', { name: 'Add Workspace' }));
    expect(await screen.findByText('settings are read-only')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Security' }));
    expect(screen.queryByText('settings are read-only')).not.toBeInTheDocument();
  });

  describe('changing the inactive age', () => {
    const analyzed = (recommendation: 'Keep' | 'SafeToClean', reviewId: string) => ({
      ...emptyAnalysis,
      analysis: {
        artifacts: [{ ...analyzedArtifact, recommendation }],
        totalSizeBytes: analyzedArtifact.sizeBytes,
      },
      cleanupPlan: {
        reviewId,
        candidates: [
          {
            ...analyzedArtifact,
            id: 'item-0',
            recommendation,
            selectedByDefault: recommendation === 'SafeToClean',
          },
        ],
        reclaimableSizeBytes: 0,
      },
    });

    async function changeAge() {
      vi.mocked(analyzeWorkspace).mockResolvedValue(analyzed('Keep', 'first'));
      render(<AppShell />);
      await untilReady();
      fireEvent.click(screen.getByRole('button', { name: /^Workspace/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Analyze Workspace' }));
      const checkbox = await screen.findByRole('checkbox', { name: artifactBox });
      expect(checkbox).not.toBeChecked();
      fireEvent.change(screen.getByRole('combobox', { name: 'AGE' }), {
        target: { value: '7' },
      });
    }

    it('recommends again from the last scan without scanning', async () => {
      vi.mocked(changeCleanupAge).mockResolvedValue(analyzed('SafeToClean', 'second'));
      await changeAge();
      await waitFor(() => expect(screen.getByRole('checkbox', { name: artifactBox })).toBeChecked());
      expect(changeCleanupAge).toHaveBeenCalledWith('first', 7);
      expect(analyzeWorkspace).toHaveBeenCalledOnce();
      expect(screen.getByRole('combobox', { name: 'AGE' })).toHaveValue('7');
    });

    it('scans again when the last scan is no longer available', async () => {
      vi.mocked(changeCleanupAge).mockRejectedValue('This result is no longer available.');
      await changeAge();
      await waitFor(() => expect(analyzeWorkspace).toHaveBeenCalledTimes(2));
      expect(vi.mocked(analyzeWorkspace).mock.calls[1][0]).toMatchObject({
        cleanupAgeDays: 7,
        recordHistory: false,
      });
    });
  });

  it('ignores a stale artifact history response after the workspace changes', async () => {
    let resolveOriginal: ((history: ArtifactSnapshotHistory) => void) | undefined;
    vi.mocked(loadArtifactSnapshotHistory).mockImplementation((selectedRoot) => {
      if (selectedRoot === '/workspace') {
        return new Promise((resolve) => {
          resolveOriginal = resolve;
        });
      }

      return Promise.resolve({ entries: [], retainedSnapshotCount: 0, retentionLimit: 32 });
    });
    vi.mocked(chooseWorkspaceFolder).mockResolvedValue('/other');

    render(<AppShell />);
    await untilReady();
    fireEvent.click(screen.getByRole('button', { name: /^History/ }));
    fireEvent.click(screen.getByRole('tab', { name: 'Artifact History' }));
    await waitFor(() => expect(loadArtifactSnapshotHistory).toHaveBeenCalledWith('/workspace'));

    fireEvent.click(screen.getByRole('button', { name: 'Open Folder…' }));
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Workspace' })).toHaveValue('/other'),
    );
    await waitFor(() => expect(loadArtifactSnapshotHistory).toHaveBeenCalledWith('/other'));

    resolveOriginal?.({
      entries: [
        {
          status: 'baselineCreated',
          snapshot: { workspaceId: '/workspace', timestamp: '2026-09-01T00:00:00Z', artifacts: [] },
          previousSnapshot: null,
          changes: [],
        },
      ],
      retainedSnapshotCount: 1,
      retentionLimit: 32,
    });

    await waitFor(() =>
      expect(
        screen.getByText(/No scan has been run for this workspace identity yet/),
      ).toBeInTheDocument(),
    );
    expect(screen.queryByText('Baseline created')).not.toBeInTheDocument();
  });

  it('opens on the saved workspaces and scans all of them with one action', async () => {
    vi.mocked(loadPreferences).mockResolvedValue(saved('/a', '/b'));
    vi.mocked(analyzeWorkspace).mockResolvedValue(emptyAnalysis);

    render(<AppShell />);
    await untilReady();
    // The Overview has one main action, which includes the analysis.
    expect(screen.queryByRole('button', { name: 'Analyze All' })).not.toBeInTheDocument();
    analyzeFromOverview('Analyze All');

    await waitFor(() => expect(analyzeWorkspace).toHaveBeenCalledOnce());
    expect(vi.mocked(analyzeWorkspace).mock.calls[0][0].roots).toEqual(['/a', '/b']);
    vi.mocked(loadPreferences).mockResolvedValue(saved());
  });

  it('shows sizes while scanning, stops on request, and says the result is incomplete', async () => {
    let report: ((progress: ScanProgress) => void) | undefined;
    let finish: ((response: WorkspaceAnalysisResponse) => void) | undefined;
    vi.mocked(analyzeWorkspace).mockImplementation((_options, _operation, onProgress) => {
      report = onProgress;
      return new Promise((resolve) => {
        finish = resolve;
      });
    });

    render(<AppShell />);
    await untilReady();
    analyzeFromOverview();
    await waitFor(() => expect(report).toBeDefined());
    act(() =>
      report?.({
        phase: 'discovering',
        directories: 1200,
        artifactsFound: 3,
        artifactsMeasured: 1,
        measuredBytes: analyzedArtifact.sizeBytes,
        current: 'dustfril',
        elapsedMs: 400,
        measured: [analyzedArtifact],
      }),
    );

    expect(screen.getByRole('button', { name: 'Inspect dustfril target' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Scan progress' })).not.toHaveAttribute(
      'aria-valuenow',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    const operationId = vi.mocked(analyzeWorkspace).mock.calls[0][1];
    expect(cancelOperation).toHaveBeenCalledWith(operationId);

    await act(async () =>
      finish?.({
        ...emptyAnalysis,
        coverage: {
          roots: ['/workspace'],
          skipped: [],
          partial: true,
          cancelled: true,
          elapsedMs: 500,
        },
      }),
    );
    // The toast leaves by itself; the note beside the check stays.
    expect(
      await screen.findByText(/Only what was measured until then is shown/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Only the items measured until then are shown/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument();
  });

  describe('what can be removed', () => {
    const review = (id: string): Review => ({
      id,
      scope: '/',
      candidates: [],
      warnings: [],
    });
    const start = async () => {
      render(<AppShell />);
      const button = screen.getByRole('button', { name: 'Check everything' });
      const hint = screen.getByRole('button', { name: 'Nothing is changed or sent anywhere.' });
      fireEvent.pointerEnter(hint);
      expect(screen.getByText('Nothing is changed or sent anywhere.')).toBeInTheDocument();
      fireEvent.pointerLeave(hint);
      expect(screen.queryByText('Nothing is changed or sent anywhere.')).toBeNull();
      await waitFor(() => expect(button).toBeEnabled());
      expect(analyzeWorkspace).not.toHaveBeenCalled();
      expect(summarizeCleanup).not.toHaveBeenCalled();
      fireEvent.click(button);
    };

    it('says which check runs, and pauses and continues from the same place', async () => {
      let fail: ((reason: string) => void) | undefined;
      vi.mocked(analyzeWorkspace).mockImplementation(
        () => new Promise((_, reject) => (fail = reject)),
      );
      await start();

      const pause = within(screen.getByRole('list', { name: 'Checks' })).getByRole('button', {
        name: 'Pause',
      });
      expect(pause).toHaveAccessibleDescription('1 of 4');
      await waitFor(() => expect(fail).toBeDefined());
      fireEvent.click(pause);
      expect(cancelOperation).toHaveBeenCalled();
      await act(async () => fail?.('Operation cancelled'));

      const resume = await screen.findByRole('button', { name: 'Continue checking' });
      expect(resume).toBeEnabled();
      expect(screen.queryByText('1 of 4')).not.toBeInTheDocument();
      expect(reviewDeveloperCaches).not.toHaveBeenCalled();

      // The check that was cut short runs again, and then the others.
      vi.mocked(analyzeWorkspace).mockClear().mockResolvedValue(emptyAnalysis);
      fireEvent.click(resume);
      await waitFor(() => expect(analyzeWorkspace).toHaveBeenCalledOnce());
      await waitFor(() => expect(reviewDeveloperCaches).toHaveBeenCalled());
    });

    it('brings the four checks together on request and opens their pages', async () => {
      vi.mocked(analyzeWorkspace).mockResolvedValue(emptyAnalysis);
      vi.mocked(reviewDeveloperCaches).mockImplementation(async ({ scope }) =>
        review(scope === 'projects' ? 'project-caches' : 'caches'),
      );
      vi.mocked(reviewLeftovers).mockResolvedValue({
        supported: true,
        review: review('leftovers'),
        unreadable: [],
      });
      vi.mocked(summarizeCleanup).mockResolvedValue({
        groups: [
          {
            verdict: 'safe',
            bytes: 3_000_000,
            items: 3,
            incomplete: 0,
            parts: [
              { reviewId: 'review-1', bytes: 2_000_000, items: 2 },
              { reviewId: 'leftovers', bytes: 1_000_000, items: 1 },
            ],
            largest: [
              {
                reviewId: 'leftovers',
                provider: 'leftovers',
                owner: 'Old Editor',
                name: 'Settings',
                path: '/home/Library/Old Editor',
                bytes: 1_000_000,
                partial: false,
              },
            ],
          },
          { verdict: 'checkFirst', bytes: 0, items: 0, incomplete: 0, parts: [], largest: [] },
        ],
      });
      await start();

      await waitFor(() =>
        expect(summarizeCleanup).toHaveBeenLastCalledWith([
          'review-1',
          'project-caches',
          'caches',
          'leftovers',
        ]),
      );
      // Projects of the open folder, and what all projects share, are separate.
      expect(vi.mocked(reviewDeveloperCaches).mock.calls.map(([request]) => request)).toEqual([
        { workspaces: ['/workspace'], scope: 'projects' },
        { workspaces: [], scope: 'shared' },
      ]);
      const safe = await screen.findByRole('group', { name: 'Safe to remove' });
      await waitFor(() => expect(safe).toHaveTextContent('3.0 MB · 3 items'));
      expect(safe).not.toHaveTextContent('or more');
      expect(screen.getByRole('group', { name: 'Check first' })).toHaveTextContent('Nothing found');
      expect(screen.queryByText(/may be more than what is shown/)).not.toBeInTheDocument();
      expect(screen.queryByRole('group', { name: 'Not fully checked' })).not.toBeInTheDocument();
      const item = within(safe).getByRole('button', { name: /^Old Editor · Settings/ });
      expect(item).toHaveTextContent('Leftovers of removed applications1.0 MB');
      // A closed group still says how much there is.
      const fold = within(safe).getByRole('button', { name: 'Safe to remove' });
      fireEvent.click(fold);
      expect(fold).toHaveAttribute('aria-expanded', 'false');
      expect(item).not.toBeVisible();
      expect(safe).toHaveTextContent('3.0 MB · 3 items');
      fireEvent.click(fold);
      expect(item).toBeVisible();
      // Nothing was found there, so there is nothing to open.
      expect(screen.queryByRole('button', { name: 'Check first' })).toBeNull();
      expect(
        screen.getByRole('button', { name: 'Open Developer caches' }),
      ).toHaveAccessibleDescription('Checked');

      fireEvent.click(
        screen.getByRole('button', { name: /^Leftovers of removed applications: 1.0 MB in 1/ }),
      );
      expect(
        screen.getByRole('heading', { name: 'Leftovers of removed applications' }),
      ).toBeInTheDocument();
    });

    it('names a failed check and still shows the others', async () => {
      vi.mocked(analyzeWorkspace).mockResolvedValue(emptyAnalysis);
      vi.mocked(reviewDeveloperCaches)
        .mockResolvedValueOnce(review('project-caches'))
        .mockRejectedValueOnce('caches are unavailable');
      vi.mocked(reviewLeftovers).mockResolvedValue({
        supported: true,
        review: review('leftovers'),
        unreadable: [],
      });
      vi.mocked(summarizeCleanup).mockResolvedValue({
        groups: [
          {
            verdict: 'safe',
            bytes: 1_000_000,
            items: 1,
            incomplete: 0,
            parts: [{ reviewId: 'leftovers', bytes: 1_000_000, items: 1 }],
            largest: [],
          },
        ],
      });
      await start();

      expect(await screen.findByText('caches are unavailable')).toBeInTheDocument();
      expect(
        await screen.findByRole('group', { name: 'Not fully checked' }),
      ).toHaveTextContent('Developer cachescaches are unavailableFailed');
      await waitFor(() =>
        expect(summarizeCleanup).toHaveBeenLastCalledWith([
          'review-1',
          'project-caches',
          'leftovers',
        ]),
      );
      expect(await screen.findByText(/Not every check is complete/)).toBeInTheDocument();
      expect(screen.getByRole('group', { name: 'Safe to remove' })).toHaveTextContent(
        '1.0 MB or more',
      );
    });

    it('keeps the open folder, and with it the results, until every check is done', async () => {
      let drag: Parameters<typeof onFileDrag>[0] = () => undefined;
      vi.mocked(onFileDrag).mockImplementation(async (handler) => {
        drag = handler;
        return () => undefined;
      });
      let finish: ((value: Review) => void) | undefined;
      vi.mocked(analyzeWorkspace).mockResolvedValue(emptyAnalysis);
      vi.mocked(reviewDeveloperCaches).mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
      vi.mocked(reviewLeftovers).mockResolvedValue({
        supported: true,
        review: review('leftovers'),
        unreadable: [],
      });
      vi.mocked(summarizeCleanup).mockResolvedValue({ groups: [] });
      await start();
      await waitFor(() => expect(finish).toBeDefined());
      vi.mocked(resolveWorkspacePath).mockClear();
      const drop = { type: 'drop', paths: ['/other'], position: {} } as Parameters<typeof drag>[0];

      await act(async () => drag(drop));
      expect(screen.getByRole('alert')).toHaveTextContent(/when the running work is finished/);
      expect(resolveWorkspacePath).not.toHaveBeenCalled();
      expect(screen.getByRole('combobox', { name: 'Workspace' })).toBeDisabled();

      await act(async () => finish?.(review('caches')));
      await waitFor(() =>
        expect(screen.getByRole('combobox', { name: 'Workspace' })).toBeEnabled(),
      );
      await act(async () => drag(drop));
      expect(resolveWorkspacePath).toHaveBeenCalledWith('/other');
    });

    it('starts nothing more after a pause, and does not look complete', async () => {
      let finish: ((value: Review) => void) | undefined;
      vi.mocked(analyzeWorkspace).mockResolvedValue(emptyAnalysis);
      vi.mocked(reviewDeveloperCaches).mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
      vi.mocked(summarizeCleanup).mockResolvedValue({
        groups: [{ verdict: 'safe', bytes: 0, items: 0, incomplete: 0, parts: [], largest: [] }],
      });
      await start();
      await waitFor(() => expect(finish).toBeDefined());

      fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
      const operationId = vi.mocked(reviewDeveloperCaches).mock.calls[0][1];
      expect(cancelOperation).toHaveBeenCalledWith(operationId);
      await act(async () =>
        finish?.({ ...review('caches'), warnings: ['The scan was stopped.'] }),
      );

      expect(await screen.findByText(/The check is paused/)).toBeInTheDocument();
      expect(reviewLeftovers).not.toHaveBeenCalled();
      const open = screen.getByRole('group', { name: 'Not fully checked' });
      expect(within(open).getAllByText('Not checked yet')).toHaveLength(2);
      expect(screen.getByRole('group', { name: 'Safe to remove' })).toHaveTextContent(
        'Nothing found so far',
      );

      // It goes on with the second check. The first one is not repeated.
      vi.mocked(analyzeWorkspace).mockClear();
      vi.mocked(reviewDeveloperCaches).mockClear().mockResolvedValue(review('caches'));
      fireEvent.click(screen.getByRole('button', { name: 'Continue checking' }));
      await waitFor(() => expect(reviewLeftovers).toHaveBeenCalled());
      expect(reviewDeveloperCaches).toHaveBeenCalled();
      expect(analyzeWorkspace).not.toHaveBeenCalled();
    });
  });

  it('opens on the home folder when nothing is saved, without scanning it', async () => {
    vi.mocked(defaultRoot).mockResolvedValueOnce('/Users/me');

    render(<AppShell />);

    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Workspace' })).toHaveValue('~'),
    );
    // The page shows the folder before the effect that reads its capacity runs.
    await waitFor(() => expect(refreshStorageVolume).toHaveBeenCalledWith('/Users/me'));
    expect(analyzeWorkspace).not.toHaveBeenCalled();
  });

  it('prefers a saved workspace over the home folder', async () => {
    vi.mocked(loadPreferences).mockResolvedValueOnce(saved('/a'));

    render(<AppShell />);

    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Workspace' })).toHaveValue('/a'),
    );
    expect(screen.queryByRole('button', { name: 'Add Workspace' })).not.toBeInTheDocument();
  });

  it('opens a typed path, drops the previous results, and does not scan', async () => {
    vi.mocked(analyzeWorkspace).mockResolvedValue({
      ...emptyAnalysis,
      analysis: { artifacts: [analyzedArtifact], totalSizeBytes: analyzedArtifact.sizeBytes },
    });
    vi.mocked(resolveWorkspacePath).mockResolvedValueOnce('/workspace/other');

    render(<AppShell />);
    await untilReady();
    analyzeFromOverview();
    await screen.findByRole('button', { name: 'Inspect dustfril target' });

    const field = screen.getByRole('combobox', { name: 'Workspace' });
    await waitFor(() => expect(field).toBeEnabled());
    fireEvent.change(field, { target: { value: '~/other/' } });
    fireEvent.keyDown(field, { key: 'Enter' });

    await waitFor(() => expect(field).toHaveValue('~/other'));
    expect(resolveWorkspacePath).toHaveBeenCalledWith('~/other/');
    expect(
      screen.queryByRole('button', { name: 'Inspect dustfril target' }),
    ).not.toBeInTheDocument();
    expect(analyzeWorkspace).toHaveBeenCalledOnce();
  });

  it('keeps the open folder and its results when a typed path is invalid', async () => {
    vi.mocked(resolveWorkspacePath).mockRejectedValueOnce('Path does not exist: /missing');

    render(<AppShell />);
    const field = screen.getByRole('combobox', { name: 'Workspace' });
    await waitFor(() => expect(field).toHaveValue('~'));
    fireEvent.change(field, { target: { value: '/missing' } });
    fireEvent.keyDown(field, { key: 'Enter' });

    expect(await screen.findByRole('alert')).toHaveTextContent('Path does not exist: /missing');
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(field).toHaveValue('~');
    expect(refreshStorageVolume).not.toHaveBeenCalledWith('/missing');
  });

  it('ignores a typed path that resolves after a scan has started', async () => {
    let resolvePath: ((path: string) => void) | undefined;
    vi.mocked(resolveWorkspacePath).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePath = resolve;
        }),
    );
    vi.mocked(analyzeWorkspace).mockImplementation(() => new Promise(() => undefined));

    render(<AppShell />);
    const field = screen.getByRole('combobox', { name: 'Workspace' });
    await waitFor(() => expect(field).toHaveValue('~'));
    fireEvent.change(field, { target: { value: '/slow' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    analyzeFromOverview();
    await waitFor(() => expect(field).toBeDisabled());
    await act(async () => resolvePath?.('/slow'));

    expect(field).toHaveValue('~');
    expect(field).toBeDisabled();
  });

  it('saves the open folder as a workspace', async () => {
    vi.mocked(changePreferences).mockResolvedValue(saved('/workspace'));

    render(<AppShell />);
    const save = await screen.findByRole('button', { name: 'Add Workspace' });
    fireEvent.click(save);

    await waitFor(() => expect(save).not.toBeInTheDocument());
    expect(changePreferences).toHaveBeenCalledWith({ type: 'addWorkspace', path: '/workspace' });
    expect(chooseWorkspaceFolder).not.toHaveBeenCalled();
    expect(suggestDirectories).not.toHaveBeenCalled();
  });
});
