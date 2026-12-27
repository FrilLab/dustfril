import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { EmptyState } from '../../../components/EmptyState/EmptyState';
import { FolderIcon } from '../../../components/icons';
import { ItemRow } from '../../../components/ItemRow';
import { SectionHeader } from '../../../components/SectionHeader';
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
    <div className="view-scroll">
      {/* The selected tab shows the name of the page. */}
      <h1 className="visually-hidden">{t('Artifact History')}</h1>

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
  const summary = entry?.result.details.accessSummary;
  return (
    <section className="view-section" aria-labelledby="scan-summary-heading">
      <SectionHeader
        id="scan-summary-heading"
        title="Scan access summary"
        hint="What the latest scan of this workspace read. Only counts and a few failed paths are kept."
      />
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
      ) : (
        <div className="review-table">
          <ItemRow
            title={<strong>{formatDate(entry.timestampMs, t)}</strong>}
            badges={
              <>
                <Badge tone={entry.result.success ? 'success' : 'danger'}>
                  {t(scanExecutionLabel(entry))}
                </Badge>
                {summary?.failures ? (
                  <Badge tone="warning">
                    {t('Failures')} {formatCount(summary.failures)}
                  </Badge>
                ) : null}
              </>
            }
            note={
              summary
                ? [
                    `${t('Directories visited')} ${formatCount(summary.directoriesVisited)}`,
                    `${t('Files inspected')} ${formatCount(summary.filesInspected)}`,
                    `${t('Artifact candidates')} ${formatCount(summary.artifactCandidates)}`,
                  ].join(' · ')
                : `${t('Scan summary unavailable.')} ${t('This scan record does not contain bounded access metrics.')}`
            }
          >
            {summary ? (
              <AccessSummaryDetails entry={entry} summary={summary} />
            ) : (
              <dl className="kv-grid">
                <Metric label="Operation" value={entry.id} mono />
              </dl>
            )}
          </ItemRow>
        </div>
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
        <div className="row-part">
          <h3>{t('Representative failure samples')}</h3>
          <ul className="warning-list">
            {summary.failureSamples.map((failure, index) => (
              <li key={`${failure.path}-${index}`}>
                <code>{failure.path}</code>: {translateMessage(t, failure.reason)}
              </li>
            ))}
          </ul>
          <p className="muted-copy">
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
      <SectionHeader
        id="snapshot-history-heading"
        title="Generated artifact snapshots"
        hint={t(
          'DustFril retains at most {limit} snapshots per workspace. Opening this view is read-only and does not create a snapshot.',
          { limit: formatCount(history.retentionLimit) },
        )}
        meta={t('{count} of {limit} retained', {
          count: formatCount(history.retainedSnapshotCount),
          limit: formatCount(history.retentionLimit),
        })}
      />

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
        <div className="review-table">
          {entries.map((entry, index) => (
            <SnapshotRow key={entry.snapshot.timestamp} entry={entry} open={index === 0} />
          ))}
        </div>
      )}
    </section>
  );
}

const changeKinds: ArtifactChangeKind[] = [
  'new',
  'removed',
  'sizeIncreased',
  'sizeDecreased',
  'unchanged',
];

function SnapshotRow({ entry, open }: { entry: ArtifactSnapshotResult; open: boolean }) {
  const t = useTranslate();
  const { status, changes, snapshot } = entry;

  return (
    <ItemRow
      open={open}
      title={<strong>{formatDate(new Date(snapshot.timestamp).getTime(), t)}</strong>}
      badges={<Badge tone="neutral">{t(snapshotStatusLabel(status))}</Badge>}
      note={
        changes.length
          ? changeKinds
              .map((kind) => ({ kind, count: changes.filter((row) => row.kind === kind).length }))
              .filter(({ count }) => count > 0)
              .map(({ kind, count }) => `${t(changeKindLabel(kind))} ${formatCount(count)}`)
              .join(' · ')
          : status === 'compared'
            ? t('No generated-artifact changes were reported for this snapshot.')
            : null
      }
      footer={
        status === 'baselineCreated' ? (
          <p className="muted-copy">
            {t(
              'First retained baseline for this workspace identity. There is no earlier snapshot for a size comparison. If this directory was moved, Core treats it as a new identity and does not match the previous location.',
            )}
          </p>
        ) : status === 'comparisonUnavailable' ? (
          <p className="muted-copy">
            {t(
              'The earlier snapshot for this retained entry is no longer available because the history retention limit was reached. No comparison is inferred.',
            )}
          </p>
        ) : null
      }
      meta={
        <small>
          {countLabel(t, snapshot.artifacts.length, '{count} artifact', '{count} artifacts')}
        </small>
      }
    >
      {changes.length ? <ChangeTable entry={entry} /> : null}
    </ItemRow>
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
