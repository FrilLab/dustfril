import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { formatCount } from '../../../lib/format';
import type { AsyncOperationStatus } from '../../../model/async';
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
  result: DependencyInventoryResponse | null;
  operationStatus: AsyncOperationStatus;
  busy: boolean;
  error: string | null;
  onLoad: () => void | Promise<void>;
  onCompare: () => void | Promise<void>;
  onAccept: () => void | Promise<void>;
};

export function DependenciesView(props: DependenciesViewProps) {
  const completeReportAvailable = Boolean(
    props.result?.inventoryFingerprint &&
      props.result.reports.some((report) => report.status === 'complete'),
  );

  return (
    <div className="view-scroll dependencies-view">
      <header className="view-header">
        <div className="view-header-copy">
          <h1>Dependencies</h1>
          <p className="view-subtitle">
            Read-only manifest and lockfile inventory with explicit baseline comparison.
          </p>
        </div>
        <div className="view-header-actions">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void props.onLoad()}
            disabled={props.busy || !props.root}
          >
            Load Inventory
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void props.onCompare()}
            disabled={props.busy || !props.root}
          >
            Compare Baseline
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void props.onAccept()}
            disabled={props.busy || !completeReportAvailable}
          >
            Accept Baseline
          </Button>
        </div>
      </header>

      {props.error && props.operationStatus === 'error' ? (
        <StatusBanner tone="danger" role="alert">
          {props.error}
        </StatusBanner>
      ) : null}

      {props.operationStatus === 'loading' && !props.result ? (
        <AsyncStatePanel
          status="loading"
          title="Loading dependency inventory"
          description="DustFril is reading supported manifests and lockfiles."
        />
      ) : props.result ? (
        <>
          {props.operationStatus === 'loading' ? (
            <StatusBanner tone="info" role="status">
              Refreshing the inventory…
            </StatusBanner>
          ) : null}
          <InventorySection reports={props.result.reports} />
          {props.result.diff ? <BaselineSection diff={props.result.diff} /> : null}
        </>
      ) : props.operationStatus === 'error' ? (
        <AsyncStatePanel
          status="error"
          title="Dependency inventory failed"
          description="The inventory could not be read. A parse failure is not treated as zero dependencies."
          error={props.error ?? undefined}
        />
      ) : (
        <AsyncStatePanel
          status="idle"
          title="Inspect this workspace"
          description="Load the current dependency inventory, or compare it with the stored accepted baseline."
        />
      )}
    </div>
  );
}

function InventorySection({ reports }: { reports: DependencyReport[] }) {
  return (
    <section className="view-section view-section-first" aria-labelledby="dependency-inventory-heading">
      <div className="view-section-header">
        <h2 id="dependency-inventory-heading">Current inventory</h2>
        <span className="view-section-meta">
          {formatCount(reports.length)} report{reports.length === 1 ? '' : 's'}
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
  const statusLabel = reportStatusLabel(report.status);

  return (
    <article className="dependency-report">
      <div className="dependency-report-header">
        <h2>{report.ecosystem}</h2>
        <Badge tone={reportStatusTone(report.status)}>{statusLabel}</Badge>
      </div>

      <dl className="kv-grid">
        <div className="kv-item">
          <dt>Manifest</dt>
          <dd className="mono" title={report.manifest}>
            {report.manifest}
          </dd>
        </div>
        <div className="kv-item">
          <dt>Format</dt>
          <dd>{report.manifestFormat ?? 'Not reported'}</dd>
        </div>
        {report.lockfile ? (
          <div className="kv-item">
            <dt>Lockfile</dt>
            <dd title={report.lockfile.path}>
              {report.lockfile.kind ?? 'Unrecognized format'} ·{' '}
              {lockfileStatusLabel(report.lockfile.status)}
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
        <div className="dependency-inline-list" aria-label={`${report.ecosystem} direct categories`}>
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
              <strong>Duplicate resolved versions</strong>
            </span>
            <span className="disclosure-summary-meta">
              <span className="view-section-meta">
                {formatCount(report.duplicateVersions.length)} package(s)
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
              <p className="muted-copy">No duplicate resolved versions reported.</p>
            )}
          </div>
        </details>

        <details className="disclosure-item" open={report.resolvedDependencies.length > 0}>
          <summary className="disclosure-summary">
            <span className="disclosure-summary-main">
              <strong>Resolved packages</strong>
            </span>
            <span className="disclosure-summary-meta">
              <span className="view-section-meta">
                {formatCount(report.resolvedDependencies.length)} entries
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
                aria-label={`${report.ecosystem} resolved packages`}
              >
                <div className="dependency-entry-row dependency-entry-header" role="row">
                  <span role="columnheader">Package</span>
                  <span role="columnheader">Version</span>
                  <span role="columnheader">Scope</span>
                  <span role="columnheader">Source</span>
                </div>
                {report.resolvedDependencies.map((entry) => (
                  <DependencyEntryRow entry={entry} key={entryKey(entry)} />
                ))}
              </div>
            ) : (
              <p className="muted-copy">No resolved package entries are available.</p>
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
  const available = metric?.status === 'available' && metric.value !== null;
  const displayValue = metric
    ? available
      ? formatCount(metric.value ?? 0)
      : metricStatusLabel(metric.status)
    : (value ?? 'Unknown');

  return (
    <div className="summary-cell">
      <span className="summary-cell-label">{label}</span>
      <strong
        className={`summary-cell-value${metric && !available ? ' summary-cell-value-muted' : ''}`}
      >
        {displayValue}
      </strong>
      {metric && !available && metric.reason ? (
        <span className="summary-cell-detail" title={metric.reason}>
          {metric.reason}
        </span>
      ) : null}
    </div>
  );
}

function DependencyEntryRow({ entry }: { entry: DependencyEntry }) {
  return (
    <div className="dependency-entry-row" role="row">
      <strong className="mono" title={entry.name}>
        {entry.name}
      </strong>
      <span className="mono">{entry.version}</span>
      <span>
        <Badge tone={scopeTone(entry.scope)}>{scopeLabel(entry.scope)}</Badge>
      </span>
      <span className="mono" title={entry.source ?? undefined}>
        {entry.source ?? 'Not reported'}
      </span>
    </div>
  );
}

function BaselineSection({ diff }: { diff: DependencyDiff }) {
  const groups: Array<{ label: string; changes: DependencyChange[] }> = [
    { label: 'Added', changes: diff.added },
    { label: 'Removed', changes: diff.removed },
    { label: 'Version changed', changes: diff.versionChanges },
    { label: 'Source changed', changes: diff.sourceChanges },
  ];

  return (
    <section className="view-section" aria-labelledby="dependency-baseline-heading">
      <div className="view-section-header">
        <h2 id="dependency-baseline-heading">Baseline comparison</h2>
        <Badge tone={baselineStatusTone(diff.baselineStatus)}>
          {baselineStatusLabel(diff.baselineStatus)}
        </Badge>
      </div>
      <p className="section-caption">
        {baselineSummary(diff)} Identity: <code title={diff.workspaceId}>{diff.workspaceId}</code>
      </p>

      {diff.warnings.length ? <WarningList warnings={diff.warnings} /> : null}
      {diff.baselineStatus === 'unavailable' ? (
        <StatusBanner tone="warning" role="status">
          Comparison is unavailable because no complete inventory was returned. The stored baseline
          was not changed.
        </StatusBanner>
      ) : null}
      {!hasDependencyChanges(diff) ? (
        <p className="muted-copy">No logical dependency changes detected.</p>
      ) : (
        <div className="dependency-report-list">
          {groups.map((group) =>
            group.changes.length ? (
              <section key={group.label}>
                <div className="view-section-header">
                  <h3>{group.label}</h3>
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
  const previous = change.previous;
  const current = change.current;
  const entry = current ?? previous;

  return (
    <div className="dependency-change-row">
      <div className="min-width-zero">
        <strong className="mono">{entry?.name ?? 'Unknown package'}</strong>{' '}
        <span>
          {entry ? `${entry.ecosystem} · ${scopeLabel(entry.scope)}` : 'No package context reported'}
        </span>
      </div>
      <span className="mono">
        {previous && current
          ? `${dependencyLabel(previous)} → ${dependencyLabel(current)}`
          : entry
            ? dependencyLabel(entry)
            : 'No version reported'}
      </span>
    </div>
  );
}

function WarningList({ warnings }: { warnings: string[] }) {
  return (
    <ul className="warning-list">
      {warnings.map((warning) => (
        <li key={warning}>{warning}</li>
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
