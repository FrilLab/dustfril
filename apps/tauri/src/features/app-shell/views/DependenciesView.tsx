import { PlayIcon, RefreshIcon } from '../../../components/icons';
import { IconButton } from '../../../components/ui/IconButton';
import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { ScanMark, StoppedNotice } from '../../../components/OperationNotice';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { countLabel, useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatCount } from '../../../lib/format';
import {
  OPERATION_CANCELLED,
  operationData,
  type AsyncOperationState,
} from '../../../model/async';
import type {
  DependencyChange,
  DependencyDiff,
  DependencyEntry,
  DependencyInventoryResponse,
  DependencyMetric,
  DependencyReport,
} from '../../../types/workflow';

type DependenciesViewProps = {
  root: string;
  operation: AsyncOperationState<DependencyInventoryResponse>;
  busy: boolean;
  onLoad: () => void | Promise<void>;
  onCompare: () => void | Promise<void>;
  onAccept: () => void | Promise<void>;
};

export function DependenciesView(props: DependenciesViewProps) {
  const t = useTranslate();
  const { status } = props.operation;
  const result = operationData(props.operation);
  const error = props.operation.status === 'error' ? props.operation.error : null;
  const completeReportAvailable = Boolean(
    result?.inventoryFingerprint &&
      result.reports.some((report) => report.status === 'complete'),
  );

  return (
    <div className="view-scroll dependencies-view">
      <header className="view-header">
        <div className="view-header-copy">
          <h1>{t('Dependencies')}</h1>
          {status === 'stopped' ? (
            <ScanMark scan={{ review: result, running: false, error: OPERATION_CANCELLED }} />
          ) : null}
          <p className="view-subtitle">
            {t('Read-only manifest and lockfile inventory with explicit baseline comparison.')}
          </p>
        </div>
        <div className="view-header-actions">
          <IconButton
            variant={result ? 'ghost' : 'primary'}
            label={t('Load Inventory')}
            icon={result ? <RefreshIcon /> : <PlayIcon />}
            onClick={() => void props.onLoad()}
            disabled={props.busy || !props.root}
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void props.onCompare()}
            disabled={props.busy || !props.root}
          >
            {t('Compare Baseline')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void props.onAccept()}
            disabled={props.busy || !completeReportAvailable}
          >
            {t('Accept Baseline')}
          </Button>
        </div>
      </header>

      {error && result ? (
        <StatusBanner tone="danger" role="alert">
          {translateMessage(t, error)}
        </StatusBanner>
      ) : null}

      {status === 'loading' && !result ? (
        <AsyncStatePanel
          status="loading"
          title="Loading dependency inventory"
          description="DustFril is reading supported manifests and lockfiles."
        />
      ) : result ? (
        <>
          {status === 'loading' ? (
            <StatusBanner tone="info" role="status">{t('Refreshing the inventory…')}</StatusBanner>
          ) : null}
          <InventorySection reports={result.reports} />
          {result.diff ? <BaselineSection diff={result.diff} /> : null}
        </>
      ) : status === 'stopped' ? (
        <StoppedNotice />
      ) : status === 'error' ? (
        <AsyncStatePanel
          status="error"
          title="Dependency inventory failed"
          description="The inventory could not be read. A parse failure is not treated as zero dependencies."
          error={error ?? undefined}
        />
      ) : (
        <p className="muted-copy">
          {t(
            'Load the current dependency inventory, or compare it with the stored accepted baseline.',
          )}
        </p>
      )}
    </div>
  );
}

function InventorySection({ reports }: { reports: DependencyReport[] }) {
  const t = useTranslate();
  return (
    <section className="view-section view-section-first" aria-labelledby="dependency-inventory-heading">
      <div className="view-section-header">
        <h2 id="dependency-inventory-heading">{t('Current inventory')}</h2>
        <span className="view-section-meta">
          {countLabel(t, reports.length, '{count} report', '{count} reports')}
        </span>
      </div>
      <div className="dependency-report-list">
        {reports.map((report) => (
          <DependencyReportSection key={report.ecosystem} report={report} />
        ))}
      </div>
    </section>
  );
}

function DependencyReportSection({ report }: { report: DependencyReport }) {
  const t = useTranslate();
  const statusLabel = reportStatusLabel(report.status);

  return (
    <article className="dependency-report">
      <div className="dependency-report-header">
        <h2>{report.ecosystem}</h2>
        <Badge tone={reportStatusTone(report.status)}>{t(statusLabel)}</Badge>
      </div>

      <dl className="kv-grid">
        <div className="kv-item">
          <dt>{t('Manifest')}</dt>
          <dd className="mono" title={report.manifest}>
            {report.manifest}
          </dd>
        </div>
        <div className="kv-item">
          <dt>{t('Format')}</dt>
          <dd>{report.manifestFormat ?? t('Not reported')}</dd>
        </div>
        {report.lockfile ? (
          <div className="kv-item">
            <dt>{t('Lockfile')}</dt>
            <dd title={report.lockfile.path}>
              {report.lockfile.kind ?? t('Unrecognized format')} ·{' '}
              {t(lockfileStatusLabel(report.lockfile.status))}
            </dd>
          </div>
        ) : null}
      </dl>

      <div className="summary-strip">
        <MetricCell label="Unique direct" value={formatCount(report.directDependencyTotal)} />
        <MetricCell label="Resolved packages" metric={report.resolvedDependencyCount} />
        <MetricCell label="Transitive" metric={report.transitiveDependencyCount} />
      </div>

      {Object.keys(report.directDependencyCounts).length ? (
        <div className="dependency-inline-list" aria-label={t('{ecosystem} direct categories', { ecosystem: report.ecosystem })}>
          {Object.entries(report.directDependencyCounts).map(([category, count]) => (
            <span className="dependency-category-chip" key={category}>
              <span>{category}</span>
              <strong>{formatCount(count)}</strong>
            </span>
          ))}
        </div>
      ) : null}

      <div className="disclosure-list">
        <details className="disclosure-item" open={report.duplicateVersions.length > 0}>
          <summary className="disclosure-summary">
            <span className="disclosure-summary-main">
              <strong>{t('Duplicate resolved versions')}</strong>
            </span>
            <span className="disclosure-summary-meta">
              <span className="view-section-meta">
                {countLabel(t, report.duplicateVersions.length, '{count} package', '{count} packages')}
              </span>
              <span className="disclosure-chevron" aria-hidden="true">
                ›
              </span>
            </span>
          </summary>
          <div className="disclosure-body">
            {report.duplicateVersions.length ? (
              <div className="dependency-change-list">
                {report.duplicateVersions.map((duplicate) => (
                  <div className="dependency-change-row" key={duplicate.name}>
                    <strong className="mono">{duplicate.name}</strong>
                    <span className="mono">{duplicate.versions.join(' · ')}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted-copy">{t('No duplicate resolved versions reported.')}</p>
            )}
          </div>
        </details>

        <details className="disclosure-item" open={report.resolvedDependencies.length > 0}>
          <summary className="disclosure-summary">
            <span className="disclosure-summary-main">
              <strong>{t('Resolved packages')}</strong>
            </span>
            <span className="disclosure-summary-meta">
              <span className="view-section-meta">
                {t('{count} entries', { count: formatCount(report.resolvedDependencies.length) })}
              </span>
              <span className="disclosure-chevron" aria-hidden="true">
                ›
              </span>
            </span>
          </summary>
          <div className="disclosure-body">
            {report.resolvedDependencies.length ? (
              <div
                className="dependency-entry-list"
                role="table"
                aria-label={t('{ecosystem} resolved packages', { ecosystem: report.ecosystem })}
              >
                <div className="dependency-entry-row dependency-entry-header" role="row">
                  <span role="columnheader">{t('Package')}</span>
                  <span role="columnheader">{t('Version')}</span>
                  <span role="columnheader">{t('Scope')}</span>
                  <span role="columnheader">{t('Source')}</span>
                </div>
                {report.resolvedDependencies.map((entry) => (
                  <DependencyEntryRow entry={entry} key={entryKey(entry)} />
                ))}
              </div>
            ) : (
              <p className="muted-copy">{t('No resolved package entries are available.')}</p>
            )}
          </div>
        </details>
      </div>

      {report.warnings.length ? <WarningList warnings={report.warnings} /> : null}
    </article>
  );
}

function MetricCell({
  label,
  metric,
  value,
}: {
  label: string;
  metric?: DependencyMetric;
  value?: string;
}) {
  const t = useTranslate();
  const available = metric?.status === 'available' && metric.value !== null;
  const displayValue = metric
    ? available
      ? formatCount(metric.value ?? 0)
      : t(metricStatusLabel(metric.status))
    : (value ?? t('Unknown'));

  return (
    <div className="summary-cell">
      <span className="summary-cell-label">{t(label)}</span>
      <strong
        className={`summary-cell-value${metric && !available ? ' summary-cell-value-muted' : ''}`}
      >
        {displayValue}
      </strong>
      {metric && !available && metric.reason ? (
        <span className="summary-cell-detail" title={translateMessage(t, metric.reason)}>
          {translateMessage(t, metric.reason)}
        </span>
      ) : null}
    </div>
  );
}

function DependencyEntryRow({ entry }: { entry: DependencyEntry }) {
  const t = useTranslate();
  return (
    <div className="dependency-entry-row" role="row">
      <strong className="mono" title={entry.name}>
        {entry.name}
      </strong>
      <span className="mono">{entry.version}</span>
      <span>
        <Badge tone={scopeTone(entry.scope)}>{t(scopeLabel(entry.scope))}</Badge>
      </span>
      <span className="mono" title={entry.source ?? undefined}>
        {entry.source ?? t('Not reported')}
      </span>
    </div>
  );
}

function BaselineSection({ diff }: { diff: DependencyDiff }) {
  const t = useTranslate();
  const groups: Array<{ label: string; changes: DependencyChange[] }> = [
    { label: 'Added', changes: diff.added },
    { label: 'Removed', changes: diff.removed },
    { label: 'Version changed', changes: diff.versionChanges },
    { label: 'Source changed', changes: diff.sourceChanges },
  ];

  return (
    <section className="view-section" aria-labelledby="dependency-baseline-heading">
      <div className="view-section-header">
        <h2 id="dependency-baseline-heading">{t('Baseline comparison')}</h2>
        <Badge tone={baselineStatusTone(diff.baselineStatus)}>
          {t(baselineStatusLabel(diff.baselineStatus))}
        </Badge>
      </div>
      <p className="section-caption">
        {t(baselineSummary(diff))} {t('Identity:')}{' '}
        <code title={diff.workspaceId}>{diff.workspaceId}</code>
      </p>

      {diff.warnings.length ? <WarningList warnings={diff.warnings} /> : null}
      {diff.baselineStatus === 'unavailable' ? (
        <StatusBanner tone="warning" role="status">
          {t(
            'Comparison is unavailable because no complete inventory was returned. The stored baseline was not changed.',
          )}
        </StatusBanner>
      ) : null}
      {!hasDependencyChanges(diff) ? (
        <p className="muted-copy">{t('No logical dependency changes detected.')}</p>
      ) : (
        <div className="dependency-report-list">
          {groups.map((group) =>
            group.changes.length ? (
              <section key={group.label}>
                <div className="view-section-header">
                  <h3>{t(group.label)}</h3>
                  <span className="view-section-meta">{formatCount(group.changes.length)}</span>
                </div>
                <div className="dependency-change-list">
                  {group.changes.map((change, index) => (
                    <DependencyChangeRow
                      key={`${group.label}-${index}-${changeKey(change)}`}
                      change={change}
                    />
                  ))}
                </div>
              </section>
            ) : null,
          )}
        </div>
      )}
    </section>
  );
}

function DependencyChangeRow({ change }: { change: DependencyChange }) {
  const t = useTranslate();
  const previous = change.previous;
  const current = change.current;
  const entry = current ?? previous;

  return (
    <div className="dependency-change-row">
      <div className="min-width-zero">
        <strong className="mono">{entry?.name ?? t('Unknown package')}</strong>{' '}
        <span>
          {entry ? `${entry.ecosystem} · ${t(scopeLabel(entry.scope))}` : t('No package context reported')}
        </span>
      </div>
      <span className="mono">
        {previous && current
          ? `${dependencyLabel(previous)} → ${dependencyLabel(current)}`
          : entry
            ? dependencyLabel(entry)
            : t('No version reported')}
      </span>
    </div>
  );
}

function WarningList({ warnings }: { warnings: string[] }) {
  const t = useTranslate();
  return (
    <ul className="warning-list">
      {warnings.map((warning) => (
        <li key={warning}>{translateMessage(t, warning)}</li>
      ))}
    </ul>
  );
}

function entryKey(entry: DependencyEntry) {
  return `${entry.ecosystem}-${entry.name}-${entry.version}-${entry.source ?? 'unknown'}-${entry.scope}`;
}

function changeKey(change: DependencyChange) {
  return `${change.current ? entryKey(change.current) : ''}-${change.previous ? entryKey(change.previous) : ''}`;
}

function dependencyLabel(entry: DependencyEntry) {
  return `${entry.version}${entry.source ? ` · ${entry.source}` : ''}`;
}

function reportStatusLabel(status: DependencyReport['status']) {
  switch (status) {
    case 'complete':
      return 'Complete';
    case 'missingLockfile':
      return 'Missing lockfile';
    case 'unsupported':
      return 'Unsupported';
  }
}

function reportStatusTone(status: DependencyReport['status']): BadgeTone {
  switch (status) {
    case 'complete':
      return 'success';
    case 'missingLockfile':
      return 'warning';
    case 'unsupported':
      return 'neutral';
  }
}

function metricStatusLabel(status: DependencyMetric['status']) {
  return status === 'unknown' ? 'Unknown' : 'Unsupported';
}

function lockfileStatusLabel(status: NonNullable<DependencyReport['lockfile']>['status']) {
  switch (status) {
    case 'parsed':
      return 'Parsed';
    case 'missing':
      return 'Missing';
    case 'unsupported':
      return 'Unsupported';
  }
}

function scopeLabel(scope: DependencyEntry['scope']) {
  switch (scope) {
    case 'direct':
      return 'Direct';
    case 'transitive':
      return 'Transitive';
    case 'unknown':
      return 'Unknown';
  }
}

function scopeTone(scope: DependencyEntry['scope']): BadgeTone {
  switch (scope) {
    case 'direct':
      return 'info';
    case 'transitive':
      return 'neutral';
    case 'unknown':
      return 'warning';
  }
}

function baselineStatusLabel(status: DependencyDiff['baselineStatus']) {
  switch (status) {
    case 'baselineCreated':
      return 'Baseline created';
    case 'compared':
      return 'Compared';
    case 'unavailable':
      return 'Unavailable';
  }
}

function baselineStatusTone(status: DependencyDiff['baselineStatus']): BadgeTone {
  switch (status) {
    case 'baselineCreated':
      return 'info';
    case 'compared':
      return 'success';
    case 'unavailable':
      return 'warning';
  }
}

function baselineSummary(diff: DependencyDiff) {
  switch (diff.baselineStatus) {
    case 'baselineCreated':
      return 'The first complete observation established the baseline. No dependencies are treated as newly added.';
    case 'compared':
      return hasDependencyChanges(diff)
        ? 'Changes are shown below. Compare does not update the accepted baseline.'
        : 'The current logical inventory matches the accepted baseline.';
    case 'unavailable':
      return 'A complete inventory is required before the current state can be compared.';
  }
}

function hasDependencyChanges(diff: DependencyDiff) {
  return Boolean(
    diff.added.length ||
      diff.removed.length ||
      diff.versionChanges.length ||
      diff.sourceChanges.length,
  );
}
