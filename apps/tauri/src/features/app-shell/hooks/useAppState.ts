import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  analyzeWorkspace,
  cancelOperation,
  changeCleanupAge,
  changePreferences,
  acceptDependencyBaseline,
  chooseWorkspaceFolder,
  compareDependencyBaseline,
  clearActivityHistory,
  damagedActivityHistory,
  defaultRoot,
  loadArtifactSnapshotHistory,
  loadDependencyInventory,
  loadActivityHistory,
  loadPreferences,
  loadVolumes,
  refreshStorageVolume,
  resolveWorkspacePath,
  securityScan,
  setAsideActivityHistory,
  workflowSecurityScan,
} from '../../../lib/tauri';
import {
  categoryConfigs,
  type HistorySubView,
  type SecuritySubView,
  type SidebarCategory,
} from '../../../model/categories';
import { latestScanForWorkspace } from '../../../model/artifactHistory';
import {
  idleAsyncOperation,
  operationData,
  reduceAsyncOperation,
} from '../../../model/async';
import type { AsyncOperationStatus } from '../../../model/async';
import { useTranslate } from '../../../i18n/language';
import { useOperation, type Operation } from './useOperation';
import type { SidebarEntry } from '../../../components/Sidebar/Sidebar';
import type {
  ActivityRecord,
  AnalysisResponse,
  ArtifactAnalysis,
  ArtifactSnapshotHistory,
  CleanupPlanResponse,
  CleanupResultResponse,
  DeleteMode,
  DependencyInventoryResponse,
  Ecosystem,
  StorageSummary,
  SecurityScanResponse,
  VolumeStorage,
  WorkflowScanResponse,
} from '../../../types/workflow';
import type { CleanupRequest } from '../../../types/review';
import {
  emptyPreferences,
  type MountedVolume,
  type PreferenceChange,
  type Preferences,
  type ScanCoverage,
  type ScanProgress,
} from '../../../types/workspaces';
import { needsRescan } from '../../../model/review';
import { ALL_WORKSPACES, keptBy } from '../../../model/workspaces';
import {
  cleanupAgeOptions,
  defaultCleanupAgeDays,
  deleteModes,
  ecosystems,
} from '../../../types/workflow';
import {
  createWorkspaceSummary,
  filterArtifacts,
} from '../../../model/presentation';

type WorkspaceAnalysisResponse = Awaited<ReturnType<typeof analyzeWorkspace>>;

const CAPACITY_INTERVAL_MS = 60_000;

export type EcosystemFilter = Ecosystem | 'All';

export function useAppState() {
  const t = useTranslate();
  const [root, setRoot] = useState('');
  const [home, setHome] = useState<string | null>(null);
  const [preferences, setPreferences] = useState<Preferences>(emptyPreferences);
  const [volumes, setVolumes] = useState<MountedVolume[]>([]);
  const [allWorkspaces, setAllWorkspaces] = useState(false);
  const [scanProgress, setScanProgress] = useState<ScanProgress | null>(null);
  const [scanStopping, setScanStopping] = useState(false);
  const [coverage, setCoverage] = useState<ScanCoverage | null>(null);
  /** Artifacts measured by a running first scan. They cannot be cleaned yet. */
  const [liveArtifacts, setLiveArtifacts] = useState<ArtifactAnalysis[]>([]);
  const scanOperationRef = useRef<string | null>(null);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<SidebarCategory>('overview');
  const [ecosystemFilter, setEcosystemFilter] = useState<EcosystemFilter>('All');
  const [securitySubView, setSecuritySubView] = useState<SecuritySubView>('supply-chain');
  const [historySubView, setHistorySubView] = useState<HistorySubView>('activity');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [deleteMode, setDeleteMode] = useState<DeleteMode>('Trash');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  /** What the last analysis or cleanup of the workspace has to say. */
  const [workspaceMessage, setWorkspaceMessage] = useState<string | null>(null);
  /** Why saved folders and settings could not be read or changed. */
  const [settingsError, setSettingsError] = useState<string | null>(null);
  /** Why the activity could not be read or cleared. */
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResponse | null>(null);
  const [cleanupPlan, setCleanupPlan] = useState<CleanupPlanResponse | null>(null);
  const [storageSummary, setStorageSummary] = useState<StorageSummary | null>(null);
  const [volume, setVolume] = useState<VolumeStorage | null>(null);
  const [historyEntries, setHistoryEntries] = useState<ActivityRecord[]>([]);
  /** Why the saved history cannot be understood. Nothing can be recorded then. */
  const [historyDamage, setHistoryDamage] = useState<string | null>(null);
  /** Where a damaged history was kept. */
  const [historyKeptAs, setHistoryKeptAs] = useState<string | null>(null);
  const [artifactHistory, setArtifactHistory] = useState<ArtifactSnapshotHistory | null>(null);
  const [artifactHistoryStatus, setArtifactHistoryStatus] =
    useState<AsyncOperationStatus>('idle');
  const [artifactHistoryError, setArtifactHistoryError] = useState<string | null>(null);
  const [artifactHistoryPersistenceWarning, setArtifactHistoryPersistenceWarning] =
    useState<string | null>(null);
  const [selectedCleanupPaths, setSelectedCleanupPaths] = useState<string[]>([]);
  const [cleanupAgeDays, setCleanupAgeDays] = useState<number>(defaultCleanupAgeDays);
  const [cleanupRequest, setCleanupRequest] = useState<CleanupRequest | null>(null);
  const [workspaceOperation, dispatchWorkspaceOperation] = useReducer(
    reduceAsyncOperation<WorkspaceAnalysisResponse>,
    idleAsyncOperation<WorkspaceAnalysisResponse>(),
  );
  const security = useOperation<SecurityScanResponse>();
  const workflow = useOperation<WorkflowScanResponse>();
  const dependency = useOperation<DependencyInventoryResponse>();
  const workspaceRequestRef = useRef(0);
  const actionRequestRef = useRef(0);
  const artifactHistoryRequestRef = useRef(0);
  const historyRequestRef = useRef(0);
  const pathRequestRef = useRef(0);
  const busyRef = useRef(false);
  busyRef.current = busyAction !== null;
  const [artifactHistoryRefreshToken, setArtifactHistoryRefreshToken] = useState(0);

  useEffect(() => {
    Promise.all([defaultRoot(), loadPreferences()])
      .then(([homeFolder, saved]) => {
        setPreferences(saved);
        setHome(homeFolder);
        // The app opens on the saved scope, or on the home folder. It is only
        // shown: a scan always needs an explicit request.
        setRoot((current) => current || saved.workspaces[0]?.path || homeFolder || '');
        setAllWorkspaces(saved.workspaces.length > 1);
      })
      .catch((invokeError) => setSettingsError(String(invokeError)));

    void refreshHistory();
  }, []);

  // Capacity comes from the filesystem alone, so it is available before, and
  // independently of, any scan.
  useEffect(() => {
    let current = true;
    setVolume(null);
    if (root) {
      refreshStorageVolume(root)
        .then((response) => current && setVolume(response ?? null))
        .catch(() => current && setVolume(null));
    }
    return () => {
      current = false;
    };
  }, [root]);

  /** The open folder and every saved workspace. */
  const scopePaths = [
    ...new Set([root, ...preferences.workspaces.map(({ path }) => path)].filter(Boolean)),
  ];
  const volumeScope = JSON.stringify(scopePaths);

  useEffect(() => {
    let current = true;
    loadVolumes(JSON.parse(volumeScope))
      .then((loaded) => current && setVolumes(loaded))
      .catch(() => current && setVolumes([]));
    return () => {
      current = false;
    };
  }, [volumeScope]);

  // Capacity is a cheap system call. It is watched only while the window is
  // visible and the user asked for a warning. Nothing is scanned.
  const watchesCapacity = preferences.thresholds.length > 0;
  useEffect(() => {
    if (!watchesCapacity) {
      return;
    }
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadVolumes(JSON.parse(volumeScope))
          .then(setVolumes)
          .catch(() => undefined);
      }
    }, CAPACITY_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [volumeScope, watchesCapacity]);

  const showingArtifactHistory =
    activeCategory === 'history' && historySubView === 'artifact-history';

  useEffect(() => {
    const requestId = ++artifactHistoryRequestRef.current;

    if (!showingArtifactHistory || !root) {
      setArtifactHistory(null);
      setArtifactHistoryStatus('idle');
      setArtifactHistoryError(null);
      return;
    }

    setArtifactHistory(null);
    setArtifactHistoryStatus('loading');
    setArtifactHistoryError(null);

    loadArtifactSnapshotHistory(root)
      .then((response) => {
        if (requestId !== artifactHistoryRequestRef.current) {
          return;
        }

        setArtifactHistory(response);
        setArtifactHistoryStatus('success');
      })
      .catch((invokeError) => {
        if (requestId !== artifactHistoryRequestRef.current) {
          return;
        }

        setArtifactHistoryError(String(invokeError));
        setArtifactHistoryStatus('error');
      });
  }, [showingArtifactHistory, artifactHistoryRefreshToken, root]);

  const workspaceArtifacts = analysisResult?.artifacts ?? liveArtifacts;
  /** The plan with folders kept since the scan shown as protected. */
  const protectedPlan = useMemo(
    () =>
      cleanupPlan && {
        ...cleanupPlan,
        candidates: cleanupPlan.candidates.map((candidate) =>
          !candidate.blocked && keptBy(candidate.path, preferences.kept)
            ? { ...candidate, blocked: 'You marked this folder as Keep.' }
            : candidate,
        ),
      },
    [cleanupPlan, preferences.kept],
  );
  const filteredArtifacts = useMemo(
    () => filterArtifacts(workspaceArtifacts, search),
    [workspaceArtifacts, search],
  );

  useEffect(() => {
    if (!selectedItemId) {
      return;
    }

    const visibleInFilter = filteredArtifacts.some(
      (artifact) =>
        artifact.path === selectedItemId &&
        (ecosystemFilter === 'All' || artifact.ecosystem === ecosystemFilter),
    );
    if (!visibleInFilter) {
      setSelectedItemId(null);
    }
  }, [ecosystemFilter, filteredArtifacts, selectedItemId]);

  const summary = useMemo(
    () => createWorkspaceSummary(workspaceArtifacts, cleanupPlan?.reclaimableSizeBytes ?? 0),
    [workspaceArtifacts, cleanupPlan?.reclaimableSizeBytes],
  );

  const sidebarEntries = useMemo<SidebarEntry[]>(
    () =>
      categoryConfigs.map((config) => ({
        ...config,
        count:
          config.key === 'workspace' && analysisResult !== null
            ? workspaceArtifacts.length
            : config.key === 'history'
              ? historyEntries.length
              : null,
      })),
    [analysisResult, historyEntries.length, workspaceArtifacts.length],
  );

  const canAnalyze = busyAction === null && root.length > 0;
  const canScanWorkflows = busyAction === null && root.length > 0;
  const canReviewCleanup =
    busyAction === null && cleanupPlan !== null && selectedCleanupPaths.length > 0;

  async function runAction(
    action: string,
    setMessage: (message: string | null) => void,
    runner: () => Promise<void>,
  ) {
    const requestId = ++actionRequestRef.current;
    setBusyAction(action);
    setMessage(null);

    try {
      await runner();
    } catch (invokeError) {
      if (requestId === actionRequestRef.current) {
        setMessage(String(invokeError));
        await refreshHistory();
      }
    } finally {
      if (requestId === actionRequestRef.current) {
        setBusyAction(null);
      }
    }
  }

  /** Runs a check that keeps its own result, error, and Stop. */
  async function runCheck<T>(
    action: string,
    operation: Operation<T>,
    start: (operationId: string) => Promise<T>,
    warnings?: (data: T) => string[],
  ) {
    if (busyAction !== null || !root) {
      return 'outdated';
    }
    const requestId = ++actionRequestRef.current;
    setBusyAction(action);
    try {
      return await operation.run(start, warnings);
    } finally {
      if (requestId === actionRequestRef.current) {
        setBusyAction(null);
      }
    }
  }

  function handleRootChange(nextRoot: string) {
    if (nextRoot === root && !allWorkspaces) {
      return;
    }

    setAllWorkspaces(false);
    resetWorkspaceState(nextRoot);
  }

  function handleSelectScope(scope: string) {
    if (busyAction !== null) {
      return;
    }
    if (scope !== ALL_WORKSPACES) {
      handleRootChange(scope);
    } else if (!allWorkspaces) {
      setAllWorkspaces(true);
      resetWorkspaceState(root);
    }
  }

  /** Opens a typed path. Rejects, and keeps the open folder, if it is invalid. */
  async function handleOpenPath(path: string) {
    if (busyRef.current) {
      return;
    }
    const requestId = ++pathRequestRef.current;
    const resolved = await resolveWorkspacePath(path);
    // Another folder or an operation may have started in the meantime.
    if (requestId === pathRequestRef.current && !busyRef.current) {
      handleRootChange(resolved);
    }
  }

  async function handleBrowse() {
    const selected = await chooseWorkspaceFolder(root || undefined, t('Choose Workspace'));
    if (selected) {
      await handleOpenPath(selected);
    }
  }

  async function handleSaveWorkspace() {
    if (busyAction === null && root) {
      await handlePreferenceChange({ type: 'addWorkspace', path: root });
    }
  }

  function resetWorkspaceState(nextRoot: string) {
    pathRequestRef.current += 1;
    setCoverage(null);
    setLiveArtifacts([]);
    setScanProgress(null);
    workspaceRequestRef.current += 1;
    dispatchWorkspaceOperation({
      type: 'invalidate',
      requestId: workspaceRequestRef.current,
    });
    security.invalidate();
    workflow.invalidate();
    dependency.invalidate();
    actionRequestRef.current += 1;
    setRoot(nextRoot);
    setWorkspaceMessage(null);
    setAnalysisResult(null);
    setCleanupPlan(null);
    setStorageSummary(null);
    setArtifactHistory(null);
    setArtifactHistoryStatus('idle');
    setArtifactHistoryError(null);
    setArtifactHistoryPersistenceWarning(null);
    artifactHistoryRequestRef.current += 1;
    setSelectedCleanupPaths([]);
    setSelectedItemId(null);
    setCleanupRequest(null);
    setSearch('');
    setEcosystemFilter('All');
    setBusyAction(null);
  }

  async function handlePreferenceChange(change: PreferenceChange) {
    setSettingsError(null);
    try {
      const saved = await changePreferences(change);
      setPreferences(saved);
      if (saved.workspaces.length < 2) {
        setAllWorkspaces(false);
      }
      return saved;
    } catch (invokeError) {
      setSettingsError(String(invokeError));
      return null;
    }
  }

  async function handleAddFolder(type: 'addWorkspace' | 'addExclusion' | 'keep') {
    if (busyAction !== null) {
      return;
    }

    try {
      const selected = await chooseWorkspaceFolder(
        root || undefined,
        t(
          type === 'addWorkspace'
            ? 'Choose Workspace'
            : type === 'keep'
              ? 'Choose a Folder to Keep'
              : 'Choose a Folder to Exclude',
        ),
      );
      if (!selected) {
        return;
      }
      const known = new Set(preferences.workspaces.map(({ path }) => path));
      const saved = await handlePreferenceChange({ type, path: selected });
      if (type === 'addWorkspace' && saved) {
        // Core stores the resolved path, which can differ from the chosen one.
        const added = saved.workspaces.find(({ path }) => !known.has(path))?.path ?? selected;
        handleRootChange(added);
      }
    } catch (invokeError) {
      setSettingsError(String(invokeError));
    }
  }

  function refreshVolumes() {
    loadVolumes(JSON.parse(volumeScope))
      .then(setVolumes)
      .catch(() => setVolumes([]));
  }

  function stopScan() {
    if (scanOperationRef.current) {
      setScanStopping(true);
      void cancelOperation(scanOperationRef.current).catch(() => setScanStopping(false));
    }
  }

  async function handleAnalyzeWorkspace() {
    if (!canAnalyze) {
      return;
    }

    await analyzeWorkspaceWithPolicy(cleanupAgeDays, true, true);
  }

  async function handleSecurityScan() {
    const outcome = await runCheck(
      'security-scan',
      security,
      (operationId) => securityScan({ root, ecosystems: [...ecosystems] }, operationId),
      ({ historyWarning }) => (historyWarning ? [historyWarning] : []),
    );
    // A finished or failed scan is recorded. A stopped one is not.
    if (outcome === 'success' || outcome === 'error') {
      await refreshHistory();
    }
  }

  async function handleWorkflowSecurityScan() {
    await runCheck(
      'workflow-security-scan',
      workflow,
      (operationId) => workflowSecurityScan({ root, ecosystems: [] }, operationId),
      ({ notices }) => notices.map((notice) => notice.reason),
    );
  }

  function analysisScope() {
    return {
      root,
      ...(allWorkspaces ? { roots: preferences.workspaces.map(({ path }) => path) } : undefined),
      ecosystems: [...ecosystems],
    };
  }

  /** Measures the workspace. The progress is shown and the scan can be stopped. */
  async function runScan(
    requestId: number,
    options: Pick<
      Parameters<typeof analyzeWorkspace>[0],
      'cleanupAgeDays' | 'recordHistory' | 'recordArtifactSnapshot'
    >,
  ) {
    const operationId = crypto.randomUUID();
    scanOperationRef.current = operationId;
    setScanStopping(false);
    setScanProgress(null);
    setLiveArtifacts([]);
    try {
      return await analyzeWorkspace({ ...analysisScope(), ...options }, operationId, (progress) => {
        if (requestId !== workspaceRequestRef.current) {
          return;
        }
        setScanProgress(progress);
        if (progress.measured.length) {
          setLiveArtifacts((current) => [...current, ...progress.measured]);
        }
      });
    } finally {
      if (scanOperationRef.current === operationId) {
        scanOperationRef.current = null;
        setScanStopping(false);
        setScanProgress(null);
        setLiveArtifacts([]);
      }
    }
  }

  function showAnalysis(response: WorkspaceAnalysisResponse) {
    setAnalysisResult(response.analysis);
    setCleanupPlan(response.cleanupPlan);
    setStorageSummary(response.storageSummary);
    setCoverage(response.coverage ?? null);
  }

  /** Selects what is recommended and keeps an open artifact that still exists. */
  function selectRecommended({ analysis, cleanupPlan: plan }: WorkspaceAnalysisResponse) {
    setSelectedCleanupPaths(
      plan.candidates
        .filter((candidate) => candidate.selectedByDefault)
        .map((candidate) => candidate.path),
    );
    setSelectedItemId((current) =>
      current && analysis.artifacts.some((artifact) => artifact.path === current) ? current : null,
    );
  }

  async function analyzeWorkspaceWithPolicy(
    policyAgeDays: number,
    recordHistory: boolean,
    recordArtifactSnapshot: boolean,
  ) {
    await runAction('analyze-workspace', setWorkspaceMessage, async () => {
      const requestId = ++workspaceRequestRef.current;
      dispatchWorkspaceOperation({ type: 'start', requestId });

      try {
        const response = await runScan(requestId, {
          cleanupAgeDays: policyAgeDays,
          recordHistory,
          recordArtifactSnapshot,
        });
        const warnings = [
          response.analysis.historyWarning,
          response.artifactSnapshotWarning,
        ].filter((warning): warning is string => Boolean(warning));

        dispatchWorkspaceOperation({ type: 'success', requestId, data: response, warnings });

        if (requestId !== workspaceRequestRef.current) {
          return;
        }

        showAnalysis(response);
        selectRecommended(response);
        if (recordArtifactSnapshot) {
          setArtifactHistoryPersistenceWarning(warnings.join(' ') || null);
          setArtifactHistoryRefreshToken((current) => current + 1);
        }
        setCleanupAgeDays(policyAgeDays);
        setWorkspaceMessage(warnings.join(' ') || null);
        refreshVolumes();
        const [, saved] = await Promise.all([
          refreshHistory(),
          // Holds the time and size of the scan that just finished.
          loadPreferences().catch((invokeError) => {
            setSettingsError(String(invokeError));
            return null;
          }),
        ]);
        if (saved && requestId === workspaceRequestRef.current) {
          setPreferences(saved);
        }
      } catch (invokeError) {
        dispatchWorkspaceOperation({
          type: 'error',
          requestId,
          error: String(invokeError),
        });
        throw invokeError;
      }
    });
  }

  async function handleCleanupAgeChange(nextAgeDays: number) {
    if (!cleanupAgeOptions.includes(nextAgeDays as (typeof cleanupAgeOptions)[number])) {
      return;
    }

    if (nextAgeDays === cleanupAgeDays) {
      return;
    }

    if (!analysisResult || !cleanupPlan) {
      setCleanupAgeDays(nextAgeDays);
      return;
    }

    if (await recommendAgain(cleanupPlan.reviewId, nextAgeDays)) {
      return;
    }
    // Only a new scan can say it when the last one is no longer available.
    await analyzeWorkspaceWithPolicy(nextAgeDays, false, false);
  }

  /** Uses the sizes and ages that are known. Nothing is read again. */
  async function recommendAgain(reviewId: string, ageDays: number): Promise<boolean> {
    const requestId = ++workspaceRequestRef.current;
    setBusyAction('change-cleanup-age');
    try {
      const response = await changeCleanupAge(reviewId, ageDays);
      if (requestId === workspaceRequestRef.current) {
        dispatchWorkspaceOperation({ type: 'success', requestId, data: response });
        showAnalysis(response);
        selectRecommended(response);
        setCleanupAgeDays(ageDays);
      }
      return true;
    } catch {
      return requestId !== workspaceRequestRef.current;
    } finally {
      if (requestId === workspaceRequestRef.current) {
        setBusyAction(null);
      }
    }
  }

  async function handleLoadDependencyInventory() {
    await runCheck('dependency-load', dependency, (operationId) =>
      loadDependencyInventory({ root, ecosystems: ['Node', 'Rust'] }, operationId),
    );
  }

  async function handleCompareDependencyBaseline() {
    await runCheck('dependency-compare', dependency, (operationId) =>
      compareDependencyBaseline({ root, ecosystems: ['Node', 'Rust'] }, operationId),
    );
  }

  async function handleAcceptDependencyBaseline() {
    const result = operationData(dependency.state);
    if (!result) {
      return;
    }

    await runCheck('dependency-accept', dependency, () =>
      acceptDependencyBaseline({
        root,
        ecosystems: ['Node', 'Rust'],
        expectedInventoryFingerprint: result.inventoryFingerprint,
      }),
    );
  }

  async function handleClearHistory() {
    if (busyAction !== null) {
      return;
    }

    const requestId = ++actionRequestRef.current;
    setBusyAction('history-clear');
    setHistoryError(null);

    try {
      await clearActivityHistory();
      if (requestId === actionRequestRef.current) {
        historyRequestRef.current += 1;
        setHistoryEntries([]);
      }
    } catch (invokeError) {
      if (requestId === actionRequestRef.current) {
        setHistoryError(String(invokeError));
      }
      throw invokeError;
    } finally {
      if (requestId === actionRequestRef.current) {
        setBusyAction(null);
      }
    }
  }

  /** Reads the activity again. A failure is only about the history page. */
  async function refreshHistory() {
    const requestId = ++historyRequestRef.current;
    const isCurrent = () => requestId === historyRequestRef.current;
    try {
      const entries = await loadActivityHistory();
      if (isCurrent()) {
        setHistoryEntries(entries);
        setHistoryDamage(null);
        setHistoryError(null);
      }
    } catch (invokeError) {
      const damage = await damagedActivityHistory().catch(() => null);
      if (isCurrent()) {
        setHistoryDamage(damage);
        // Damage is explained on its own, together with the way out.
        setHistoryError(damage ? null : String(invokeError));
      }
    }
  }

  // An item can be put back from the result of a cleanup on any page.
  useEffect(() => {
    if (activeCategory === 'history') {
      void refreshHistory();
    }
    // It belongs to the page where the change was tried.
    setSettingsError(null);
  }, [activeCategory]);

  /** Keeps the damaged history under another name and starts a new one. */
  async function handleSetAsideHistory() {
    if (busyAction !== null) {
      return;
    }
    await runAction('history-recover', setHistoryError, async () => {
      setHistoryKeptAs(await setAsideActivityHistory());
      await refreshHistory();
    });
  }

  function toggleCleanupPath(path: string) {
    setSelectedCleanupPaths((current) =>
      current.includes(path) ? current.filter((value) => value !== path) : [...current, path],
    );
  }

  /** Replaces the selection. Filters are cleared so that all of it is visible. */
  function selectCandidates(candidateIds: string[]) {
    setSearch('');
    setEcosystemFilter('All');
    setSelectedCleanupPaths(
      (protectedPlan?.candidates ?? [])
        .filter(({ id }) => candidateIds.includes(id))
        .map(({ path }) => path),
    );
  }

  function openWorkspaceArtifact(path: string) {
    setSearch('');
    setEcosystemFilter('All');
    setSelectedItemId(path);
    setActiveCategory('workspace');
  }

  function openActivityHistory() {
    setHistorySubView('activity');
    setActiveCategory('history');
  }

  function handleRequestCleanup(paths: string[]) {
    if (busyAction !== null || protectedPlan === null) {
      return;
    }

    const candidateIds = protectedPlan.candidates
      .filter((candidate) => paths.includes(candidate.path) && !candidate.blocked)
      .map((candidate) => candidate.id);
    if (!candidateIds.length) {
      return;
    }

    setCleanupRequest({ reviewId: protectedPlan.reviewId, candidateIds, mode: deleteMode });
  }

  function handleCleanupRunningChange(running: boolean) {
    setBusyAction(running ? 'cleanup-execute' : null);
  }

  /** Reloads capacity and history, which every kind of cleanup changes. */
  async function refreshAfterCleanup(): Promise<VolumeStorage | null> {
    refreshVolumes();
    const [refreshedVolume] = await Promise.all([
      root ? refreshStorageVolume(root).catch(() => null) : null,
      refreshHistory(),
    ]);
    if (refreshedVolume) {
      setVolume(refreshedVolume);
    }
    return refreshedVolume;
  }

  /**
   * Sizes of artifacts that share files cannot be subtracted from a total that
   * counts each file once. Only a new measurement gives the right total.
   */
  async function refreshSharedTotals(removed: ReadonlySet<string>) {
    const shared = analysisResult?.artifacts.some(
      (artifact) => removed.has(artifact.path) && artifact.footprint?.externallyLinkedBytes,
    );
    if (!shared) {
      return;
    }
    const requestId = ++workspaceRequestRef.current;
    // The cleanup that led here clears this when it is over.
    setBusyAction('measure-again');
    try {
      const response = await runScan(requestId, {
        cleanupAgeDays,
        recordHistory: false,
        recordArtifactSnapshot: false,
      });
      if (requestId !== workspaceRequestRef.current) {
        return;
      }
      // A stopped scan knows only a part. The earlier list stays instead.
      if (response.coverage?.cancelled) {
        setWorkspaceMessage(
          'Sizes were not measured again, so files that several folders share may be counted wrong. Analyze the workspace again for current sizes.',
        );
        return;
      }
      showAnalysis(response);
      const available = new Set(response.cleanupPlan.candidates.map(({ path }) => path));
      setSelectedCleanupPaths((current) => current.filter((path) => available.has(path)));
    } catch (invokeError) {
      if (requestId === workspaceRequestRef.current) {
        setWorkspaceMessage(`Sizes could not be measured again: ${String(invokeError)}`);
      }
    }
  }

  async function handleCleanupFinished(result: CleanupResultResponse) {
    const refreshedVolume = await refreshAfterCleanup();
    const removed = new Set(result.deletedPaths);
    const removedCandidates = (cleanupPlan?.candidates ?? []).filter((candidate) =>
      removed.has(candidate.path),
    );
    const totalBytes = (candidates: typeof removedCandidates) =>
      candidates.reduce((total, candidate) => total + candidate.sizeBytes, 0);
    const removedBytes = totalBytes(removedCandidates);
    const removedRecommendedBytes = totalBytes(
      removedCandidates.filter((candidate) => candidate.selectedByDefault),
    );

    setWorkspaceMessage(
      needsRescan(result)
        ? 'Some items changed while they were being reviewed. Analyze the workspace again for current sizes.'
        : null,
    );
    setCleanupPlan((current) =>
      current
        ? {
            ...current,
            candidates: current.candidates.filter((candidate) => !removed.has(candidate.path)),
            reclaimableSizeBytes: Math.max(
              0,
              current.reclaimableSizeBytes - removedRecommendedBytes,
            ),
          }
        : current,
    );
    setAnalysisResult((current) => {
      if (!current) {
        return current;
      }
      const artifacts = current.artifacts.filter((artifact) => !removed.has(artifact.path));
      return {
        ...current,
        artifacts,
        totalSizeBytes: artifacts.reduce((total, artifact) => total + artifact.sizeBytes, 0),
      };
    });
    setStorageSummary((current) => {
      if (current?.status !== 'available') {
        return current;
      }
      const detectedDevelopmentBytes = Math.max(
        0,
        current.detectedDevelopmentBytes - removedBytes,
      );
      const next = { ...current, ...refreshedVolume, detectedDevelopmentBytes };
      return {
        ...next,
        detectedSharePercent:
          next.usedBytes > 0 ? (detectedDevelopmentBytes / next.usedBytes) * 100 : null,
        recommendedBytes: Math.max(0, current.recommendedBytes - removedRecommendedBytes),
      };
    });
    setSelectedCleanupPaths((current) => current.filter((path) => !removed.has(path)));
    setSelectedItemId(null);
    await refreshSharedTotals(removed);
  }

  const stoppable: Record<string, Pick<Operation<unknown>, 'stop' | 'stopping'>> = {
    'security-scan': security,
    'workflow-security-scan': workflow,
    'dependency-load': dependency,
    'dependency-compare': dependency,
  };
  const runningCheck = busyAction ? (stoppable[busyAction] ?? null) : null;

  return {
    root,
    home,
    search,
    activeCategory,
    ecosystemFilter,
    securitySubView,
    historySubView,
    selectedItemId,
    deleteMode,
    busyAction,
    workspaceMessage,
    settingsError,
    historyError,
    analysisResult,
    cleanupPlan: protectedPlan,
    storageSummary,
    volume,
    volumes,
    preferences,
    scopePaths,
    allWorkspaces,
    coverage,
    scanning: busyAction === 'analyze-workspace' || busyAction === 'measure-again',
    scanProgress,
    scanStopping,
    selectedCleanupPaths,
    cleanupAgeDays,
    sidebarEntries,
    workspaceArtifacts,
    filteredArtifacts,
    historyEntries,
    historyDamage,
    historyKeptAs,
    artifactHistory,
    artifactHistoryStatus,
    artifactHistoryError,
    artifactHistoryPersistenceWarning,
    latestScanEntry: latestScanForWorkspace(historyEntries, root),
    cleanupRequest,
    workspaceOperation,
    securityOperation: security.state,
    canScanSecurity: busyAction === null && root.length > 0,
    dependencyOperation: dependency.state,
    workflowOperation: workflow.state,
    /** The running check that can be stopped from the header. */
    runningCheck,
    canAnalyze,
    canScanWorkflows,
    canReviewCleanup,
    summary,
    deleteModes,
    setSearch,
    setActiveCategory,
    setEcosystemFilter,
    setSecuritySubView,
    setHistorySubView,
    setSelectedItemId,
    setDeleteMode,
    closeCleanupReview: () => setCleanupRequest(null),
    toggleCleanupPath,
    selectCandidates,
    openWorkspaceArtifact,
    openActivityHistory,
    refreshHistory,
    handleRootChange,
    handleSelectScope,
    handleOpenPath,
    handleBrowse,
    handleSaveWorkspace,
    handleAddFolder,
    handlePreferenceChange,
    refreshVolumes,
    stopScan,
    handleAnalyzeWorkspace,
    handleSecurityScan,
    handleWorkflowSecurityScan,
    handleCleanupAgeChange,
    handleLoadDependencyInventory,
    handleCompareDependencyBaseline,
    handleAcceptDependencyBaseline,
    handleClearHistory,
    handleSetAsideHistory,
    handleRequestCleanup,
    handleCleanupRunningChange,
    handleCleanupFinished,
    refreshAfterCleanup,
  };
}
