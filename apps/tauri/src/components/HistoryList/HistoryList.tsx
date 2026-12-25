import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { PutBackButton } from '../PutBackButton/PutBackButton';
import { SortableHeader } from '../SortableHeader/SortableHeader';
import { Badge, type BadgeTone } from '../ui/Badge';
import { Button } from '../ui/Button';
import { StatusBanner } from '../ui/StatusBanner';
import type {
  ActivityDetails,
  ActivityRecord,
  CleanupActivityItem,
  ScanAccessSummary,
  SecurityActivityFinding,
} from '../../types/workflow';
import { useTranslate } from '../../i18n/language';
import { translateMessage } from '../../i18n/messages';
import { formatBytes, formatDate, formatSignedBytes } from '../../lib/format';
import {
  cleanupBytes,
  cleanupItems,
  cleanupModeLabel,
  historyResultLabel,
  historyStatusLabel,
  historyTargetLabel,
  observedVolumeChange,
} from '../../model/activity';
import { leafName } from '../../model/presentation';
import {
  sortActivityRecords,
  type HistorySortColumn,
  type HistorySortState,
} from '../../model/sorting';

export { historyStatusLabel } from '../../model/activity';

type HistoryListProps = {
  entries: ActivityRecord[];
  /** Called after an item returned from the Trash. */
  onPutBack?: () => void;
};

export function HistoryList(props: HistoryListProps) {
  const t = useTranslate();
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [sort, setSort] = useState<HistorySortState>({ column: 'time', direction: 'desc' });
  const selectedEntry = props.entries.find((entry) => entry.id === selectedEntryId) ?? null;
  const sortedEntries = useMemo(
    () => sortActivityRecords(props.entries, sort),
    [props.entries, sort],
  );

  function handleSort(column: HistorySortColumn) {
    setSort((current) => ({
      column,
      direction: current.column === column && current.direction === 'asc' ? 'desc' : 'asc',
    }));
  }

  useEffect(() => {
    if (selectedEntryId && !selectedEntry) {
      setSelectedEntryId(null);
    }
  }, [selectedEntry, selectedEntryId]);

  useEffect(() => {
    if (!selectedEntry) {
      return;
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setSelectedEntryId(null);
      }
    }

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [selectedEntry]);

  if (!props.entries.length) {
    return (
      <div className="empty-state" aria-live="polite">
        <p>{t('No activity yet')}</p>
        <p>{t('Scans and cleanup operations will appear here.')}</p>
      </div>
    );
  }

  return (
    <div
      className={`history-list-layout${selectedEntry ? ' history-list-layout-with-drawer' : ''}`}
    >
      <div className="history-list-scroll">
        <div className="history-table" role="table" aria-label={t('Activity history')}>
          <div className="history-row history-row-header" role="row">
            <SortableHeader
              label="Time"
              active={sort.column === 'time'}
              direction={sort.direction}
              onSort={() => handleSort('time')}
            />
            <SortableHeader
              label="Action"
              active={sort.column === 'action'}
              direction={sort.direction}
              onSort={() => handleSort('action')}
            />
            <SortableHeader
              label="Target"
              active={sort.column === 'target'}
              direction={sort.direction}
              onSort={() => handleSort('target')}
            />
            <SortableHeader
              label="Result"
              active={sort.column === 'result'}
              direction={sort.direction}
              onSort={() => handleSort('result')}
            />
            <SortableHeader
              label="Status"
              active={sort.column === 'status'}
              direction={sort.direction}
              onSort={() => handleSort('status')}
            />
            <span aria-hidden="true" />
          </div>
          <div className="history-table-body">
            {sortedEntries.map((entry) => (
              <HistoryRow
                key={entry.id}
                entry={entry}
                selected={entry.id === selectedEntryId}
                onSelect={() => setSelectedEntryId(entry.id)}
              />
            ))}
          </div>
        </div>
      </div>

      {selectedEntry ? (
        <HistoryDetailsDrawer
          entry={selectedEntry}
          onClose={() => setSelectedEntryId(null)}
          onPutBack={props.onPutBack}
        />
      ) : null}
    </div>
  );
}

function HistoryRow({
  entry,
  selected,
  onSelect,
}: {
  entry: ActivityRecord;
  selected: boolean;
  onSelect: () => void;
}) {
  const t = useTranslate();
  const status = historyStatusLabel(entry);
  const label = historyTargetLabel(entry);
  const target = label === 'Unknown' ? t(label) : label;
  const result = historyResultLabel(entry, t);

  return (
    <div
      className={`history-row history-row-interactive${selected ? ' history-row-active' : ''}`}
      role="row"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect();
        }
      }}
      aria-label={t('Inspect {kind} activity for {target}', { kind: t(entry.kind), target })}
    >
      <span className="history-time" role="cell">
        {formatHistoryDate(entry.timestampMs)}
      </span>
      <span role="cell">{t(entry.kind)}</span>
      <span role="cell" title={target}>
        {target}
      </span>
      <span className="history-result" role="cell" title={result}>
        {result}
      </span>
      <span role="cell">
        <Badge tone={historyStatusTone(status)}>{t(status)}</Badge>
      </span>
      <span className="history-chevron" role="cell" aria-hidden="true">
        ›
      </span>
    </div>
  );
}

function HistoryDetailsDrawer({
  entry,
  onClose,
  onPutBack,
}: {
  entry: ActivityRecord;
  onClose: () => void;
  onPutBack?: () => void;
}) {
  const t = useTranslate();
  const title = t('{kind} details', { kind: t(entry.kind) });
  const status = historyStatusLabel(entry);

  return (
    <aside className="inspector-pane" aria-label={t('History details')}>
      <div className="inspector-header">
        <span className="inspector-header-title">{t('History details')}</span>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label={t('Close history details')}>
          ×
        </Button>
      </div>
      <div className="inspector-content">
        <div className="inspector-title-block">
          <h2 className="inspector-title" style={{ margin: 0 }}>
            {title}
          </h2>
          <span className="inspector-subtitle">{formatDate(entry.timestampMs)}</span>
          <Badge tone={historyStatusTone(status)}>{t(status)}</Badge>
        </div>

        {entry.kind === 'Scan' ? <ScanDetails details={entry.result.details} /> : null}
        {entry.kind === 'Cleanup' ? (
          // Without the key, a message about one record would stay for the next.
          <CleanupDetails key={entry.id} entry={entry} onPutBack={onPutBack} />
        ) : null}
        {entry.kind === 'Security' ? <SecurityDetails details={entry.result.details} /> : null}
      </div>
    </aside>
  );
}

function ScanDetails({ details }: { details: ActivityDetails }) {
  const t = useTranslate();
  const summary = details.accessSummary;

  return (
    <>
      <dl className="inspector-details">
        <Detail label="Target" value={details.path ?? t('Unknown')} />
        <Detail label="Artifacts" value={String(details.artifacts ?? 0)} />
        <Detail label="Total size" value={formatBytes(details.size ?? 0)} />
      </dl>
      {details.reason ? <FailureReason value={details.reason} /> : null}
      {summary ? <ScanAccessDetails summary={summary} /> : null}
    </>
  );
}

function ScanAccessDetails({ summary }: { summary: ScanAccessSummary }) {
  const t = useTranslate();
  return (
    <section className="history-drawer-section" aria-labelledby="scan-access-heading">
      <h3 id="scan-access-heading">{t('Scan access')}</h3>
      <dl className="inspector-details">
        <Detail label="Directories" value={String(summary.directoriesVisited)} />
        <Detail label="Files inspected" value={String(summary.filesInspected)} />
        <Detail label="Metadata files" value={String(summary.metadataFilesInspected)} />
        <Detail label="Artifact candidates" value={String(summary.artifactCandidates)} />
        <Detail label="Symlinks skipped" value={String(summary.symlinksSkipped)} />
        <Detail label="Failures" value={String(summary.failures)} />
      </dl>
      {summary.failureSamples.length ? (
        <FailureList
          label="Representative failures"
          items={summary.failureSamples.map((failure) => `${failure.path}: ${translateMessage(t, failure.reason)}`)}
        />
      ) : null}
    </section>
  );
}

function CleanupDetails({ entry, onPutBack }: { entry: ActivityRecord; onPutBack?: () => void }) {
  const t = useTranslate();
  const { details } = entry.result;
  const items = cleanupItems(details);
  const succeededCount = items.filter((item) => item.status === 'succeeded').length;
  const failedCount = items.filter((item) => item.status === 'failed').length;
  const affectedCount = succeededCount + failedCount;
  const volumeChange = observedVolumeChange(details.volumes);

  return (
    <>
      <dl className="inspector-details">
        {details.target ? <Detail label="Target / workspace" value={details.target} /> : null}
        <Detail label="Mode" value={t(cleanupModeLabel(details.mode))} />
        <Detail label="Items" value={String(affectedCount)} />
        <Detail
          label={details.mode === 'trash' ? 'Moved to Trash' : 'Deleted size'}
          value={formatBytes(cleanupBytes(details))}
        />
        {volumeChange !== null ? (
          <Detail label="Observed free space change" value={formatSignedBytes(volumeChange)} />
        ) : null}
        <Detail
          label="Result"
          value={[
            t('{count} succeeded', { count: succeededCount }),
            t('{count} failed', { count: failedCount }),
          ].join(' · ')}
        />
      </dl>

      {items.length ? (
        <section className="history-drawer-section" aria-labelledby="cleanup-items-heading">
          <h3 id="cleanup-items-heading">{t('Affected targets')}</h3>
          {items.map((item, index) => (
            <CleanupItem item={item} mode={details.mode} key={`${item.path}-${index}`}>
              {item.canPutBack ? (
                <PutBackButton
                  recordId={entry.id}
                  item={index}
                  path={item.path}
                  onPutBack={onPutBack}
                />
              ) : null}
            </CleanupItem>
          ))}
          {details.mode === 'trash' && (details.itemCount ?? 0) > items.length ? (
            <p className="muted-copy">
              {t(
                'Only the first {count} items are listed. The others can be put back from the Trash in Finder.',
                { count: items.length },
              )}
            </p>
          ) : null}
        </section>
      ) : null}

      {details.reason ? <FailureReason value={details.reason} /> : null}
    </>
  );
}

function CleanupItem({
  item,
  mode,
  children,
}: {
  item: CleanupActivityItem;
  mode: ActivityDetails['mode'];
  children?: ReactNode;
}) {
  const t = useTranslate();
  const outcome =
    item.status === 'succeeded'
      ? item.putBack
        ? t('Back at its old place')
        : mode === 'trash'
          ? t('Moved to Trash')
          : t('Deleted permanently')
      : item.reason
        ? t('Failed: {reason}', { reason: translateMessage(t, item.reason) })
        : t('Failed');

  return (
    <div className="history-cleanup-item">
      <strong>{item.project || leafName(item.path)}</strong>
      <span className="history-cleanup-item-path" title={item.path}>
        {item.path}
      </span>
      <div className="history-cleanup-item-meta">
        {item.size !== undefined ? <span>{formatBytes(item.size)}</span> : <span />}
        <Badge tone={item.status === 'failed' ? 'danger' : 'success'}>{outcome}</Badge>
      </div>
      {children}
    </div>
  );
}

function SecurityDetails({ details }: { details: ActivityDetails }) {
  const t = useTranslate();
  const findings = details.findings ?? [];

  return (
    <>
      <dl className="inspector-details">
        <Detail label="Target" value={details.path ?? t('Unknown')} />
        <Detail label="Ecosystems" value={t(securityEcosystemLabel(details.ecosystems))} />
        <Detail label="Findings" value={String(details.findingCount ?? findings.length)} />
        <Detail label="Highest risk" value={t(details.highestRisk ?? 'None')} />
      </dl>

      {details.reason ? <FailureReason value={details.reason} /> : null}
      {findings.length ? <SecurityFindingList findings={findings} /> : null}
    </>
  );
}

function SecurityFindingList({ findings }: { findings: SecurityActivityFinding[] }) {
  const t = useTranslate();
  return (
    <section className="history-drawer-section" aria-labelledby="history-findings-heading">
      <h3 id="history-findings-heading">{t('Findings')}</h3>
      {findings.map((finding, index) => (
        <div key={`${finding.rule}-${finding.source}-${index}`} className="history-cleanup-item">
          <strong>
            {t(finding.rule)} · {t(finding.risk)}
          </strong>
          <span className="history-cleanup-item-path">{finding.source}</span>
          <span className="muted-copy">{translateMessage(t, finding.reason)}</span>
        </div>
      ))}
    </section>
  );
}

function FailureList({ label, items }: { label: string; items: string[] }) {
  const t = useTranslate();
  return (
    <div className="history-drawer-section">
      <h3>{t(label)}</h3>
      <ul className="warning-list">
        {items.map((item, index) => (
          <li key={`${item}-${index}`}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function FailureReason({ value }: { value: string }) {
  const t = useTranslate();
  return <StatusBanner tone="danger">{translateMessage(t, value)}</StatusBanner>;
}

function Detail({ label, value }: { label: string; value: string }) {
  const t = useTranslate();
  return (
    <div>
      <dt>{t(label)}</dt>
      <dd title={value}>{value}</dd>
    </div>
  );
}

function historyStatusTone(status: string): BadgeTone {
  if (status === 'Success') {
    return 'success';
  }
  if (status === 'Partial failure') {
    return 'warning';
  }
  return 'danger';
}

function securityEcosystemLabel(ecosystems: string[] | undefined) {
  if (ecosystems === undefined) {
    return 'All';
  }

  return ecosystems.length ? ecosystems.join(', ') : 'None';
}

function formatHistoryDate(timestampMs: number) {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(timestampMs));
}
