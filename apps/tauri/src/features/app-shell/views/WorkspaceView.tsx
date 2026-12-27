import { memo, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { EmptyState } from '../../../components/EmptyState/EmptyState';
import { CacheArt, FileArt, FolderArt, FolderIcon, SearchIcon } from '../../../components/icons';
import { ExportReport } from '../../../components/ExportReport';
import { PathActions } from '../../../components/PathActions';
import {
  SelectAll,
  SelectionBar,
  SelectRow,
  useRowSelection,
  type ToggleRow,
} from '../../../components/Selection';
import { SortableHeader } from '../../../components/SortableHeader/SortableHeader';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { SubNavTabs } from '../../../components/ui/SubNavTabs';
import { countLabel, useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { DiskSize } from '../../../components/DiskSize';
import { formatAge, formatBytes, formatCount, formatDate, formatDay } from '../../../lib/format';
import {
  artifactLabel,
  artifactSummaryLines,
  artifactTechnicalLines,
  canonicalEcosystemLabel,
  leafName,
  recommendationLabel,
  technologyLabel,
} from '../../../model/presentation';
import {
  workspaceSubViews,
  type FolderSubView,
  type WorkspaceSubView,
} from '../../../model/categories';
import { artifactSelectionItem, type SelectionItem } from '../../../model/selection';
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

/** The rows that a tab finds have a picture in the same color. */
const tabArt: Record<WorkspaceSubView, ReactNode> = {
  folder: <FolderArt small />,
  artifacts: <FolderArt small tone="artifact" />,
  all: <FolderArt small tone="deep" />,
  files: <FileArt small tone="large" />,
  installers: <FileArt small tone="archive" />,
  dependencies: <CacheArt small />,
};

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
  deleteMode: DeleteMode;
  cleanupAgeDays: number;
  busy: boolean;
  /** The list cannot be cleaned or selected from right now. */
  cleanupBlocked: boolean;
  analysisReady: boolean;
  error: string | null;
  onSelectItem: (path: string) => void;
  onCloseInspector: () => void;
  /** Protects a project folder from cleanup. */
  onKeep?: (path: string) => void;
  /** Opens the review of related files for a project folder. */
  onReviewRelated?: (path: string) => void;
  onSelectPaths: (paths: string[]) => void;
  onDeleteModeChange: (mode: DeleteMode) => void;
  onCleanupAgeChange: (days: number) => void | Promise<void>;
  onRequestCleanup: (paths: string[]) => void;
  /** Selects items for a wanted amount of space. */
  goal?: ReactNode;
  /** Facts about the project of the artifact in the inspector. */
  projectFacts?: (root: string) => ReactNode;
  view?: WorkspaceSubView;
  onViewChange?: (view: WorkspaceSubView) => void;
  /** Lists the open folder. Its controls go into the bar with the tabs. */
  folders?: (
    view: FolderSubView,
    toolbar: (controls: ReactNode) => ReactNode,
  ) => ReactNode;
  /** What the projects in the open folder installed, cached, and declare. */
  dependencies?: ReactNode;
  /** Several folders are open. They cannot be looked through as one. */
  severalFolders?: boolean;
};

export function WorkspaceView(props: WorkspaceViewProps) {
  const t = useTranslate();
  const [sort, setSort] = useState<WorkspaceSortState>({ column: 'size', direction: 'desc' });
  const status = props.operationStatus ?? 'idle';
  const tabOptions = workspaceSubViews
    .filter(({ id }) =>
      id === 'dependencies'
        ? props.dependencies !== undefined
        : !props.severalFolders || id === 'folder' || id === 'artifacts',
    )
    .map((option) => ({ ...option, art: tabArt[option.id] }));
  const view: WorkspaceSubView = !props.folders
    ? 'artifacts'
    : tabOptions.some(({ id }) => id === props.view)
      ? props.view!
      : 'folder';
  /** Until there is an analysis, the folders that look like artifacts are listed. */
  const listsFolders =
    view !== 'artifacts' ||
    (!props.severalFolders && !props.analysisReady && status !== 'loading' && status !== 'error');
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
  const selected = useMemo(() => new Set(props.selectedPaths), [props.selectedPaths]);
  const candidatesByPath = useMemo(
    () => new Map(visibleCandidates.map((candidate) => [candidate.path, candidate])),
    [visibleCandidates],
  );
  const selectedArtifact =
    visibleArtifacts.find((artifact) => artifact.path === props.selectedItemId) ?? null;
  const sortedArtifacts = useMemo(
    () => sortArtifacts(visibleArtifacts, sort),
    [visibleArtifacts, sort],
  );
  /** Rows that can be cleaned: all of them, and those shown in their order. */
  const items = useMemo(() => props.candidates.map(artifactSelectionItem), [props.candidates]);
  const shownItems = useMemo(
    () =>
      sortedArtifacts.flatMap((artifact) => {
        const candidate = candidatesByPath.get(artifact.path);
        return candidate ? [artifactSelectionItem(candidate)] : [];
      }),
    [sortedArtifacts, candidatesByPath],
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

  /** What the filters leave. The status bar counts everything. */
  const totals = (
    <span className="workspace-totals" aria-live="polite">
      <strong>
        {countLabel(t, visibleArtifacts.length, '{count} artifact', '{count} artifacts')}
      </strong>{' '}
      · <strong>{t('{size} total', { size: formatBytes(visibleTotalSizeBytes) })}</strong>
    </span>
  );
  const summary =
    props.analysisReady ? (
      <>
        {totals}
        {visibleArtifacts.length ? (
          <ExportReport
            fileName="dustfril-workspace.json"
            report={{ totalSizeBytes: visibleTotalSizeBytes, artifacts: visibleArtifacts }}
          />
        ) : null}
      </>
    ) : null;
  const tabs = (trailing: ReactNode) => (
    <SubNavTabs
      label="Workspace views"
      options={tabOptions}
      value={view}
      onChange={(next) => props.onViewChange?.(next)}
      trailing={trailing}
    />
  );
  const modeTabs = props.folders ? (
    tabs(summary)
  ) : summary ? (
    <div className="subnav-bar subnav-trailing">{summary}</div>
  ) : null;
  const errorBanner = props.error ? (
    <div className="workspace-banner-wrap">
      <StatusBanner tone="warning" role="status">
        {translateMessage(t, props.error)}
      </StatusBanner>
    </div>
  ) : null;

  if (view === 'dependencies') {
    return (
      <div className="workspace-view">
        {tabs(null)}
        {props.dependencies}
      </div>
    );
  }

  if (listsFolders && props.folders) {
    return (
      <div className="workspace-view">
        {props.folders(view, (controls) => (
          <>
            {tabs(controls)}
            {errorBanner}
          </>
        ))}
      </div>
    );
  }

  return (
    <div className="workspace-view">
      {modeTabs}
      <div className="workspace-toolbar">
        <div className="workspace-filters" role="group" aria-label={t('Ecosystem filters')}>
          <button
            type="button"
            className={`filter-pill${activeFilter === 'All' ? ' filter-pill-active' : ''}`}
            aria-pressed={activeFilter === 'All'}
            onClick={() => props.onEcosystemFilterChange?.('All')}
          >
            <span>{t('All')}</span>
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
                placeholder={t('Filter artifacts')}
                data-view-search
                aria-label={t('Filter workspace artifacts')}
                spellCheck={false}
              />
              {props.search ? (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => props.onSearchChange?.('')}
                  aria-label={t('Clear filter')}
                >
                  ×
                </button>
              ) : null}
            </label>
          ) : null}

          <label className="cleanup-age-control">
            <span>{t('Age')}</span>
            <select
              value={props.cleanupAgeDays}
              onChange={(event) => void props.onCleanupAgeChange(Number(event.currentTarget.value))}
              disabled={props.busy}
              aria-label={t('AGE')}
            >
              {cleanupAgeOptions.map((days) => (
                <option key={days} value={days}>
                  {t('{count} days', { count: days })}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {errorBanner}

      <div
        className={`workspace-layout${selectedArtifact ? ' workspace-layout-with-inspector' : ''}`}
      >
        <section className="results-pane" aria-label={t('Workspace artifacts')}>
          <WorkspaceResults
            artifacts={sortedArtifacts}
            candidatesByPath={candidatesByPath}
            selectedItemId={props.selectedItemId}
            selected={selected}
            items={shownItems}
            blocked={props.cleanupBlocked}
            analysisReady={props.analysisReady}
            operationStatus={props.operationStatus ?? 'idle'}
            sort={sort}
            onSort={handleSort}
            onSelectItem={props.onSelectItem}
            onSelect={(next) => props.onSelectPaths([...next])}
          />
        </section>

        {selectedArtifact ? (
          <Inspector
            artifact={selectedArtifact}
            candidate={candidatesByPath.get(selectedArtifact.path)}
            selected={selected.has(selectedArtifact.path)}
            onClose={props.onCloseInspector}
            onKeep={props.busy ? undefined : props.onKeep}
            onReviewRelated={props.busy ? undefined : props.onReviewRelated}
            facts={props.projectFacts?.(selectedArtifact.project.root)}
          />
        ) : null}
      </div>

      <SelectionBar
        items={items}
        shown={shownItems}
        selected={selected}
        onSelect={(next) => props.onSelectPaths([...next])}
        mode={props.deleteMode}
        onModeChange={props.onDeleteModeChange}
        busy={props.cleanupBlocked}
        goal={props.goal}
        onReview={props.onRequestCleanup}
      />
    </div>
  );
}

type WorkspaceResultsProps = {
  artifacts: ArtifactAnalysis[];
  candidatesByPath: Map<string, CleanupCandidate>;
  selectedItemId: string | null;
  selected: ReadonlySet<string>;
  /** The shown rows that can be cleaned, in their order. */
  items: SelectionItem[];
  blocked: boolean;
  analysisReady: boolean;
  operationStatus: AsyncOperationStatus;
  sort: WorkspaceSortState;
  onSort: (column: WorkspaceSortColumn) => void;
  onSelectItem: (path: string) => void;
  onSelect: (selected: ReadonlySet<string>) => void;
};

function WorkspaceResults(props: WorkspaceResultsProps) {
  const t = useTranslate();
  const rows = useRowSelection(props.items, props.selected, props.onSelect);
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

  return (
    <div
      className="workspace-table"
      role="table"
      aria-label={t('Workspace artifacts')}
      onKeyDown={props.blocked ? undefined : rows.onKeyDown}
    >
      <div className="result-row result-row-header" role="row">
        <span className="result-selection" role="columnheader">
          <SelectAll
            items={props.items}
            selected={props.selected}
            disabled={props.blocked}
            label={t('Select all shown')}
            onSelect={props.onSelect}
          />
        </span>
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
        {props.artifacts.map((artifact) => (
          <ArtifactRow
            key={artifact.path}
            artifact={artifact}
            candidate={props.candidatesByPath.get(artifact.path)}
            selected={props.selected.has(artifact.path)}
            active={artifact.path === props.selectedItemId}
            blocked={props.blocked}
            onSelectItem={props.onSelectItem}
            onToggle={rows.toggle}
          />
        ))}
      </div>
    </div>
  );
}

const ArtifactRow = memo(function ArtifactRow({
  artifact,
  candidate,
  selected,
  active,
  blocked,
  onSelectItem,
  onToggle,
}: {
  artifact: ArtifactAnalysis;
  candidate: CleanupCandidate | undefined;
  selected: boolean;
  active: boolean;
  blocked: boolean;
  onSelectItem: (path: string) => void;
  onToggle: ToggleRow;
}) {
  const t = useTranslate();
  return (
    <div
      className={`result-row${active ? ' result-row-active' : ''}`}
      role="row"
      tabIndex={0}
      onClick={() => onSelectItem(artifact.path)}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) {
          return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelectItem(artifact.path);
        }
      }}
    >
      <span className="result-selection" role="cell">
        {candidate ? (
          <SelectRow
            path={candidate.path}
            selected={selected}
            disabled={blocked || Boolean(candidate.blocked)}
            title={candidate.blocked && translateMessage(t, candidate.blocked)}
            label={t('Select {artifact} in {project} for cleanup', {
              artifact: artifactLabel(artifact),
              project: artifact.project.displayName,
            })}
            onToggle={onToggle}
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
            ? formatAge(artifact.ageDays, t)
            : formatDate(artifact.lastModifiedMs, t)
        }
      >
        {artifact.lastModifiedMs === null
          ? formatAge(artifact.ageDays, t)
          : formatDay(artifact.lastModifiedMs, t)}
      </span>
      <span role="cell" className="result-status-cell">
        <Badge tone={recommendationTone(artifact.recommendation)}>
          {t(recommendationLabel(artifact.recommendation))}
        </Badge>
        {candidate?.blocked ? (
          <small
            className="recommendation-guidance"
            title={translateMessage(t, candidate.blocked)}
          >
            {t('Protected')}
          </small>
        ) : null}
        {selected && artifact.recommendation !== 'SafeToClean' ? (
          <small className="recommendation-guidance">
            {t(recommendationGuidance(artifact.recommendation))}
          </small>
        ) : null}
      </span>
    </div>
  );
});

function Inspector({
  artifact,
  candidate,
  selected,
  onClose,
  onKeep,
  onReviewRelated,
  facts,
}: {
  artifact: ArtifactAnalysis | null;
  candidate: CleanupCandidate | undefined;
  selected: boolean;
  onClose: () => void;
  onKeep?: (path: string) => void;
  onReviewRelated?: (path: string) => void;
  facts?: ReactNode;
}) {
  const t = useTranslate();
  if (!artifact) {
    return null;
  }

  return (
    <aside className="inspector-pane" aria-label={t('Artifact inspector')}>
      <div className="inspector-header">
        <span className="inspector-header-title">{t('Inspector')}</span>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label={t('Close inspector')}
        >
          ×
        </Button>
      </div>
      <div className="inspector-content">
        {candidate && selected && artifact.recommendation !== 'SafeToClean' ? (
          <StatusBanner tone="warning" role="status">
            {t(recommendationGuidance(artifact.recommendation))}
          </StatusBanner>
        ) : null}
        <div className="inspector-title-block">
          <strong className="inspector-title mono">{leafName(artifact.path)}</strong>
          <span className="inspector-subtitle">
            {artifact.project.displayName} · {technologyLabel(artifact)}
          </span>
          <Badge tone={recommendationTone(artifact.recommendation)}>
            {t(recommendationLabel(artifact.recommendation))}
          </Badge>
        </div>
        {candidate?.blocked ? (
          <StatusBanner>
            {t('Protected: {reason}', { reason: translateMessage(t, candidate.blocked) })}
          </StatusBanner>
        ) : null}
        <DetailList lines={artifactSummaryLines(artifact, t)} />
        <PathActions path={artifact.path} />
        {facts}
        <div className="inspector-project-actions">
          {onReviewRelated ? (
            <Button
              variant="ghost"
              size="sm"
              title={artifact.project.root}
              onClick={() => onReviewRelated(artifact.project.root)}
            >
              {t('Review related files')}
            </Button>
          ) : null}
          {onKeep && candidate && !candidate.blocked ? (
            <Button variant="ghost" size="sm" onClick={() => onKeep(artifact.project.root)}>
              {t('Keep this project')}
            </Button>
          ) : null}
        </div>
        <details className="quiet-details">
          <summary>{t('Technical details')}</summary>
          <DetailList lines={artifactTechnicalLines(artifact, t)} />
        </details>
      </div>
    </aside>
  );
}

function DetailList({ lines }: { lines: Array<[string, string]> }) {
  return (
    <dl className="inspector-details">
      {lines.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd title={value}>{value}</dd>
        </div>
      ))}
    </dl>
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
