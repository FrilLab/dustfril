import { Channel, invoke } from '@tauri-apps/api/core';
import { getCurrentWebview, type DragDropEvent } from '@tauri-apps/api/webview';
import { open } from '@tauri-apps/plugin-dialog';
import type {
  ArtifactSnapshotHistory,
  ActivityRecord,
  CleanupResultResponse,
  IntegrityScanOptions,
  IntegrityScanResponse,
  DependencyBaselineAcceptOptions,
  DependencyInventoryResponse,
  PutBackChoice,
  PutBackOutcome,
  RunOptions,
  SecurityScanResponse,
  VolumeStorage,
  WorkflowScanResponse,
  WorkspaceAnalysisResponse,
} from '../types/workflow';
import type {
  MountedVolume,
  PreferenceChange,
  Preferences,
  ScanProgress,
} from '../types/workspaces';
import type {
  AnalyzerOption,
  AnalyzerReport,
  DependencyStorage,
} from '../types/dependencyStorage';
import type { ApplicationSize, InstalledApplications } from '../types/applications';
import type { DiskLayout } from '../types/disk';
import type {
  FileOpener,
  FolderListing,
  FolderMeasurement,
  FolderSearch,
  FolderSearchQuery,
  FolderTotal,
} from '../types/folder';
import type { DockerReport, OldFiles, ToolStores } from '../types/inventory';
import type { EnvironmentReport, ProjectReport } from '../types/checks';
import type {
  Exploration,
  ExplorerEntry,
  ExplorerListing,
  ExplorerProgress,
  ExplorerQuery,
} from '../types/explorer';
import type { VulnerabilityLookupPreview,
  VulnerabilityLookupRequest,
  VulnerabilityReport, VulnerabilityScanProgress } from '../types/vulnerability';
import type {
  CleanupSummary,
  CacheScanRequest,
  CleanupProgress,
  CleanupRequest,
  LeftoverReview,
  Review,
  ReviewPlan,
  ReviewScanProgress,
} from '../types/review';

const commands = {
  defaultRoot: 'default_root',
  revealInFileManager: 'reveal_in_file_manager',
  fileOpener: 'file_opener',
  openFile: 'open_file',
  typeInTerminal: 'type_in_terminal',
  resolveWorkspacePath: 'resolve_workspace_path',
  suggestDirectories: 'suggest_directories',
  analyzeWorkspace: 'analyze_workspace',
  securityScan: 'security_scan',
  previewVulnerabilityLookup: 'preview_vulnerability_lookup',
  scanVulnerabilities: 'scan_vulnerabilities',
  integrityScan: 'integrity_scan',
  acceptIntegrityChange: 'accept_integrity_change',
  workflowScan: 'workflow_scan',
  checkEnvironment: 'check_environment',
  inspectProject: 'inspect_project',
  suggestForGoal: 'suggest_for_goal',
  prepareCleanup: 'prepare_cleanup',
  executeCleanup: 'execute_cleanup',
  cancelOperation: 'cancel_operation',
  changeCleanupAge: 'change_cleanup_age',
  refreshStorageVolume: 'refresh_storage_volume',
  loadPreferences: 'load_preferences',
  changePreferences: 'change_preferences',
  diagnostics: 'diagnostics',
  loadVolumes: 'load_volumes',
  loadDiskLayout: 'load_disk_layout',
  scanDependencyStorage: 'scan_dependency_storage',
  listAnalyzers: 'list_analyzers',
  inspectDocker: 'inspect_docker',
  listToolStores: 'list_tool_stores',
  listOldFiles: 'list_old_files',
  runAnalyzer: 'run_analyzer',
  exportReport: 'export_report',
  reviewRelated: 'review_related',
  listFolder: 'list_folder',
  measureFolder: 'measure_folder',
  searchFolder: 'search_folder',
  listInstalledApplications: 'list_installed_applications',
  measureInstalledApplications: 'measure_installed_applications',
  exploreFolder: 'explore_folder',
  listExploredFolder: 'list_explored_folder',
  searchExplored: 'search_explored',
  loadActivityHistory: 'load_activity_history',
  clearActivityHistory: 'clear_activity_history',
  damagedActivityHistory: 'damaged_activity_history',
  setAsideActivityHistory: 'set_aside_activity_history',
  putBackFromTrash: 'put_back_from_trash',
  openTrash: 'open_trash',
  openWebPage: 'open_web_page',
  openApplicationWebsite: 'open_application_website',
  continueReview: 'continue_review',
  continueWorkspace: 'continue_workspace',
  summarizeCleanup: 'summarize_cleanup',
  loadArtifactSnapshotHistory: 'load_artifact_snapshot_history',
  loadDependencyInventory: 'load_dependency_inventory',
  compareDependencyBaseline: 'compare_dependency_baseline',
  acceptDependencyBaseline: 'accept_dependency_baseline',
  reviewDeveloperCaches: 'review_developer_caches',
  reviewLeftovers: 'review_leftovers',
} as const;

/** The home folder, which the app opens on when no workspace is saved. */
export function defaultRoot() {
  return invoke<string | null>(commands.defaultRoot);
}

/** Resolves a typed path, including `~`. Rejects anything but a real folder. */
export function resolveWorkspacePath(path: string) {
  return invoke<string>(commands.resolveWorkspacePath, { path });
}

/** Lists a few folders that complete the typed path. */
export function suggestDirectories(input: string) {
  return invoke<string[]>(commands.suggestDirectories, { input });
}

/** Scans explicitly requested roots. `cancelOperation` stops it early. */
export function analyzeWorkspace(
  options: RunOptions,
  operationId: string,
  onProgress: (progress: ScanProgress) => void,
) {
  const channel = new Channel<ScanProgress>();
  channel.onmessage = onProgress;
  return invoke<WorkspaceAnalysisResponse>(commands.analyzeWorkspace, {
    options,
    operationId,
    onProgress: channel,
  });
}

/** Recommends for another age from the last scan, without reading the folders again. */
export function changeCleanupAge(reviewId: string, cleanupAgeDays: number) {
  return invoke<WorkspaceAnalysisResponse>(commands.changeCleanupAge, {
    reviewId,
    cleanupAgeDays,
  });
}

export function loadPreferences() {
  return invoke<Preferences>(commands.loadPreferences);
}

/** Counts and versions only, without names or paths. */
export function loadDiagnostics() {
  return invoke<unknown>(commands.diagnostics);
}

export function changePreferences(change: PreferenceChange) {
  return invoke<Preferences>(commands.changePreferences, { change });
}

/** Reads the capacity of every volume that holds one of the paths. */
export function loadVolumes(paths: string[]) {
  return invoke<MountedVolume[]>(commands.loadVolumes, { paths });
}

/** Reads how volumes share the disk. Null where a disk is not divided this way. */
export function loadDiskLayout(path: string) {
  return invoke<DiskLayout | null>(commands.loadDiskLayout, { path });
}

export async function chooseWorkspaceFolder(defaultPath: string | undefined, title: string) {
  const selected = await open({
    directory: true,
    multiple: false,
    defaultPath,
    title,
  });

  return typeof selected === 'string' ? selected : null;
}

/** Chooses one file. On macOS an application counts as a file. */
export async function chooseFile(title: string) {
  const selected = await open({ directory: false, multiple: false, title });
  return typeof selected === 'string' ? selected : null;
}

/** Resolves what belongs to the item the user picked. Nothing is changed. */
export function reviewRelated(path: string, operationId: string) {
  return invoke<Review>(commands.reviewRelated, { path, operationId });
}

/** Lists applications from their metadata. None is started or measured. */
export function listInstalledApplications() {
  return invoke<InstalledApplications>(commands.listInstalledApplications);
}

/** Measures the listed applications and reports each size as it is known. */
export function measureInstalledApplications(
  operationId: string,
  onSize: (size: ApplicationSize) => void,
) {
  const channel = new Channel<ApplicationSize>();
  channel.onmessage = onSize;
  return invoke<void>(commands.measureInstalledApplications, { operationId, onSize: channel });
}

/** Reports files dragged onto the window. Resolves to a function that stops it. */
export function onFileDrag(handler: (event: DragDropEvent) => void) {
  return getCurrentWebview().onDragDropEvent(({ payload }) => handler(payload));
}

/** Opens a public page in the default browser. */
export function openWebPage(url: string) {
  return invoke<void>(commands.openWebPage, { url });
}

/** Opens the site that the application at `path` names as its own. */
export function openApplicationWebsite(path: string) {
  return invoke<void>(commands.openApplicationWebsite, { path });
}

/** Measures dependencies on disk. No package manager is started. */
export function scanDependencyStorage(
  { workspaces, scope }: CacheScanRequest,
  operationId: string,
  onProgress: (progress: ReviewScanProgress) => void,
) {
  const channel = new Channel<ReviewScanProgress>();
  channel.onmessage = onProgress;
  return invoke<DependencyStorage>(commands.scanDependencyStorage, {
    workspaces,
    scope,
    operationId,
    onProgress: channel,
  });
}

/** Asks a local Docker context, or the current one, for its disk usage. */
export function inspectDocker(context: string | null, operationId: string) {
  return invoke<DockerReport>(commands.inspectDocker, { context, operationId });
}

export function checkEnvironment(folders: string[], operationId: string) {
  return invoke<EnvironmentReport>(commands.checkEnvironment, { folders, operationId });
}

export function inspectProject(path: string, operationId: string) {
  return invoke<ProjectReport>(commands.inspectProject, { path, operationId });
}

export function listToolStores(_request: undefined, operationId: string) {
  return invoke<ToolStores>(commands.listToolStores, { operationId });
}

export function listOldFiles(
  folders: string[],
  operationId: string,
  onProgress: (progress: ReviewScanProgress) => void,
) {
  const channel = new Channel<ReviewScanProgress>();
  channel.onmessage = onProgress;
  return invoke<OldFiles>(commands.listOldFiles, { folders, operationId, onProgress: channel });
}

/** Suggests recommended items that together free the wanted amount. */
export function suggestForGoal(reviewId: string, goalBytes: number) {
  return invoke<{ candidateIds: string[]; expectedBytes: number; missingBytes: number }>(
    commands.suggestForGoal,
    { reviewId, goalBytes },
  );
}

export function listAnalyzers(path: string) {
  return invoke<AnalyzerOption[]>(commands.listAnalyzers, { path });
}

export function runAnalyzer(token: string, trusted: boolean, operationId: string) {
  return invoke<AnalyzerReport>(commands.runAnalyzer, { token, trusted, operationId });
}

/** Asks where to save a report. Resolves to false when the user cancels. */
export function exportReport(fileName: string, report: unknown, includeLocations: boolean) {
  return invoke<boolean>(commands.exportReport, { fileName, report, includeLocations });
}

/** Reads local files only. `cancelOperation` stops it early. */
export function securityScan(options: RunOptions, operationId: string) {
  return invoke<SecurityScanResponse>(commands.securityScan, { options, operationId });
}

/** Lists what a lookup would send. It uses no network. */
export function previewVulnerabilityLookup(options: RunOptions, operationId: string) {
  return invoke<VulnerabilityLookupPreview>(commands.previewVulnerabilityLookup, {
    options,
    operationId,
  });
}

/** Sends the agreed package names and versions to OSV.dev. */
export function scanVulnerabilities(
  { consent, ...options }: VulnerabilityLookupRequest,
  operationId: string,
  onProgress: (progress: VulnerabilityScanProgress) => void,
) {
  const channel = new Channel<VulnerabilityScanProgress>();
  channel.onmessage = onProgress;
  return invoke<VulnerabilityReport>(commands.scanVulnerabilities, {
    options,
    consent,
    operationId,
    onProgress: channel,
  });
}

export function scanExecutableIntegrity(options: IntegrityScanOptions, operationId: string) {
  return invoke<IntegrityScanResponse>(commands.integrityScan, { options, operationId });
}

/** Accepts the reported state of one tool. Rejects when it changed again. */
export function acceptIntegrityChange(tool: string, resolvedPath: string, sha256: string) {
  return invoke<void>(commands.acceptIntegrityChange, { tool, resolvedPath, sha256 });
}

export function workflowSecurityScan(options: RunOptions, operationId: string) {
  return invoke<WorkflowScanResponse>(commands.workflowScan, { options, operationId });
}

/** Builds the exact plan for a selection. Nothing changes on disk. */
export function prepareCleanup({ reviewId, candidateIds, mode }: CleanupRequest) {
  return invoke<ReviewPlan>(commands.prepareCleanup, { reviewId, candidateIds, mode });
}

/** Executes a prepared plan once. */
export function executeCleanup(
  token: string,
  acknowledged: boolean,
  operationId: string,
  onProgress: (progress: CleanupProgress) => void,
) {
  const channel = new Channel<CleanupProgress>();
  channel.onmessage = onProgress;
  return invoke<CleanupResultResponse>(commands.executeCleanup, {
    token,
    acknowledged,
    operationId,
    onProgress: channel,
  });
}

/** Asks a running operation to stop at the next safe point. */
export function cancelOperation(operationId: string) {
  return invoke<boolean>(commands.cancelOperation, { operationId });
}

export function refreshStorageVolume(root: string) {
  return invoke<VolumeStorage>(commands.refreshStorageVolume, { root });
}

export function loadActivityHistory() {
  return invoke<ActivityRecord[]>(commands.loadActivityHistory);
}

export function clearActivityHistory() {
  return invoke<void>(commands.clearActivityHistory);
}

/** Why the history cannot be understood, or `null` when it can. */
export function damagedActivityHistory() {
  return invoke<string | null>(commands.damagedActivityHistory);
}

/** Keeps a damaged history under another name. Resolves to where it is now. */
export function setAsideActivityHistory() {
  return invoke<string>(commands.setAsideActivityHistory);
}

/** Groups what finished checks found by whether it can go. */
export function summarizeCleanup(reviewIds: string[]) {
  return invoke<CleanupSummary>(commands.summarizeCleanup, { reviewIds });
}

/**
 * Moves one item of a recorded cleanup from the Trash to its old place. Another
 * place or a new folder needs the choice of the user.
 */
export function putBackFromTrash(recordId: string, item: number, choice?: PutBackChoice) {
  return invoke<PutBackOutcome>(commands.putBackFromTrash, { recordId, item, choice });
}

/** Shows the Trash in Finder. DustFril never empties it. */
export function openTrash() {
  return invoke<void>(commands.openTrash);
}

/** Checks again what changed in a review. `null` when nothing in it did. */
export function continueReview(reviewId: string, operationId: string) {
  return invoke<Review | null>(commands.continueReview, { reviewId, operationId });
}

/** The same for the last workspace analysis, without a new scan. */
export function continueWorkspace(reviewId: string, cleanupAgeDays: number, operationId: string) {
  return invoke<WorkspaceAnalysisResponse | null>(commands.continueWorkspace, {
    reviewId,
    cleanupAgeDays,
    operationId,
  });
}

export function loadArtifactSnapshotHistory(root: string) {
  return invoke<ArtifactSnapshotHistory>(commands.loadArtifactSnapshotHistory, { root });
}

export function loadDependencyInventory(options: RunOptions, operationId: string) {
  return invoke<DependencyInventoryResponse>(commands.loadDependencyInventory, {
    options,
    operationId,
  });
}

export function compareDependencyBaseline(options: RunOptions, operationId: string) {
  return invoke<DependencyInventoryResponse>(commands.compareDependencyBaseline, {
    options,
    operationId,
  });
}

export function acceptDependencyBaseline(options: DependencyBaselineAcceptOptions) {
  return invoke<DependencyInventoryResponse>(commands.acceptDependencyBaseline, { options });
}

/** Measures tool caches on request. `cancelOperation` stops it early. */
export function reviewDeveloperCaches(
  { workspaces, scope }: CacheScanRequest,
  operationId: string,
  onProgress: (progress: ReviewScanProgress) => void,
) {
  const channel = new Channel<ReviewScanProgress>();
  channel.onmessage = onProgress;
  return invoke<Review>(commands.reviewDeveloperCaches, {
    workspaces,
    scope,
    operationId,
    onProgress: channel,
  });
}

/** Looks for what removed applications left behind. Nothing is changed. */
export function reviewLeftovers(
  _request: void,
  operationId: string,
  onProgress: (progress: ReviewScanProgress) => void,
) {
  const channel = new Channel<ReviewScanProgress>();
  channel.onmessage = onProgress;
  return invoke<LeftoverReview>(commands.reviewLeftovers, { operationId, onProgress: channel });
}

/** Lists one folder, or the saved workspaces for `null`. Nothing is measured. */
export function listFolder(path: string | null) {
  return invoke<FolderListing>(commands.listFolder, { path });
}

/** Measures the folders `listFolder` returns and reports each finished one. */
export function measureFolder(
  path: string | null,
  operationId: string,
  onMeasured: (measurement: FolderMeasurement) => void,
) {
  const channel = new Channel<FolderMeasurement>();
  channel.onmessage = onMeasured;
  return invoke<FolderTotal>(commands.measureFolder, { path, operationId, onMeasured: channel });
}

/** Looks for a name or a text in everything below a folder. */
export function searchFolder(path: string, query: FolderSearchQuery, operationId: string) {
  return invoke<FolderSearch>(commands.searchFolder, { path, query, operationId });
}

/** Measures everything inside a folder. The size tree stays in Core. */
export function exploreFolder(
  path: string,
  operationId: string,
  onProgress: (progress: ExplorerProgress) => void,
) {
  const channel = new Channel<ExplorerProgress>();
  channel.onmessage = onProgress;
  return invoke<Exploration>(commands.exploreFolder, { path, operationId, onProgress: channel });
}

export function listExploredFolder(id: string, path: string) {
  return invoke<ExplorerListing>(commands.listExploredFolder, { id, path });
}

export function searchExplored(id: string, query: ExplorerQuery) {
  return invoke<ExplorerEntry[]>(commands.searchExplored, { id, query });
}

/** Which application opens a file, and whether opening could run it. */
export function fileOpener(path: string) {
  return invoke<FileOpener>(commands.fileOpener, { path });
}

/** Opens a file with its application, or only shows it when it could run. */
export function openFile(path: string) {
  return invoke<'opened' | 'revealed'>(commands.openFile, { path });
}

/**
 * Opens a terminal with the command at the prompt, not run. `opened` means that
 * the command has to be pasted there.
 */
export function typeInTerminal(command: string, directory: string | null) {
  return invoke<'typed' | 'opened'>(commands.typeInTerminal, { command, directory });
}

/** Selects the item in Finder, or its folder when it is a link to nothing. */
export async function revealInFileManager(path: string) {
  try {
    await invoke<void>(commands.revealInFileManager, { path });
  } catch (error) {
    const parent = path.replace(/[\\/][^\\/]+[\\/]?$/, '');
    if (!parent || parent === path) {
      throw error;
    }
    await invoke<void>(commands.revealInFileManager, { path: parent });
  }
}
