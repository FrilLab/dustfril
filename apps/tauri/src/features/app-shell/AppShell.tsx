import { useEffect, useState } from 'react';
import { IconButton, StopButton } from '../../components/ui/IconButton';
import { GoalSelect } from '../../components/GoalSelect';
import { ScanMark, UpdateNotice } from '../../components/OperationNotice';
import { PutBackContext } from '../../components/PutBackButton/PutBackButton';
import { ReviewCleanupDialog } from '../../components/ReviewCleanupDialog/ReviewCleanupDialog';
import { useListState } from '../../components/ReviewList/useListState';
import { ScanProgressBar } from '../../components/ScanProgressBar/ScanProgressBar';
import { Sidebar } from '../../components/Sidebar/Sidebar';
import { SubNavTabs } from '../../components/ui/SubNavTabs';
import { ViewSwitch } from '../../components/ui/ViewSwitch';
import { useTranslate } from '../../i18n/language';
import { translateMessage, translatePathError } from '../../i18n/messages';
import { formatBytes, formatCount } from '../../lib/format';
import {
  checkEnvironment,
  inspectDocker,
  inspectProject,
  listOldFiles,
  listToolStores,
  reviewDeveloperCaches,
  reviewLeftovers,
  reviewRelated,
  scanDependencyStorage,
  openTrash,
  scanVulnerabilities,
} from '../../lib/tauri';
import {
  categoryConfig,
  categoryConfigs,
  cleanupSubViews,
  dependencySubViews,
  historySubViews,
  reportSubViews,
  securitySubViews,
  workspaceSubViews,
  type CleanupSubView,
  type DependencySubView,
  type ReportSubView,
  type SecuritySubView,
  type SidebarCategory,
  type WorkspaceSubView,
} from '../../model/categories';
import { ToastMessage } from '../../components/ToastMessage';
import { StatusBanner } from '../../components/ui/StatusBanner';
import {
  cacheCheck,
  leftoverCheck,
  workspaceCheck,
  type CleanupCheckId,
} from '../../model/cleanupOverview';
import { coverageNotice } from '../../model/workspaces';
import { operationData } from '../../model/async';
import { isBelow } from '../../model/folder';
import { showToast } from '../../model/toast';
import { leafName, pathTrail } from '../../model/presentation';
import { isInside, mentionsPath } from '../../model/selection';
import type { DependencyStorage } from '../../types/dependencyStorage';
import type { LeftoverReview, Review } from '../../types/review';
import type { CleanupResultResponse } from '../../types/workflow';
import { AppHeader } from './components/AppHeader';
import { CleanupOverview } from './components/CleanupOverview';
import { ProjectFacts, type ProjectPage } from './components/ProjectFacts';
import { SharedDownloads } from './components/SharedDownloads';
import { LowSpaceWarnings, SavedWorkspaces, ScopeSettings } from './components/ScopePanel';
import { useCleanupOverview } from './hooks/useCleanupOverview';
import { defaultIntegrityTools, useExecutableIntegrity } from './hooks/useExecutableIntegrity';
import { useAutomaticScan } from './hooks/useAutomaticScan';
import { useSequence } from './hooks/useSequence';
import { useAppState } from './hooks/useAppState';
import { useDiskLayout } from './hooks/useDiskLayout';
import { useExplorations } from './hooks/useExplorations';
import { useFolderSize } from './hooks/useFolderSize';
import { useFolderDrop } from './hooks/useFileDrag';
import { useCleanableScan, useReviewScan } from './hooks/useReviewScan';
import { ArtifactHistoryView } from './views/ArtifactHistoryView';
import { DependenciesView } from './views/DependenciesView';
import { DependencyStorageView } from './views/DependencyStorageView';
import { DeveloperCacheView } from './views/DeveloperCacheView';
import { DeveloperEnvironmentView } from './views/DeveloperEnvironmentView';
import { ExecutableIntegrityView } from './views/ExecutableIntegrityView';
import { FolderBrowser } from './views/FolderBrowser';
import { GithubActionsView } from './views/GithubActionsView';
import { HistoryView } from './views/HistoryView';
import { useShortcuts } from './hooks/useShortcuts';
import { CommandPalette, type Command } from '../../components/CommandPalette';
import { FolderArt, CheckListIcon } from '../../components/icons';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { OverviewView } from './views/OverviewView';
import { DockerView, OldFilesView, ToolStoresView } from './views/InventoryViews';
import { LeftoversView } from './views/LeftoversView';
import { RelatedFilesView } from './views/RelatedFilesView';
import { SettingsView } from './views/SettingsView';
import { SupplyChainView } from './views/SupplyChainView';
import { VulnerabilitiesView } from './views/VulnerabilitiesView';
import { UnusedDependenciesView } from './views/UnusedDependenciesView';
import { WorkspaceView } from './views/WorkspaceView';

type RemovedPath = { path: string; at: number };

const leftoverPart = {
  get: ({ review }: LeftoverReview) => review,
  set: (result: LeftoverReview, review: Review) => ({ ...result, review }),
};

export function AppShell() {
  const t = useTranslate();
  const app = useAppState();
  const executableIntegrity = useExecutableIntegrity();
  const explorations = useExplorations();
  const caches = useCleanableScan(reviewDeveloperCaches);
  const projectCaches = useCleanableScan(reviewDeveloperCaches);
  const related = useCleanableScan(reviewRelated);
  const leftovers = useCleanableScan(reviewLeftovers, leftoverPart);
  // Selections and filters outlive a page change.
  const cacheList = useListState(caches.review);
  const projectCacheList = useListState(projectCaches.review);
  const relatedList = useListState(related.review);
  const leftoverList = useListState(leftovers.review?.review ?? null);
  /** What cleanups removed, for results that do not follow them. */
  const [removed, setRemoved] = useState<RemovedPath[]>([]);
  const installed = useReviewScan(scanDependencyStorage);
  const downloads = useReviewScan(scanDependencyStorage);
  /** The shared downloads changed, or the user asked for them, at this time. */
  const [downloadsDue, setDownloadsDue] = useState({ at: 0, asked: false });
  const docker = useReviewScan(inspectDocker);
  const toolStores = useReviewScan(listToolStores);
  const oldFiles = useReviewScan(listOldFiles);
  const environment = useReviewScan(checkEnvironment);
  const project = useReviewScan(inspectProject);
  /** The project whose unused dependencies were asked for. */
  const [unusedProject, setUnusedProject] = useState<string | null>(null);
  const vulnerabilities = useReviewScan(scanVulnerabilities);
  // A lookup belongs to one folder.
  useEffect(() => vulnerabilities.clear(), [app.root]);
  const [dependencySubView, setDependencySubView] = useState<DependencySubView>('storage');
  const [cleanupSubView, setCleanupSubView] = useState<CleanupSubView>('caches');
  const [reportSubView, setReportSubView] = useState<ReportSubView>('docker');

  /** What the Workspace shows: the open folder, or every saved one. */
  const savedPaths = app.preferences.workspaces.map(({ path }) => path);
  const openPaths = app.allWorkspaces ? savedPaths : [app.root].filter(Boolean);
  const scanProjectCaches = () =>
    projectCaches.scan({ workspaces: openPaths, scope: 'projects' });
  const scanCaches = () => caches.scan({ workspaces: [], scope: 'shared' });
  // What was measured inside one folder says nothing about the next one.
  useEffect(() => {
    projectCaches.clear();
    installed.clear();
  }, [openPaths.join('\n')]);

  const cleanupOverview = useCleanupOverview(
    [
      workspaceCheck({
        running: app.scanning,
        error:
          app.workspaceOperation.status === 'error'
            ? translateMessage(t, app.workspaceOperation.error)
            : null,
        reviewId: app.cleanupPlan?.reviewId ?? null,
        notice: coverageNotice(app.coverage, t),
      }),
      cacheCheck('projectCaches', projectCaches, t),
      cacheCheck('caches', caches, t),
      leftoverCheck(leftovers, t),
    ],
    [
      { run: app.handleAnalyzeWorkspace, stop: app.stopScan },
      { run: scanProjectCaches, stop: projectCaches.stop },
      { run: scanCaches, stop: caches.stop },
      { run: () => leftovers.scan(), stop: leftovers.stop },
    ],
    [app.cleanupPlan],
  );

  const securityChecks = useSequence([
    { run: app.handleSecurityScan, stop: () => app.runningCheck?.stop() },
    { run: app.handleWorkflowSecurityScan, stop: () => app.runningCheck?.stop() },
    { run: () => environment.scan(app.scopePaths), stop: environment.stop },
    { run: () => executableIntegrity.scan(defaultIntegrityTools), stop: executableIntegrity.stop },
  ]);
  /** Findings per page. Null until its check has a result. */
  const securityCounts: Record<SecuritySubView, number | null> = {
    'supply-chain': operationData(app.securityOperation)?.findings.length ?? null,
    vulnerabilities: vulnerabilities.review?.vulnerabilities.length ?? null,
    'github-actions': operationData(app.workflowOperation)?.findings.length ?? null,
    'developer-environment': environment.review?.findings.length ?? null,
    'executable-integrity':
      executableIntegrity.result?.checks.filter(({ status }) =>
        ['contentChanged', 'resolvedPathChanged'].includes(status),
      ).length ?? null,
  };

  const [workspaceSubView, setWorkspaceSubView] = useState<WorkspaceSubView>('folder');
  const workspaceState = {
    scope: app.allWorkspaces ? null : app.root,
    status: app.workspaceOperation.status,
  };
  const [shownWorkspace, setShownWorkspace] = useState(workspaceState);
  if (
    shownWorkspace.scope !== workspaceState.scope ||
    shownWorkspace.status !== workspaceState.status
  ) {
    setShownWorkspace(workspaceState);
    if (workspaceState.status === 'loading') {
      setWorkspaceSubView('artifacts');
    } else if (shownWorkspace.scope !== workspaceState.scope && workspaceSubView === 'artifacts') {
      setWorkspaceSubView('folder');
    }
  }
  // The folder that was left is not waited for.
  useEffect(() => explorations.leave(workspaceState.scope), [workspaceState.scope]);

  const onOverview = app.activeCategory === 'overview';
  const diskLayout = useDiskLayout(app.root || (app.scopePaths[0] ?? ''), onOverview, app.volume);
  const folderSize = useFolderSize(workspaceState.scope, {
    active: onOverview && openPaths.length > 0,
    // The home folder takes long, and macOS asks for access to parts of it.
    automatic:
      app.home !== null &&
      openPaths.every((path) => path !== app.home && !isBelow(app.home ?? '', path)),
    explored: explorations.of(workspaceState.scope),
  });

  function openDependencies(view: DependencySubView) {
    setDependencySubView(view);
    setWorkspaceSubView('dependencies');
    app.setActiveCategory('workspace');
  }

  /** Goes to a folder of the path in the status bar, from any page. */
  async function showFolder(path: string) {
    try {
      if (path !== app.root) {
        await app.handleOpenPath(path);
      }
    } catch (error) {
      showToast(translatePathError(t, String(error)));
      return;
    }
    // A list of the folder view is kept, and shows the other folder.
    if (folderStatus === null) {
      setWorkspaceSubView('folder');
      app.setActiveCategory('workspace');
    }
  }

  /** Opens the page where the items of a check can be reviewed and removed. */
  function openCheck(check: CleanupCheckId, path?: string) {
    if (check === 'workspace') {
      setWorkspaceSubView('artifacts');
      if (path) {
        app.openWorkspaceArtifact(path);
      } else {
        app.setActiveCategory('workspace');
      }
    } else if (check === 'projectCaches') {
      openDependencies('caches');
    } else {
      setCleanupSubView(check);
      app.setActiveCategory('caches');
    }
  }

  function openProjectPage(page: ProjectPage, root: string) {
    if (page === 'unused') {
      setUnusedProject(root);
      openDependencies('unused');
    } else if (page === 'artifact-history') {
      app.setHistorySubView('artifact-history');
      app.setActiveCategory('history');
    } else {
      app.setSecuritySubView(page);
      app.setActiveCategory('security');
    }
  }

  /** Any page that lists files can hand one over to the review. */
  function reviewRelatedFiles(path: string) {
    // The previous target must not stay on screen while this one resolves.
    related.clear();
    void related.scan(path);
    setCleanupSubView('related-files');
    app.setActiveCategory('caches');
  }

  const cleanable = [caches, projectCaches, related, leftovers];

  /** Checks again what a cleanup or a restore touched. Nothing waits for it. */
  function followChanges(readingsHold = false) {
    if (!readingsHold) {
      explorations.clear();
      folderSize.clear();
    }
    void app.refreshAfterCleanup();
    void app.updateWorkspace();
    cleanable.forEach((scan) => void scan.update());
  }

  /** `null` stands for a cleanup whose outcome is not known. */
  function handleCleanupFinished(result: CleanupResultResponse | null, readingsHold = false) {
    if (result) {
      app.dropCleaned(result);
      cleanable.forEach((scan) => scan.drop(result));
      const at = Date.now();
      const shared = downloadFolders(downloads.review);
      if (
        result.deletedPaths.some((path) =>
          shared.some(
            (folder) => path === folder || isInside(path, folder) || isInside(folder, path),
          ),
        )
      ) {
        setDownloadsDue((due) => ({ ...due, at }));
      }
      setRemoved((known) => [...known, ...result.deletedPaths.map((path) => ({ path, at }))]);
    } else {
      setDownloadsDue((due) => ({ ...due, at: Date.now() }));
    }
    followChanges(readingsHold);
  }

  const [paletteOpen, setPaletteOpen] = useState(false);
  /** What the folder view lists. The status bar shows it instead of the analysis. */
  const [folderStatus, setFolderStatus] = useState<string | null>(null);
  useShortcuts({
    onPalette: () => setPaletteOpen(true),
    onSettings: () => app.setActiveCategory('settings'),
  });

  // Another folder drops the results of this one. Between and after the steps
  // that use the folder, a sequence still counts on those results.
  const folderInUse =
    app.busyAction !== null || cleanupOverview.running || securityChecks.running;

  // Related Files looks up what belongs to a dropped item instead.
  const folderDrop = useFolderDrop({
    enabled: !(app.activeCategory === 'caches' && cleanupSubView === 'related-files'),
    busy: folderInUse,
    onOpen: app.handleOpenPath,
  });
  // The message is about one attempt, not about the next page or folder.
  useEffect(() => folderDrop.clearError(), [app.root, app.activeCategory]);

  // The global pages only read, so they start on their own. A running overview
  // check gets to the same scans by itself.
  const onCleanup = app.activeCategory === 'caches';
  const readingWaits = app.cleanupBlocked || cleanupOverview.running;
  const cachesWait = useAutomaticScan({
    shown: onCleanup && cleanupSubView === 'caches',
    blocked: readingWaits,
    scan: caches,
    start: scanCaches,
  });
  const leftoversWait = useAutomaticScan({
    shown: onCleanup && cleanupSubView === 'leftovers',
    blocked: readingWaits,
    scan: leftovers,
    start: () => leftovers.scan(),
  });
  useAutomaticScan({
    shown:
      onCleanup && cleanupSubView === 'caches' && caches.review !== null && !caches.running,
    blocked: readingWaits,
    scan: downloads,
    outdated: downloads.scannedAt !== null && downloadsDue.at > downloads.scannedAt,
    start: () => {
      // macOS asks for access to parts of the home folder, and reading all of
      // it takes long. Without it, the use of a crate stays unknown.
      const readsHome = savedPaths.some(
        (path) => path === app.home || isBelow(app.home ?? '', path),
      );
      void downloads.scan({
        workspaces: readsHome && !downloadsDue.asked ? [] : savedPaths,
        scope: 'shared',
      });
    },
  });
  function scanCachesAgain() {
    setDownloadsDue({ at: Date.now(), asked: true });
    if (downloads.running || downloads.error !== null) {
      // It starts again after the caches, also if it failed before.
      downloads.clear();
    }
    void scanCaches();
  }

  /** Every page and every check that can be started. Removing is not one of them. */
  function commands(): Command[] {
    const pages = t('Pages');
    const actions = t('Actions');
    const page = (category: SidebarCategory, title: string, open?: () => void): Command => ({
      id: `${category}-${title.replace(/\W+/g, '-')}`,
      label: t(title),
      group: open ? `${pages} · ${t(categoryConfig(category)?.title ?? '')}` : pages,
      run: () => {
        open?.();
        app.setActiveCategory(category);
      },
    });
    const busy = app.busyAction !== null;
    return [
      ...categoryConfigs.map(({ key, title }) => page(key, title)),
      ...workspaceSubViews.map(({ id, label }) =>
        page('workspace', label, () => setWorkspaceSubView(id)),
      ),
      ...cleanupSubViews.map(({ id, label }) =>
        page('caches', label, () => setCleanupSubView(id)),
      ),
      ...reportSubViews.map(({ id, label }) =>
        page('caches', label, () => {
          setCleanupSubView('other');
          setReportSubView(id);
        }),
      ),
      ...dependencySubViews.map(({ id, label }) =>
        page('workspace', label, () => openDependencies(id)),
      ),
      ...securitySubViews.map(({ id, label }) =>
        page('security', label, () => app.setSecuritySubView(id)),
      ),
      ...historySubViews.map(({ id, label }) =>
        page('history', label, () => app.setHistorySubView(id)),
      ),
      {
        id: 'analyze',
        label: t('Analyze Workspace'),
        group: actions,
        disabled: !app.canAnalyze,
        run: () => {
          app.setActiveCategory('workspace');
          void app.handleAnalyzeWorkspace();
        },
      },
      {
        id: 'scan-caches',
        label: t('Scan Caches'),
        group: actions,
        disabled: busy || caches.running,
        run: () => {
          setCleanupSubView('caches');
          app.setActiveCategory('caches');
          scanCachesAgain();
        },
      },
      {
        id: 'open-folder',
        label: t('Open Folder…'),
        group: actions,
        disabled: folderInUse,
        run: () => void app.handleBrowse(),
      },
      {
        id: 'open-trash',
        label: t('Open the Trash'),
        group: actions,
        run: () => void openTrash().catch(() => undefined),
      },
    ];
  }

  const isOutdated = (result: unknown, since: number | null) =>
    since !== null && removed.some(({ path, at }) => at > since && mentionsPath(result, path));

  const allowAll =
    app.activeCategory === 'overview' || app.activeCategory === 'workspace';
  const busyLabel =
    busyActionLabel(app.busyAction, executableIntegrity.running) ??
    (app.workspaceUpdating || cleanable.some(({ updating }) => updating)
      ? 'Checking changed items again…'
      : explorations.reading && app.activeCategory !== 'workspace'
        ? 'Reading the folder…'
        : null);
  const scanNotice = coverageNotice(app.coverage, t);
  // The Overview says it beside the check that it belongs to.
  const notice =
    app.activeCategory === 'workspace' && !app.coverage?.cancelled ? scanNotice : null;
  const statusSummary = app.analysisResult
    ? `${t(app.workspaceArtifacts.length === 1 ? '{count} artifact' : '{count} artifacts', { count: formatCount(app.workspaceArtifacts.length) })} · ${formatBytes(app.analysisResult.totalSizeBytes)}`
    : null;

  return (
    <PutBackContext.Provider
      value={() => {
        setDownloadsDue((due) => ({ ...due, at: Date.now() }));
        followChanges();
      }}
    >
      <main className="app-shell">
        <Sidebar
          entries={app.sidebarEntries}
          activeCategory={app.activeCategory}
          onCategoryChange={app.setActiveCategory}
          onOpenPalette={() => setPaletteOpen(true)}
        />

        <div className="app-main-column">
          <AppHeader
            root={app.root}
            home={app.home}
            busy={folderInUse}
            analyzing={app.scanning}
            busyLabel={busyLabel && t(busyLabel)}
            check={
              executableIntegrity.running
                ? executableIntegrity
                : (app.runningCheck ??
                  (busyLabel === 'Reading the folder…' && explorations.reading
                    ? { stop: explorations.stop, stopping: explorations.reading.stopping }
                    : null))
            }
            // On the Overview, "Check everything" includes the analysis.
            showAnalyzeAction={app.activeCategory === 'workspace'}
            canAnalyze={app.canAnalyze}
            workspaces={app.preferences.workspaces.map(({ path }) => path)}
            allWorkspaces={app.allWorkspaces}
            allowAll={allowAll}
            onSelectScope={app.handleSelectScope}
            onOpenPath={app.handleOpenPath}
            onBrowse={app.handleBrowse}
            onSaveWorkspace={app.handleSaveWorkspace}
            onAnalyzeWorkspace={app.handleAnalyzeWorkspace}
          />

          <section className="main-pane">
            {app.scanning ? (
              <ScanProgressBar
                progress={app.scanProgress}
                stopping={app.scanStopping}
                onStop={cleanupOverview.running ? cleanupOverview.stop : app.stopScan}
              />
            ) : null}
            {folderDrop.error ? (
              <div className="workspace-banner-wrap">
                <StatusBanner tone="danger" role="alert">
                  {translatePathError(t, folderDrop.error)}
                </StatusBanner>
              </div>
            ) : null}
            {app.settingsError ? (
              <div className="workspace-banner-wrap">
                <StatusBanner tone="danger" role="alert">
                  {translateMessage(t, app.settingsError)}
                </StatusBanner>
              </div>
            ) : null}
            {notice ? (
              <div className="workspace-banner-wrap">
                <StatusBanner tone="warning" role="status">
                  {notice}
                </StatusBanner>
              </div>
            ) : null}
            <ErrorBoundary key={app.activeCategory}>
              {app.activeCategory === 'overview' ? (
                <OverviewView
                  root={app.root}
                  analysisReady={app.analysisResult !== null}
                  storageSummary={app.storageSummary}
                  volume={app.volume}
                  layout={diskLayout}
                  folder={
                    // Folders on several disks have no common share.
                    openPaths.length && (!app.allWorkspaces || app.volumes.length < 2)
                      ? {
                          name: app.allWorkspaces
                            ? t(openPaths.length === 1 ? '{count} saved folder' : '{count} saved folders', {
                                count: openPaths.length,
                              })
                            : leafName(app.root),
                          size: folderSize.size,
                          onOpen: () => {
                            setWorkspaceSubView('folder');
                            app.setActiveCategory('workspace');
                          },
                        }
                      : null
                  }
                  artifacts={app.workspaceArtifacts}
                  reclaimableBytes={app.cleanupPlan?.reclaimableSizeBytes ?? 0}
                  historyEntries={app.historyEntries}
                  error={app.workspaceMessage}
                  onInspectArtifact={(path) => {
                    setWorkspaceSubView('artifacts');
                    app.openWorkspaceArtifact(path);
                  }}
                  onOpenHistory={app.openActivityHistory}
                  notice={<LowSpaceWarnings volumes={app.volumes} preferences={app.preferences} />}
                  cleanup={
                    <CleanupOverview
                      overview={cleanupOverview}
                      busy={app.busyAction !== null || !app.root}
                      onOpen={openCheck}
                    />
                  }
                >
                  <SavedWorkspaces
                    preferences={app.preferences}
                    busy={folderInUse}
                    sizeOf={folderSize.sizeOf}
                    onOpenWorkspace={app.handleSelectScope}
                    onAddFolder={(kind) => void app.handleAddFolder(kind)}
                    onChange={(change) => void app.handlePreferenceChange(change)}
                  />
                </OverviewView>
              ) : null}

              {app.activeCategory === 'workspace' && app.workspaceUpdateError ? (
                <div className="workspace-banner-wrap">
                  <UpdateNotice error={app.workspaceUpdateError} onRetry={app.updateWorkspace} />
                </div>
              ) : null}
              {app.activeCategory === 'workspace' ? (
                <WorkspaceView
                  allArtifacts={app.workspaceArtifacts}
                  artifacts={app.filteredArtifacts}
                  candidates={app.cleanupPlan?.candidates ?? []}
                  ecosystemFilter={app.ecosystemFilter}
                  onEcosystemFilterChange={app.setEcosystemFilter}
                  search={app.search}
                  onSearchChange={app.setSearch}
                  operationStatus={app.workspaceOperation.status}
                  selectedItemId={app.selectedItemId}
                  selectedPaths={app.selectedCleanupPaths}
                  deleteMode={app.deleteMode}
                  cleanupAgeDays={app.cleanupAgeDays}
                  busy={app.busyAction !== null}
                  cleanupBlocked={app.cleanupBlocked}
                  analysisReady={app.analysisResult !== null || app.workspaceArtifacts.length > 0}
                  onKeep={(path) => void app.handlePreferenceChange({ type: 'keep', path })}
                  error={app.workspaceMessage}
                  view={workspaceSubView}
                  onViewChange={setWorkspaceSubView}
                  severalFolders={app.allWorkspaces}
                  folders={
                    app.allWorkspaces || app.root ? (view, toolbar) => (
                      <FolderBrowser
                        path={app.allWorkspaces ? null : app.root}
                        view={view}
                        onViewChange={setWorkspaceSubView}
                        explorations={explorations}
                        busy={folderInUse}
                        onOpen={app.handleOpenPath}
                        onReviewRelated={reviewRelatedFiles}
                        onTrashRunning={app.setCleaning}
                        onTrashed={(result) => handleCleanupFinished(result, result !== null)}
                        toolbar={toolbar}
                        onMeasured={folderSize.keep}
                        onStatus={setFolderStatus}
                      />
                    ) : undefined
                  }
                  dependencies={
                    <ViewSwitch
                      label="Dependency views"
                      options={dependencySubViews}
                      value={dependencySubView}
                      onChange={setDependencySubView}
                    >
                      {dependencySubView === 'storage' ? (
                        <DependencyStorageView
                          outdated={isOutdated(installed.review, installed.scannedAt)}
                          scan={installed}
                          workspaces={openPaths}
                          busy={app.busyAction !== null}
                        />
                      ) : null}
                      {dependencySubView === 'caches' ? (
                        <DeveloperCacheView
                          kind="projects"
                          scan={projectCaches}
                          onScan={scanProjectCaches}
                          busy={app.cleanupBlocked || !openPaths.length}
                          list={projectCacheList}
                          onRunningChange={app.setCleaning}
                          onCleanupFinished={handleCleanupFinished}
                        />
                      ) : null}
                      {dependencySubView === 'unused' ? (
                        <UnusedDependenciesView
                          key={unusedProject}
                          root={app.root}
                          initialProject={unusedProject}
                          busy={app.busyAction !== null}
                        />
                      ) : null}
                      {dependencySubView === 'inventory' ? (
                        <DependenciesView
                          root={app.root}
                          operation={app.dependencyOperation}
                          busy={app.busyAction !== null}
                          onLoad={app.handleLoadDependencyInventory}
                          onCompare={app.handleCompareDependencyBaseline}
                          onAccept={app.handleAcceptDependencyBaseline}
                        />
                      ) : null}
                    </ViewSwitch>
                  }
                  onReviewRelated={reviewRelatedFiles}
                  projectFacts={(root) => (
                    <ProjectFacts
                      root={root}
                      artifacts={app.workspaceArtifacts}
                      snapshot={operationData(app.workspaceOperation)?.artifactSnapshot}
                      vulnerabilities={vulnerabilities.review}
                      scan={project}
                      busy={app.busyAction !== null}
                      onOpen={(page) => openProjectPage(page, root)}
                    />
                  )}
                  onSelectItem={app.setSelectedItemId}
                  onCloseInspector={() => app.setSelectedItemId(null)}
                  onSelectPaths={app.setSelectedCleanupPaths}
                  onDeleteModeChange={app.setDeleteMode}
                  onCleanupAgeChange={app.handleCleanupAgeChange}
                  onRequestCleanup={app.handleRequestCleanup}
                  goal={
                    app.cleanupPlan ? (
                      <GoalSelect
                        key={app.cleanupPlan.reviewId}
                        reviewId={app.cleanupPlan.reviewId}
                        disabled={app.busyAction !== null}
                        onSelect={app.selectCandidates}
                      />
                    ) : null
                  }
                />
              ) : null}

              {app.activeCategory === 'caches' ? (
                <div className="security-shell">
                  <SubNavTabs
                    label="Cleanup views"
                    options={cleanupSubViews}
                    value={cleanupSubView}
                    onChange={setCleanupSubView}
                  />
                  {cleanupSubView === 'caches' ? (
                    <DeveloperCacheView
                      kind="shared"
                      scan={caches}
                      onScan={scanCachesAgain}
                      waiting={cachesWait}
                      busy={app.cleanupBlocked}
                      list={cacheList}
                      onRunningChange={app.setCleaning}
                      onCleanupFinished={handleCleanupFinished}
                    >
                      <SharedDownloads scan={downloads} />
                    </DeveloperCacheView>
                  ) : null}
                  {cleanupSubView === 'related-files' ? (
                    <RelatedFilesView
                      scan={related}
                      busy={app.cleanupBlocked}
                      list={relatedList}
                      onRunningChange={app.setCleaning}
                      onCleanupFinished={handleCleanupFinished}
                    />
                  ) : null}
                  {cleanupSubView === 'leftovers' ? (
                    <LeftoversView
                      scan={leftovers}
                      waiting={leftoversWait}
                      busy={app.cleanupBlocked}
                      list={leftoverList}
                      onRunningChange={app.setCleaning}
                      onCleanupFinished={handleCleanupFinished}
                    />
                  ) : null}
                  {cleanupSubView === 'other' ? (
                    <ViewSwitch
                      label="Report views"
                      options={reportSubViews}
                      value={reportSubView}
                      onChange={setReportSubView}
                    >
                      {reportSubView === 'docker' ? (
                        <DockerView scan={docker} busy={app.busyAction !== null} />
                      ) : null}
                      {reportSubView === 'models' ? (
                        <ToolStoresView
                          outdated={isOutdated(toolStores.review, toolStores.scannedAt)}
                          scan={toolStores}
                          busy={app.busyAction !== null}
                        />
                      ) : null}
                      {reportSubView === 'old-files' ? (
                        <OldFilesView
                          outdated={isOutdated(oldFiles.review, oldFiles.scannedAt)}
                          scan={oldFiles}
                          workspaces={app.scopePaths}
                          busy={app.busyAction !== null}
                        />
                      ) : null}
                    </ViewSwitch>
                  ) : null}
                </div>
              ) : null}

              {app.activeCategory === 'security' ? (
                <div className="security-shell">
                  <SubNavTabs
                    label="Security tools"
                    options={securitySubViews.map((tab) => ({ ...tab, count: securityCounts[tab.id] }))}
                    value={app.securitySubView}
                    onChange={app.setSecuritySubView}
                    trailing={
                      securityChecks.running ? (
                        <StopButton
                          label="Stop all"
                          stopping={securityChecks.stopping}
                          onStop={securityChecks.stop}
                        />
                      ) : (
                        <IconButton
                          variant="secondary"
                          label={t('Run all checks')}
                          detail={t('Runs the four local checks one after another. Nothing is sent.')}
                          icon={<CheckListIcon />}
                          disabled={!app.canScanSecurity || environment.running || executableIntegrity.busy}
                          onClick={() => securityChecks.start()}
                        />
                      )
                    }
                  />
                  {app.securitySubView === 'supply-chain' ? (
                    <SupplyChainView
                      root={app.root}
                      operation={app.securityOperation}
                      canScan={app.canScanSecurity}
                      onScan={app.handleSecurityScan}
                    />
                  ) : null}
                  {app.securitySubView === 'vulnerabilities' ? (
                    <VulnerabilitiesView
                      root={app.root}
                      lookup={vulnerabilities}
                      options={{ root: app.root, ecosystems: ['Node', 'Rust'] }}
                      canScan={app.canScanSecurity}
                      onLookup={(consent) =>
                        vulnerabilities.scan({
                          root: app.root,
                          ecosystems: ['Node', 'Rust'],
                          consent,
                        })
                      }
                    />
                  ) : null}
                  {app.securitySubView === 'github-actions' ? (
                    <GithubActionsView
                      root={app.root}
                      operation={app.workflowOperation}
                      canScan={app.canScanWorkflows}
                      onScan={app.handleWorkflowSecurityScan}
                    />
                  ) : null}
                  {app.securitySubView === 'developer-environment' ? (
                    <DeveloperEnvironmentView
                      scan={environment}
                      folders={app.scopePaths}
                      home={app.home}
                      busy={app.busyAction !== null}
                    />
                  ) : null}
                  {app.securitySubView === 'executable-integrity' ? (
                    <ExecutableIntegrityView integrity={executableIntegrity} />
                  ) : null}
                </div>
              ) : null}

              {app.activeCategory === 'history' ? (
                <div className="history-shell">
                  <SubNavTabs
                    label="History views"
                    options={historySubViews}
                    value={app.historySubView}
                    onChange={app.setHistorySubView}
                  />
                  {app.historySubView === 'activity' ? (
                    <HistoryView
                      entries={app.historyEntries}
                      busy={app.busyAction !== null}
                      error={app.historyError}
                      damage={app.historyDamage}
                      keptAs={app.historyKeptAs}
                      onSetAside={app.handleSetAsideHistory}
                      onClearHistory={app.handleClearHistory}
                    />
                  ) : null}
                  {app.historySubView === 'artifact-history' ? (
                    <ArtifactHistoryView
                      root={app.root}
                      history={app.artifactHistory}
                      status={app.artifactHistoryStatus}
                      error={app.artifactHistoryError}
                      scanEntry={app.latestScanEntry}
                      persistenceWarning={app.artifactHistoryPersistenceWarning}
                    />
                  ) : null}
                </div>
              ) : null}
              {app.activeCategory === 'settings' ? (
                <SettingsView
                  preferences={app.preferences}
                  onChange={(change) => void app.handlePreferenceChange(change)}
                >
                  <ScopeSettings
                    preferences={app.preferences}
                    volumes={app.volumes}
                    busy={app.busyAction !== null}
                    onAddFolder={(kind) => void app.handleAddFolder(kind)}
                    onChange={(change) => void app.handlePreferenceChange(change)}
                    onRefreshVolumes={app.refreshVolumes}
                  />
                </SettingsView>
              ) : null}
            </ErrorBoundary>
          </section>

          <footer className="app-statusbar">
            <div className="breadcrumb" title={app.root}>
              {app.allWorkspaces && allowAll ? (
                <span>{t('All saved workspaces')}</span>
              ) : app.root ? (
                pathTrail(app.root).map((folder, index) => (
                  <span key={folder}>
                    {index ? <span className="breadcrumb-separator">/</span> : null}
                    {folderStatus !== null && folder === app.root ? (
                      leafName(folder)
                    ) : (
                      <button
                        type="button"
                        title={folder}
                        disabled={folderInUse}
                        onClick={() => void showFolder(folder)}
                      >
                        {leafName(folder)}
                      </button>
                    )}
                  </span>
                ))
              ) : (
                <span>{t('No workspace selected')}</span>
              )}
            </div>
            <span className="statusbar-meta" aria-live="polite">
              {folderStatus ?? statusSummary}
              {folderStatus === null ? (
                <ScanMark scan={{ review: app.coverage, running: app.scanning }} />
              ) : null}
            </span>
          </footer>
        </div>

        <ToastMessage />
        {folderDrop.dragging ? (
          <div className="folder-drop" role="status">
            <FolderArt />
            <strong>{t('Drop to open this folder')}</strong>
          </div>
        ) : null}
        {paletteOpen ? (
          <CommandPalette commands={commands()} onClose={() => setPaletteOpen(false)} />
        ) : null}
        {app.cleanupRequest ? (
          <ReviewCleanupDialog
            request={app.cleanupRequest}
            onClose={app.closeCleanupReview}
            onRunningChange={app.setCleaning}
            onFinished={handleCleanupFinished}
            onRetry={app.handleRequestCleanup}
          />
        ) : null}
      </main>
    </PutBackContext.Provider>
  );
}

/** Where the shared downloads were found, to tell when a cleanup touched them. */
function downloadFolders(downloads: DependencyStorage | null) {
  return downloads
    ? [downloads.crates.path, ...downloads.globals.map(({ path }) => path)].filter(
        (path) => path !== null,
      )
    : [];
}

function busyActionLabel(action: string | null, integrityRunning: boolean): string | null {
  if (integrityRunning) {
    return 'Inspecting executable integrity…';
  }
  switch (action) {
    case 'analyze-workspace':
      return 'Analyzing workspace…';
    case 'cleanup-execute':
      return 'Cleaning selected items…';
    case 'security-scan':
      return 'Running supply-chain scan…';
    case 'workflow-security-scan':
      return 'Scanning GitHub Actions workflows…';
    case 'dependency-load':
      return 'Loading dependency inventory…';
    case 'dependency-compare':
      return 'Comparing dependency baseline…';
    case 'dependency-accept':
      return 'Accepting dependency baseline…';
    case 'history-clear':
      return 'Clearing history…';
    default:
      return null;
  }
}
