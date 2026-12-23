import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { EmptyState } from '../../../components/EmptyState/EmptyState';
import { FolderIcon, SearchIcon } from '../../../components/icons';
import { ExportReport } from '../../../components/ExportReport';
import { PathActions } from '../../../components/PathActions';
import { SortableHeader } from '../../../components/SortableHeader/SortableHeader';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { DiskSize } from '../../../components/DiskSize';
import { formatAge, formatBytes, formatCount, formatDate } from '../../../lib/format';
import {
  artifactDetailLines,
  artifactLabel,
  canonicalEcosystemLabel,
  leafName,
  recommendationLabel,
  selectedCandidateBytes,
  technologyLabel,
} from '../../../model/presentation';
import type {
  ArtifactAnalysis,
  CleanupCandidate,
  DeleteMode,
  Ecosystem,
  Recommendation,
} from '../../../types/workflow';
import type { AsyncOperationStatus } from '../../../model/async';
import { cleanupAgeOptions } from '../../../types/workflow';
import {
  sortArtifacts,
  type WorkspaceSortColumn,
  type WorkspaceSortState,
} from '../../../model/sorting';
import type { EcosystemFilter } from '../hooks/useAppState';

type WorkspaceViewProps = {
  allArtifacts?: ArtifactAnalysis[];
  artifacts: ArtifactAnalysis[];
  candidates: CleanupCandidate[];
  ecosystemFilter?: EcosystemFilter;
  onEcosystemFilterChange?: (filter: EcosystemFilter) => void;
  search?: string;
  onSearchChange?: (value: string) => void;
  operationStatus?: AsyncOperationStatus;
  selectedItemId: string | null;
  selectedPaths: string[];
  canReviewCleanup: boolean;
  deleteMode: DeleteMode;
  deleteModes: DeleteMode[];
  cleanupAgeDays: number;
  busy: boolean;
  analysisReady: boolean;
  error: string | null;
  onSelectItem: (path: string) => void;
  onCloseInspector: () => void;
  /** Protects a project folder from cleanup. */
  onKeep?: (path: string) => void;
  onTogglePath: (path: string) => void;
  onDeleteModeChange: (mode: DeleteMode) => void;
  onCleanupAgeChange: (days: number) => void | Promise<void>;
  onRequestCleanup: (paths: string[]) => void;
  /** Selects items for a wanted amount of space. */
  goal?: ReactNode;
};

export function WorkspaceView(props: WorkspaceViewProps) {
  const t = useTranslate();
  const [sort, setSort] = useState<WorkspaceSortState>({ column: 'size', direction: 'desc' });
  const activeFilter: EcosystemFilter = props.ecosystemFilter ?? 'All';
  const sourceForEcosystemCounts = props.allArtifacts ?? props.artifacts;

  const ecosystemCounts = useMemo(() => {
    const counts = new Map<Ecosystem, number>();
    for (const artifact of sourceForEcosystemCounts) {
      counts.set(artifact.ecosystem, (counts.get(artifact.ecosystem) ?? 0) + 1);
    }
    return [...counts.entries()].sort((left, right) =>
      canonicalEcosystemLabel(left[0]).localeCompare(canonicalEcosystemLabel(right[0])),
    );
  }, [sourceForEcosystemCounts]);

  const visibleArtifacts = useMemo(
    () =>
      activeFilter === 'All'
        ? props.artifacts
        : props.artifacts.filter((artifact) => artifact.ecosystem === activeFilter),
    [props.artifacts, activeFilter],
  );
  const visibleCandidates = useMemo(
    () =>
      activeFilter === 'All'
        ? props.candidates
        : props.candidates.filter((candidate) => candidate.ecosystem === activeFilter),
    [props.candidates, activeFilter],
  );
  const visibleSelectedPaths = useMemo(
    () =>
      props.selectedPaths.filter((path) =>
        visibleCandidates.some((candidate) => candidate.path === path),
      ),
    [props.selectedPaths, visibleCandidates],
  );
  const visibleSelectedBytes = useMemo(
    () => selectedCandidateBytes(visibleCandidates, visibleSelectedPaths),
    [visibleCandidates, visibleSelectedPaths],
  );
  const candidatesByPath = new Map(
    visibleCandidates.map((candidate) => [candidate.path, candidate]),
  );
  const selectedArtifact =
    visibleArtifacts.find((artifact) => artifact.path === props.selectedItemId) ?? null;
  const sortedArtifacts = useMemo(
    () => sortArtifacts(visibleArtifacts, sort),
    [visibleArtifacts, sort],
  );
  const visibleTotalSizeBytes = visibleArtifacts.reduce(
    (total, artifact) => total + artifact.sizeBytes,
    0,
  );

  function handleSort(column: WorkspaceSortColumn) {
    setSort((current) => ({
      column,
      direction: current.column === column && current.direction === 'asc' ? 'desc' : 'asc',
    }));
  }

  useEffect(() => {
    if (!selectedArtifact) {
      return;
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        props.onCloseInspector();
      }
    }

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [props.onCloseInspector, selectedArtifact]);

  return (
    <div className="workspace-view">
      <div className="workspace-toolbar">
        <div className="workspace-filters" role="group" aria-label="Ecosystem filters">
          <button
            type="button"
            className={`filter-pill${activeFilter === 'All' ? ' filter-pill-active' : ''}`}
            aria-pressed={activeFilter === 'All'}
            onClick={() => props.onEcosystemFilterChange?.('All')}
          >
            <span>All</span>
            {props.analysisReady ? (
              <span className="filter-pill-count">{formatCount(sourceForEcosystemCounts.length)}</span>
            ) : null}
          </button>
          {ecosystemCounts.map(([ecosystem, count]) => {
            const active = activeFilter === ecosystem;
            return (
              <button
                key={ecosystem}
                type="button"
                className={`filter-pill${active ? ' filter-pill-active' : ''}`}
                aria-pressed={active}
                onClick={() => props.onEcosystemFilterChange?.(ecosystem)}
              >
                <span>{canonicalEcosystemLabel(ecosystem)}</span>
                <span className="filter-pill-count">{formatCount(count)}</span>
              </button>
            );
          })}
        </div>

        <div className="workspace-toolbar-right">
          {props.onSearchChange ? (
            <label className="workspace-search">
              <SearchIcon />
              <input
                value={props.search ?? ''}
                onChange={(event) => props.onSearchChange?.(event.currentTarget.value)}
                placeholder="Filter artifacts"
                aria-label="Filter workspace artifacts"
                spellCheck={false}
              />
              {props.search ? (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => props.onSearchChange?.('')}
                  aria-label="Clear filter"
                >
                  ×
                </button>
              ) : null}
            </label>
          ) : null}

          <label className="cleanup-age-control">
            <span>Age</span>
            <select
              value={props.cleanupAgeDays}
              onChange={(event) => void props.onCleanupAgeChange(Number(event.currentTarget.value))}
              disabled={props.busy}
              aria-label="AGE"
            >
              {cleanupAgeOptions.map((days) => (
                <option key={days} value={days}>
                  {days} days
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="workspace-summary-strip" aria-live="polite">
        <span>
          <strong>
            {formatCount(visibleArtifacts.length)} artifact{visibleArtifacts.length === 1 ? '' : 's'}
          </strong>{' '}
          · <strong>{formatBytes(visibleTotalSizeBytes)}</strong> total
        </span>
        {props.analysisReady && visibleArtifacts.length ? (
          <ExportReport
            fileName="dustfril-workspace.json"
            report={{ totalSizeBytes: visibleTotalSizeBytes, artifacts: visibleArtifacts }}
          />
        ) : null}
      </div>

      {props.error ? (
        <div className="workspace-banner-wrap">
          <StatusBanner tone="warning" role="status">
            {props.error}
          </StatusBanner>
        </div>
      ) : null}

      <div
        className={`workspace-layout${selectedArtifact ? ' workspace-layout-with-inspector' : ''}`}
      >
        <section className="results-pane" aria-label="Workspace artifacts">
          <WorkspaceResults
            artifacts={sortedArtifacts}
            candidatesByPath={candidatesByPath}
            selectedItemId={props.selectedItemId}
            selectedPaths={visibleSelectedPaths}
            analysisReady={props.analysisReady}
            operationStatus={props.operationStatus ?? 'idle'}
            sort={sort}
            onSort={handleSort}
            onSelectItem={props.onSelectItem}
            onTogglePath={props.onTogglePath}
          />

          {props.goal}
          <div className="workspace-controls">
            <div className="cleanup-mode-control">
              <span className="control-label">{t('Mode')}</span>
              <div className="mode-toggle" role="group" aria-label="MODE">
                {props.deleteModes.map((mode) => {
                  const active = props.deleteMode === mode;
                  const activeClass = active
                    ? mode === 'Permanent'
                      ? 'mode-active mode-active-danger'
                      : 'mode-active'
                    : '';
                  return (
                    <button
                      key={mode}
                      type="button"
                      className={activeClass}
                      aria-pressed={active}
                      onClick={() => props.onDeleteModeChange(mode)}
                    >
                      {t(mode === 'Trash' ? 'Move to Trash' : 'Delete permanently')}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="cleanup-selection-summary">
              <span>
                {t('{count} selected', { count: formatCount(visibleSelectedPaths.length) })} ·{' '}
                {formatBytes(visibleSelectedBytes)}
              </span>
              <Button
                variant={props.deleteMode === 'Permanent' ? 'danger' : 'primary'}
                size="sm"
                onClick={() => props.onRequestCleanup(visibleSelectedPaths)}
                disabled={!props.canReviewCleanup || visibleSelectedPaths.length === 0}
              >
                {t('Review Cleanup')}
              </Button>
            </div>
          </div>
        </section>

        {selectedArtifact ? (
          <Inspector
            artifact={selectedArtifact}
            candidate={candidatesByPath.get(selectedArtifact.path)}
            selectedPaths={visibleSelectedPaths}
            onClose={props.onCloseInspector}
            onKeep={props.busy ? undefined : props.onKeep}
          />
        ) : null}
      </div>
    </div>
  );
}

type WorkspaceResultsProps = {
  artifacts: ArtifactAnalysis[];
  candidatesByPath: Map<string, CleanupCandidate>;
  selectedItemId: string | null;
  selectedPaths: string[];
  analysisReady: boolean;
  operationStatus: AsyncOperationStatus;
  sort: WorkspaceSortState;
  onSort: (column: WorkspaceSortColumn) => void;
  onSelectItem: (path: string) => void;
  onTogglePath: (path: string) => void;
};

function WorkspaceResults(props: WorkspaceResultsProps) {
  if (props.operationStatus === 'loading' && !props.analysisReady) {
    return (
      <div className="view-scroll">
        <AsyncStatePanel
          status="loading"
          title="Analyzing workspace"
          description="DustFril is scanning the selected workspace for supported development artifacts."
        />
      </div>
    );
  }

  if (props.operationStatus === 'error' && !props.analysisReady) {
    return (
      <div className="view-scroll">
        <AsyncStatePanel
          status="error"
          title="Workspace analysis failed"
          description="The workspace could not be analyzed. Choose another workspace or try again."
        />
      </div>
    );
  }

  if (!props.analysisReady) {
    return (
      <EmptyState
        icon={<FolderIcon />}
        message="Choose a workspace folder and click Analyze Workspace to find supported development artifacts."
      />
    );
  }

  if (!props.artifacts.length) {
    return (
      <EmptyState
        icon={<FolderIcon />}
        message="No supported development artifacts match the current filter."
      />
    );
  }

  const t = useTranslate();
  return (
    <div className="workspace-table" role="table" aria-label="Workspace artifacts">
      <div className="result-row result-row-header" role="row">
        <span aria-hidden="true" />
        <SortableHeader
          label="Project"
          active={props.sort.column === 'project'}
          direction={props.sort.direction}
          onSort={() => props.onSort('project')}
        />
        <SortableHeader
          label="Type"
          active={props.sort.column === 'type'}
          direction={props.sort.direction}
          onSort={() => props.onSort('type')}
        />
        <SortableHeader
          label="Artifact"
          active={props.sort.column === 'artifact'}
          direction={props.sort.direction}
          onSort={() => props.onSort('artifact')}
        />
        <SortableHeader
          label="Size"
          align="right"
          active={props.sort.column === 'size'}
          direction={props.sort.direction}
          onSort={() => props.onSort('size')}
        />
        <div className="modified-column">
          <SortableHeader
            label="Modified"
            active={props.sort.column === 'modified'}
            direction={props.sort.direction}
            onSort={() => props.onSort('modified')}
          />
        </div>
        <SortableHeader
          label="Status"
          active={props.sort.column === 'status'}
          direction={props.sort.direction}
          onSort={() => props.onSort('status')}
        />
      </div>
      <div className="workspace-table-body">
        {props.artifacts.map((artifact) => {
          const candidate = props.candidatesByPath.get(artifact.path);
          const selected = candidate ? props.selectedPaths.includes(candidate.path) : false;
          const active = artifact.path === props.selectedItemId;

          return (
            <div
              key={artifact.path}
              className={`result-row${active ? ' result-row-active' : ''}`}
              role="row"
              tabIndex={0}
              onClick={() => props.onSelectItem(artifact.path)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  props.onSelectItem(artifact.path);
                }
              }}
            >
              <span className="result-selection" role="cell">
                {candidate ? (
                  <input
                    type="checkbox"
                    checked={selected}
                    disabled={Boolean(candidate.blocked)}
                    title={candidate.blocked}
                    onChange={() => props.onTogglePath(candidate.path)}
                    onClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => event.stopPropagation()}
                    aria-label={`Select ${artifactLabel(artifact)} in ${artifact.project.displayName} for cleanup`}
                  />
                ) : (
                  <span aria-hidden="true" />
                )}
              </span>
              <span className="result-project" role="cell" title={artifact.project.root}>
                <strong>{artifact.project.displayName}</strong>
              </span>
              <span className="result-type" role="cell" title={technologyLabel(artifact)}>
                {technologyLabel(artifact)}
              </span>
              <span className="result-artifact" role="cell" title={artifact.path}>
                <strong className="mono">{leafName(artifact.path)}</strong>
              </span>
              <span role="cell" className="result-size">
                {formatBytes(artifact.sizeBytes)}
                <DiskSize bytes={artifact.sizeBytes} footprint={artifact.footprint} />
              </span>
              <span
                role="cell"
                className="result-modified modified-column"
                title={
                  artifact.lastModifiedMs === null
                    ? formatAge(artifact.ageDays)
                    : formatDate(artifact.lastModifiedMs)
                }
              >
                {artifact.lastModifiedMs === null
                  ? formatAge(artifact.ageDays)
                  : formatShortDate(artifact.lastModifiedMs)}
              </span>
              <span role="cell" className="result-status-cell">
                <Badge tone={recommendationTone(artifact.recommendation)}>
                  {recommendationLabel(artifact.recommendation)}
                </Badge>
                {candidate?.blocked ? (
                  <small className="recommendation-guidance" title={candidate.blocked}>
                    {t('Protected')}
                  </small>
                ) : null}
                {selected && artifact.recommendation !== 'SafeToClean' ? (
                  <small className="recommendation-guidance">
                    {recommendationGuidance(artifact.recommendation)}
                  </small>
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Inspector({
  artifact,
  candidate,
  selectedPaths,
  onClose,
  onKeep,
}: {
  artifact: ArtifactAnalysis | null;
  candidate: CleanupCandidate | undefined;
  selectedPaths: string[];
  onClose: () => void;
  onKeep?: (path: string) => void;
}) {
  const t = useTranslate();
  if (!artifact) {
    return null;
  }

  return (
    <aside className="inspector-pane" aria-label="Artifact inspector">
      <div className="inspector-header">
        <span className="inspector-header-title">Inspector</span>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close inspector"
        >
          ×
        </Button>
      </div>
      <div className="inspector-content">
        {candidate &&
        selectedPaths.includes(candidate.path) &&
        artifact.recommendation !== 'SafeToClean' ? (
          <StatusBanner tone="warning" role="status">
            {recommendationGuidance(artifact.recommendation)}
          </StatusBanner>
        ) : null}
        <div className="inspector-title-block">
          <strong className="inspector-title">{artifact.project.displayName}</strong>
          <span className="inspector-subtitle">{artifactLabel(artifact)}</span>
          <Badge tone={recommendationTone(artifact.recommendation)}>
            {recommendationLabel(artifact.recommendation)}
          </Badge>
        </div>
        <dl className="inspector-details">
          {artifactDetailLines(
            artifact,
            candidate,
            candidate ? selectedPaths.includes(candidate.path) : false,
          ).map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd title={value}>{value}</dd>
            </div>
          ))}
        </dl>
        {candidate?.blocked ? (
          <StatusBanner>{t('Protected: {reason}', { reason: candidate.blocked })}</StatusBanner>
        ) : null}
        <PathActions path={artifact.path} />
        {onKeep && candidate && !candidate.blocked ? (
          <Button variant="secondary" size="sm" onClick={() => onKeep(artifact.project.root)}>
            Keep this project
          </Button>
        ) : null}
      </div>
    </aside>
  );
}

function recommendationTone(recommendation: Recommendation): BadgeTone {
  switch (recommendation) {
    case 'SafeToClean':
      return 'info';
    case 'NeedsReview':
      return 'warning';
    case 'Keep':
      return 'neutral';
  }
}

function recommendationGuidance(recommendation: ArtifactAnalysis['recommendation']) {
  return recommendation === 'NeedsReview'
    ? 'This artifact is relatively recent. DustFril did not recommend cleaning it automatically.'
    : 'This artifact was recently modified. DustFril recommends keeping it.';
}

function formatShortDate(timestampMs: number) {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(timestampMs));
}
