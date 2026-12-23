import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  analyzeWorkspace,
  acceptDependencyBaseline,
  chooseWorkspaceFolder,
  compareDependencyBaseline,
  clearActivityHistory,
  defaultRoot,
  loadArtifactSnapshotHistory,
  loadDependencyInventory,
  loadActivityHistory,
  refreshStorageVolume,
  securityScan,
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
  reduceAsyncOperation,
} from '../../../model/async';
import type { AsyncOperationStatus } from '../../../model/async';
import type { SidebarEntry } from '../../../components/Sidebar/Sidebar';
import type {
  ActivityRecord,
  AnalysisResponse,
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
import { needsRescan } from '../../../model/review';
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

export type EcosystemFilter = Ecosystem | 'All';

export function useAppState() {
  const [root, setRoot] = useState('');
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<SidebarCategory>('overview');
  const [ecosystemFilter, setEcosystemFilter] = useState<EcosystemFilter>('All');
  const [securitySubView, setSecuritySubView] = useState<SecuritySubView>('supply-chain');
  const [historySubView, setHistorySubView] = useState<HistorySubView>('activity');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [deleteMode, setDeleteMode] = useState<DeleteMode>('Trash');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResponse | null>(null);
  const [cleanupPlan, setCleanupPlan] = useState<CleanupPlanResponse | null>(null);
  const [storageSummary, setStorageSummary] = useState<StorageSummary | null>(null);
  const [volume, setVolume] = useState<VolumeStorage | null>(null);
  const [dependencyResult, setDependencyResult] = useState<DependencyInventoryResponse | null>(null);
  const [historyEntries, setHistoryEntries] = useState<ActivityRecord[]>([]);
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
  const [securityOperation, dispatchSecurityOperation] = useReducer(
    reduceAsyncOperation<SecurityScanResponse>,
    idleAsyncOperation<SecurityScanResponse>(),
  );
  const securityRequestRef = useRef(0);
  const [dependencyOperation, dispatchDependencyOperation] = useReducer(
    reduceAsyncOperation<DependencyInventoryResponse>,
    idleAsyncOperation<DependencyInventoryResponse>(),
  );
  const [workflowOperation, dispatchWorkflowOperation] = useReducer(
    reduceAsyncOperation<WorkflowScanResponse>,
    idleAsyncOperation<WorkflowScanResponse>(),
  );
  const workspaceRequestRef = useRef(0);
  const dependencyRequestRef = useRef(0);
  const workflowRequestRef = useRef(0);
  const actionRequestRef = useRef(0);
  const artifactHistoryRequestRef = useRef(0);
  const [artifactHistoryRefreshToken, setArtifactHistoryRefreshToken] = useState(0);

  useEffect(() => {
    defaultRoot()
      .then((path) => setRoot((current) => current || path))
      .catch((invokeError) => setError(String(invokeError)));

    loadActivityHistory()
      .then(setHistoryEntries)
      .catch((invokeError) => setError(String(invokeError)));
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

  const workspaceArtifacts = analysisResult?.artifacts ?? [];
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

  async function runAction(action: string, runner: () => Promise<void>) {
    const requestId = ++actionRequestRef.current;
    setBusyAction(action);
    setError(null);

    try {
      await runner();
    } catch (invokeError) {
      if (requestId === actionRequestRef.current) {
        setError(String(invokeError));

        const refreshedHistory = await loadActivityHistory().catch(() => null);
        if (requestId === actionRequestRef.current && refreshedHistory) {
          setHistoryEntries(refreshedHistory);
        }
      }
    } finally {
      if (requestId === actionRequestRef.current) {
        setBusyAction(null);
      }
    }
  }

  function handleRootChange(nextRoot: string) {
    if (nextRoot === root) {
      return;
    }

    workspaceRequestRef.current += 1;
    dispatchWorkspaceOperation({
      type: 'invalidate',
      requestId: workspaceRequestRef.current,
    });
    securityRequestRef.current += 1;
    dispatchSecurityOperation({
      type: 'invalidate',
      requestId: securityRequestRef.current,
    });
    workflowRequestRef.current += 1;
    dispatchWorkflowOperation({
      type: 'invalidate',
      requestId: workflowRequestRef.current,
    });
    actionRequestRef.current += 1;
    dependencyRequestRef.current += 1;
    dispatchDependencyOperation({
      type: 'invalidate',
      requestId: dependencyRequestRef.current,
    });
    setDependencyResult(null);
    setRoot(nextRoot);
    setError(null);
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

  async function handleChooseWorkspace() {
    if (busyAction !== null) {
      return;
    }

    try {
      const selected = await chooseWorkspaceFolder(root || undefined);
      if (selected) {
        handleRootChange(selected);
      }
    } catch (invokeError) {
      setError(String(invokeError));
    }
  }

  async function handleAnalyzeWorkspace() {
    if (!canAnalyze) {
      return;
    }

    await analyzeWorkspaceWithPolicy(cleanupAgeDays, true, true);
  }

  async function handleSecurityScan() {
    if (busyAction !== null || !root) {
      return;
    }

    await runAction('security-scan', async () => {
      const requestId = ++securityRequestRef.current;
      dispatchSecurityOperation({ type: 'start', requestId });

      try {
        const response = await securityScan({
          root,
          ecosystems: [...ecosystems],
        });

        dispatchSecurityOperation({
          type: 'success',
          requestId,
          data: response,
          warnings: response.historyWarning ? [response.historyWarning] : [],
        });

        if (requestId !== securityRequestRef.current) {
          return;
        }

        const refreshedHistory = await loadActivityHistory();
        if (requestId === securityRequestRef.current) {
          setHistoryEntries(refreshedHistory);
        }
      } catch (invokeError) {
        dispatchSecurityOperation({
          type: 'error',
          requestId,
          error: String(invokeError),
        });
        throw invokeError;
      }
    });
  }

  async function handleWorkflowSecurityScan() {
    if (busyAction !== null || !root) {
      return;
    }

    await runAction('workflow-security-scan', async () => {
      const requestId = ++workflowRequestRef.current;
      dispatchWorkflowOperation({ type: 'start', requestId });

      try {
        const response = await workflowSecurityScan({
          root,
          ecosystems: [],
        });

        dispatchWorkflowOperation({
          type: 'success',
          requestId,
          data: response,
          warnings: response.notices.map((notice) => notice.reason),
        });
      } catch (invokeError) {
        dispatchWorkflowOperation({
          type: 'error',
          requestId,
          error: String(invokeError),
        });
        throw invokeError;
      }
    });
  }

  async function analyzeWorkspaceWithPolicy(
    policyAgeDays: number,
    recordHistory: boolean,
    recordArtifactSnapshot: boolean,
  ) {
    await runAction('analyze-workspace', async () => {
      const requestId = ++workspaceRequestRef.current;
      dispatchWorkspaceOperation({ type: 'start', requestId });

      try {
        const response = await analyzeWorkspace({
          root,
          ecosystems: [...ecosystems],
          cleanupAgeDays: policyAgeDays,
          recordHistory,
          recordArtifactSnapshot,
        });

        dispatchWorkspaceOperation({
          type: 'success',
          requestId,
          data: response,
          warnings: [response.analysis.historyWarning, response.artifactSnapshotWarning].filter(
            (warning): warning is string => Boolean(warning),
          ),
        });

        if (requestId !== workspaceRequestRef.current) {
          return;
        }

        setAnalysisResult(response.analysis);
        setCleanupPlan(response.cleanupPlan);
        setStorageSummary(response.storageSummary);
        if (recordArtifactSnapshot) {
          setArtifactHistoryPersistenceWarning(
            [response.analysis.historyWarning, response.artifactSnapshotWarning]
              .filter((warning): warning is string => Boolean(warning))
              .join(' ') || null,
          );
          setArtifactHistoryRefreshToken((current) => current + 1);
        }
        setSelectedCleanupPaths(
          response.cleanupPlan.candidates
            .filter((candidate) => candidate.selectedByDefault)
            .map((candidate) => candidate.path),
        );
        setSelectedItemId((current) =>
          current && response.analysis.artifacts.some((artifact) => artifact.path === current)
            ? current
            : null,
        );
        setCleanupAgeDays(policyAgeDays);
        setError(
          [response.analysis.historyWarning, response.artifactSnapshotWarning]
            .filter((warning): warning is string => Boolean(warning))
            .join(' ') || null,
        );
        const refreshedHistory = await loadActivityHistory();
        if (requestId !== workspaceRequestRef.current) {
          return;
        }
        setHistoryEntries(refreshedHistory);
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

    if (!analysisResult) {
      setCleanupAgeDays(nextAgeDays);
      return;
    }

    await analyzeWorkspaceWithPolicy(nextAgeDays, false, false);
  }

  async function runDependencyAction(
    action: string,
    operation: () => Promise<DependencyInventoryResponse>,
  ) {
    if (busyAction !== null || !root) {
      return;
    }

    const requestId = ++dependencyRequestRef.current;
    setBusyAction(action);
    setError(null);
    dispatchDependencyOperation({ type: 'start', requestId });

    try {
      const response = await operation();
      if (requestId !== dependencyRequestRef.current) {
        return;
      }

      setDependencyResult(response);
      dispatchDependencyOperation({ type: 'success', requestId, data: response });
    } catch (invokeError) {
      if (requestId === dependencyRequestRef.current) {
        dispatchDependencyOperation({
          type: 'error',
          requestId,
          error: String(invokeError),
        });
        setError(String(invokeError));
      }
    } finally {
      if (requestId === dependencyRequestRef.current) {
        setBusyAction(null);
      }
    }
  }

  async function handleLoadDependencyInventory() {
    await runDependencyAction('dependency-load', () =>
      loadDependencyInventory({ root, ecosystems: ['Node', 'Rust'] }),
    );
  }

  async function handleCompareDependencyBaseline() {
    await runDependencyAction('dependency-compare', () =>
      compareDependencyBaseline({ root, ecosystems: ['Node', 'Rust'] }),
    );
  }

  async function handleAcceptDependencyBaseline() {
    if (!dependencyResult) {
      return;
    }

    await runDependencyAction('dependency-accept', () =>
      acceptDependencyBaseline({
        root,
        ecosystems: ['Node', 'Rust'],
        expectedInventoryFingerprint: dependencyResult.inventoryFingerprint,
      }),
    );
  }

  async function handleClearHistory() {
    if (busyAction !== null) {
      return;
    }

    const requestId = ++actionRequestRef.current;
    setBusyAction('history-clear');
    setError(null);

    try {
      await clearActivityHistory();
      if (requestId === actionRequestRef.current) {
        setHistoryEntries([]);
      }
    } catch (invokeError) {
      if (requestId === actionRequestRef.current) {
        setError(String(invokeError));
      }
      throw invokeError;
    } finally {
      if (requestId === actionRequestRef.current) {
        setBusyAction(null);
      }
    }
  }

  function toggleCleanupPath(path: string) {
    setSelectedCleanupPaths((current) =>
      current.includes(path) ? current.filter((value) => value !== path) : [...current, path],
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
    if (busyAction !== null || cleanupPlan === null) {
      return;
    }

    const candidateIds = cleanupPlan.candidates
      .filter((candidate) => paths.includes(candidate.path) && !candidate.blocked)
      .map((candidate) => candidate.id);
    if (!candidateIds.length) {
      return;
    }

    setCleanupRequest({ reviewId: cleanupPlan.reviewId, candidateIds, mode: deleteMode });
  }

  function handleCleanupRunningChange(running: boolean) {
    setBusyAction(running ? 'cleanup-execute' : null);
  }

  /** Reloads capacity and history, which every kind of cleanup changes. */
  async function refreshAfterCleanup(): Promise<VolumeStorage | null> {
    const [refreshedVolume, refreshedHistory] = await Promise.all([
      root ? refreshStorageVolume(root).catch(() => null) : null,
      loadActivityHistory().catch(() => null),
    ]);
    if (refreshedVolume) {
      setVolume(refreshedVolume);
    }
    if (refreshedHistory) {
      setHistoryEntries(refreshedHistory);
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
    try {
      const response = await analyzeWorkspace({
        root,
        ecosystems: [...ecosystems],
        cleanupAgeDays,
        recordHistory: false,
        recordArtifactSnapshot: false,
      });
      if (requestId !== workspaceRequestRef.current) {
        return;
      }
      setAnalysisResult(response.analysis);
      setCleanupPlan(response.cleanupPlan);
      setStorageSummary(response.storageSummary);
      const available = new Set(response.cleanupPlan.candidates.map(({ path }) => path));
      setSelectedCleanupPaths((current) => current.filter((path) => available.has(path)));
    } catch (invokeError) {
      if (requestId === workspaceRequestRef.current) {
        setError(`Sizes could not be measured again: ${String(invokeError)}`);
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

    setError(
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

  return {
    root,
    search,
    activeCategory,
    ecosystemFilter,
    securitySubView,
    historySubView,
    selectedItemId,
    deleteMode,
    busyAction,
    error,
    analysisResult,
    cleanupPlan,
    storageSummary,
    volume,
    dependencyResult,
    selectedCleanupPaths,
    cleanupAgeDays,
    sidebarEntries,
    workspaceArtifacts,
    filteredArtifacts,
    historyEntries,
    artifactHistory,
    artifactHistoryStatus,
    artifactHistoryError,
    artifactHistoryPersistenceWarning,
    latestScanEntry: latestScanForWorkspace(historyEntries, root),
    cleanupRequest,
    workspaceOperation,
    securityOperation,
    canScanSecurity: busyAction === null && root.length > 0,
    dependencyOperation,
    workflowOperation,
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
    openWorkspaceArtifact,
    openActivityHistory,
    handleRootChange,
    handleChooseWorkspace,
    handleAnalyzeWorkspace,
    handleSecurityScan,
    handleWorkflowSecurityScan,
    handleCleanupAgeChange,
    handleLoadDependencyInventory,
    handleCompareDependencyBaseline,
    handleAcceptDependencyBaseline,
    handleClearHistory,
    handleRequestCleanup,
    handleCleanupRunningChange,
    handleCleanupFinished,
    refreshAfterCleanup,
  };
}
