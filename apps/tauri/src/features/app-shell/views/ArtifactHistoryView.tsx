import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { EmptyState } from '../../../components/EmptyState/EmptyState';
import { FolderIcon } from '../../../components/icons';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { countLabel, useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatBytes, formatCount, formatDate, formatSignedBytes } from '../../../lib/format';
import {
  changeKindLabel,
  scanExecutionLabel,
  snapshotStatusLabel,
} from '../../../model/artifactHistory';
import type {
  ActivityRecord,
  ArtifactChangeKind,
  ArtifactSnapshotHistory,
  ArtifactSnapshotResult,
  ScanAccessSummary,
} from '../../../types/workflow';
import type { AsyncOperationStatus } from '../../../model/async';

type ArtifactHistoryViewProps = {
  root: string;
  history: ArtifactSnapshotHistory | null;
  status: AsyncOperationStatus;
  error: string | null;
  scanEntry: ActivityRecord | null;
  persistenceWarning: string | null;
};

export function ArtifactHistoryView(props: ArtifactHistoryViewProps) {
  const t = useTranslate();
  return (
    <div className="view-scroll artifact-history-view">
      <header className="view-header">
        <div className="view-header-copy">
          <h1>{t('Artifact History')}</h1>
          <p className="view-subtitle">
            {t('Bounded scan access summaries and generated-artifact snapshot comparisons.')}
          </p>
        </div>
      </header>

      {props.persistenceWarning ? (
        <StatusBanner tone="warning" role="status">
          {translateMessage(t, props.persistenceWarning)}
        </StatusBanner>
      ) : null}

      {props.status === 'loading' ? (
        <AsyncStatePanel
          status="loading"
          title="Loading artifact history"
          description="Reading retained scan summaries and generated-artifact snapshots."
        />
      ) : null}

      {props.status === 'error' ? (
        <AsyncStatePanel
          status="error"
          title="Artifact history unavailable"
          description="DustFril could not read the retained artifact snapshot state."
          error={props.error ?? undefined}
        />
      ) : null}

      {props.status === 'idle' && !props.root ? (
        <AsyncStatePanel
          status="empty"
          title="No workspace selected"
          description="Choose a workspace to view its scan summary and artifact snapshots."
        />
      ) : null}

      {props.status === 'success' && props.history ? (
        <>
          <ScanSummary
            entry={props.scanEntry}
            hasSnapshotHistory={props.history.entries.length > 0}
          />
          <SnapshotHistory history={props.history} scanEntry={props.scanEntry} />
        </>
      ) : null}
    </div>
  );
}

function ScanSummary({
  entry,
  hasSnapshotHistory,
}: {
  entry: ActivityRecord | null;
  hasSnapshotHistory: boolean;
}) {
  const t = useTranslate();
  return (
    <section className="view-section view-section-first" aria-labelledby="scan-summary-heading">
      <div className="view-section-header">
        <h2 id="scan-summary-heading">{t('Scan access summary')}</h2>
        {entry ? (
          <Badge tone={entry.result.success ? 'success' : 'danger'}>
            {t(scanExecutionLabel(entry))}
          </Badge>
        ) : null}
      </div>

      {!entry ? (
        <EmptyState
          compact
          icon={<FolderIcon />}
          message={
            hasSnapshotHistory
              ? 'No retained scan activity is available for this workspace. The artifact snapshots below remain available from Core.'
              : 'No scan has been run for this workspace identity yet. If this directory was moved, Core treats it as a new identity rather than matching history from its previous location.'
          }
        />
      ) : entry.result.details.accessSummary ? (
        <AccessSummaryDetails entry={entry} summary={entry.result.details.accessSummary} />
      ) : (
        <StatusBanner tone="neutral" role="status">
          <strong>{t('Scan summary unavailable.')}</strong>{' '}
          {t('This scan record does not contain bounded access metrics.')}{' '}
          {t('Operation reference:')} <code>{entry.id}</code>
        </StatusBanner>
      )}
    </section>
  );
}

function AccessSummaryDetails({
  entry,
  summary,
}: {
  entry: ActivityRecord;
  summary: ScanAccessSummary;
}) {
  const t = useTranslate();
  return (
    <>
      <dl className="kv-grid">
        <Metric label="Scan time" value={formatDate(entry.timestampMs, t)} />
        <Metric label="Operation" value={entry.id} mono />
        <Metric label="Directories visited" value={formatCount(summary.directoriesVisited)} />
        <Metric label="Files inspected" value={formatCount(summary.filesInspected)} />
        <Metric label="Metadata files" value={formatCount(summary.metadataFilesInspected)} />
        <Metric label="Artifact candidates" value={formatCount(summary.artifactCandidates)} />
        <Metric label="Symlinks skipped" value={formatCount(summary.symlinksSkipped)} />
        <Metric label="Failures" value={formatCount(summary.failures)} />
      </dl>
      {summary.failureSamples.length ? (
        <div>
          <span className="control-label">{t('Representative failure samples')}</span>
          <ul className="warning-list" style={{ marginTop: '6px' }}>
            {summary.failureSamples.map((failure, index) => (
              <li key={`${failure.path}-${index}`}>
                <code>{failure.path}</code>: {translateMessage(t, failure.reason)}
              </li>
            ))}
          </ul>
          <p className="muted-copy" style={{ marginTop: '4px' }}>
            {t(
              'Total failures remain authoritative; displayed paths are bounded representative samples.',
            )}
          </p>
        </div>
      ) : null}
    </>
  );
}

function SnapshotHistory({
  history,
  scanEntry,
}: {
  history: ArtifactSnapshotHistory;
  scanEntry: ActivityRecord | null;
}) {
  const t = useTranslate();
  const entries = [...history.entries].reverse();

  return (
    <section className="view-section" aria-labelledby="snapshot-history-heading">
      <div className="view-section-header">
        <h2 id="snapshot-history-heading">{t('Generated artifact snapshots')}</h2>
        <span className="view-section-meta">
          {t('{count} of {limit} retained', {
            count: formatCount(history.retainedSnapshotCount),
            limit: formatCount(history.retentionLimit),
          })}
        </span>
      </div>

      <p className="section-caption">
        {t(
          'DustFril retains at most {limit} snapshots per workspace. Opening this view is read-only and does not create a snapshot.',
          { limit: formatCount(history.retentionLimit) },
        )}
      </p>

      {!history.entries.length ? (
        <EmptyState
          compact
          icon={<FolderIcon />}
          message={
            scanEntry
              ? 'No artifact snapshot is available for the latest scan. A snapshot persistence warning may explain why.'
              : 'No generated-artifact baseline exists for this workspace identity yet.'
          }
        />
      ) : (
        <div className="disclosure-list">
          {entries.map((entry, index) => (
            <SnapshotRow
              key={entry.snapshot.timestamp}
              entry={entry}
              defaultOpen={index === 0 || entry.changes.length > 0}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function SnapshotRow({
  entry,
  defaultOpen,
}: {
  entry: ArtifactSnapshotResult;
  defaultOpen: boolean;
}) {
  const t = useTranslate();
  const isBaseline = entry.status === 'baselineCreated';
  const isComparisonUnavailable = entry.status === 'comparisonUnavailable';

  return (
    <details className="disclosure-item" open={defaultOpen}>
      <summary className="disclosure-summary">
        <span className="disclosure-summary-main">
          <strong>{t(snapshotStatusLabel(entry.status))}</strong>
          <span className="disclosure-summary-sub">
            {formatDate(new Date(entry.snapshot.timestamp).getTime(), t)}
          </span>
        </span>
        <span className="disclosure-summary-meta">
          <span className="view-section-meta">
            {countLabel(t, entry.snapshot.artifacts.length, '{count} artifact', '{count} artifacts')}
          </span>
          <span className="disclosure-chevron" aria-hidden="true">
            ›
          </span>
        </span>
      </summary>
      <div className="disclosure-body">
        {isBaseline ? (
          <p className="muted-copy">
            {t(
              'First retained baseline for this workspace identity. There is no earlier snapshot for a size comparison. If this directory was moved, Core treats it as a new identity and does not match the previous location.',
            )}
          </p>
        ) : isComparisonUnavailable ? (
          <p className="muted-copy">
            {t(
              'The earlier snapshot for this retained entry is no longer available because the history retention limit was reached. No comparison is inferred.',
            )}
          </p>
        ) : entry.changes.length ? (
          <ChangeTable entry={entry} />
        ) : (
          <p className="muted-copy">
            {t('No generated-artifact changes were reported for this snapshot.')}
          </p>
        )}
      </div>
    </details>
  );
}

function ChangeTable({ entry }: { entry: ArtifactSnapshotResult }) {
  const t = useTranslate();
  return (
    <div className="artifact-change-table" role="table" aria-label={t('Artifact snapshot changes')}>
      <div className="artifact-change-row artifact-change-row-header" role="row">
        <span role="columnheader">{t('Artifact')}</span>
        <span role="columnheader">{t('State')}</span>
        <span role="columnheader" className="artifact-change-num">{t('Previous')}</span>
        <span role="columnheader" className="artifact-change-num">{t('Current')}</span>
        <span role="columnheader" className="artifact-change-num">{t('Delta')}</span>
      </div>
      {entry.changes.map((change) => (
        <div className="artifact-change-row" role="row" key={`${change.ecosystem}:${change.path}`}>
          <span role="cell" title={change.path}>
            <strong className="mono">{change.path}</strong>{' '}
            <span className="muted-copy">{change.ecosystem}</span>
          </span>
          <span role="cell">
            <Badge tone={changeKindTone(change.kind)}>{t(changeKindLabel(change.kind))}</Badge>
          </span>
          <span role="cell" className="artifact-change-num">
            {formatOptionalBytes(change.previousSizeBytes)}
          </span>
          <span role="cell" className="artifact-change-num">
            {formatOptionalBytes(change.currentSizeBytes)}
          </span>
          <span role="cell" className="artifact-change-num">
            {formatSignedBytes(change.deltaBytes, t)}
          </span>
        </div>
      ))}
    </div>
  );
}

function changeKindTone(kind: ArtifactChangeKind): BadgeTone {
  switch (kind) {
    case 'new':
      return 'info';
    case 'removed':
      return 'neutral';
    case 'sizeIncreased':
      return 'warning';
    case 'sizeDecreased':
      return 'success';
    case 'unchanged':
      return 'neutral';
  }
}

function Metric({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  const t = useTranslate();
  return (
    <div className="kv-item">
      <dt>{t(label)}</dt>
      <dd className={mono ? 'mono' : undefined} title={value}>
        {value}
      </dd>
    </div>
  );
}

function formatOptionalBytes(bytes: number | null) {
  return bytes === null ? '—' : formatBytes(bytes);
}
