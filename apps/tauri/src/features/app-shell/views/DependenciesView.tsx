import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { ItemRow } from '../../../components/ItemRow';
import { StoppedNotice } from '../../../components/OperationNotice';
import { Table } from '../../../components/PackageTable';
import { PathActions } from '../../../components/PathActions';
import { ScanHeader } from '../../../components/ScanHeader';
import { FoldSection, SectionHeader } from '../../../components/SectionHeader';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { countLabel, useTranslate, type Translate } from '../../../i18n/language';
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
    <section className="view-scroll" aria-labelledby="dependencies-title">
      <ScanHeader
        titleId="dependencies-title"
        title="Dependencies"
        hint="Read-only manifest and lockfile inventory with explicit baseline comparison."
        action="Load Inventory"
        idle="Load the current dependency inventory, or compare it with the stored accepted baseline."
        scan={{
          review: result,
          running: status === 'loading',
          error: status === 'stopped' ? OPERATION_CANCELLED : null,
        }}
        disabled={props.busy || !props.root}
        onScan={() => void props.onLoad()}
        extraAction={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void props.onCompare()}
              disabled={props.busy || !props.root}
            >
              {t('Compare Baseline')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void props.onAccept()}
              disabled={props.busy || !completeReportAvailable}
            >
              {t('Accept Baseline')}
            </Button>
          </>
        }
      />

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
      ) : null}
    </section>
  );
}

function InventorySection({ reports }: { reports: DependencyReport[] }) {
  const t = useTranslate();
  return (
    <section className="view-section" aria-labelledby="dependency-inventory-heading">
      <SectionHeader
        id="dependency-inventory-heading"
        title="Current inventory"
        meta={countLabel(t, reports.length, '{count} report', '{count} reports')}
      />
      <div className="review-table">
        {reports.map((report) => (
          <ReportRow key={report.ecosystem} report={report} open={reports.length === 1} />
        ))}
      </div>
    </section>
  );
}

function ReportRow({ report, open }: { report: DependencyReport; open: boolean }) {
  const t = useTranslate();
  const categories = Object.entries(report.directDependencyCounts);
  // Why a number is missing, in full view and said once.
  const limits = [
    ...new Set(
      [
        ...report.warnings,
        report.resolvedDependencyCount.reason,
        report.transitiveDependencyCount.reason,
      ].filter((reason) => reason !== null),
    ),
  ];

  return (
    <ItemRow
      open={open}
      title={<h2>{report.ecosystem}</h2>}
      badges={
        <Badge tone={reportStatusTone(report.status)}>{t(reportStatusLabel(report.status))}</Badge>
      }
      note={[
        // An unsupported project was not counted, which is not zero.
        `${t('Unique direct')} ${
          report.status === 'unsupported' ? t('Unknown') : formatCount(report.directDependencyTotal)
        }`,
        `${t('Resolved packages')} ${metricText(report.resolvedDependencyCount, t)}`,
        `${t('Transitive')} ${metricText(report.transitiveDependencyCount, t)}`,
      ].join(' · ')}
      actions={<PathActions path={report.manifest} openPath={report.manifest} />}
      footer={limits.length ? <WarningList warnings={limits} /> : null}
    >
      <dl className="kv-grid">
        <div className="kv-item">
          <dt>{t('Manifest')}</dt>
          <dd className="mono">{report.manifest}</dd>
        </div>
        <div className="kv-item">
          <dt>{t('Format')}</dt>
          <dd>{report.manifestFormat ?? t('Not reported')}</dd>
        </div>
        {report.lockfile ? (
          <div className="kv-item">
            <dt>{t('Lockfile')}</dt>
            <dd title={report.lockfile.path}>
              {report.lockfile.format ?? report.lockfile.kind ?? t('Unrecognized format')} ·{' '}
              {t(lockfileStatusLabel(report.lockfile.status))}
            </dd>
          </div>
        ) : null}
        {categories.map(([category, count]) => (
          <div className="kv-item" key={category}>
            <dt>{category}</dt>
            <dd>{formatCount(count)}</dd>
          </div>
        ))}
      </dl>

      {report.status === 'complete' ? (
        <div className="row-part">
          <h3>
            {t('Duplicate resolved versions')}{' '}
            <span className="fold-count">{formatCount(report.duplicateVersions.length)}</span>
          </h3>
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
      ) : null}

      <div className="row-part">
        <h3>
          {t('Resolved packages')}{' '}
          {report.resolvedDependencies.length ? (
            <span className="fold-count">{formatCount(report.resolvedDependencies.length)}</span>
          ) : null}
        </h3>
        {report.resolvedDependencies.length ? (
          <Table
            label={t('{ecosystem} resolved packages', { ecosystem: report.ecosystem })}
            columns={['Package', 'Version', 'Scope', 'Source']}
          >
            {report.resolvedDependencies.map((entry) => (
              <DependencyEntryRow entry={entry} key={entryKey(entry)} />
            ))}
          </Table>
        ) : (
          <p className="muted-copy">{t('No resolved package entries are available.')}</p>
        )}
      </div>
    </ItemRow>
  );
}

function metricText(metric: DependencyMetric, t: Translate) {
  return metric.status === 'available' && metric.value !== null
    ? formatCount(metric.value)
    : t(metricStatusLabel(metric.status));
}

function DependencyEntryRow({ entry }: { entry: DependencyEntry }) {
  const t = useTranslate();
  return (
    <div className="dependency-entry-row" role="row">
      <strong className="mono" role="cell" title={entry.name}>
        {entry.name}
      </strong>
      <span className="mono" role="cell">{entry.version}</span>
      <span role="cell">
        <Badge tone={scopeTone(entry.scope)}>{t(scopeLabel(entry.scope))}</Badge>
      </span>
      <span className="mono" role="cell" title={entry.source ?? undefined}>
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
    <>
      <section className="view-section" aria-labelledby="dependency-baseline-heading">
        <SectionHeader id="dependency-baseline-heading" title="Baseline comparison">
          <Badge tone={baselineStatusTone(diff.baselineStatus)}>
            {t(baselineStatusLabel(diff.baselineStatus))}
          </Badge>
        </SectionHeader>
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
        ) : null}
      </section>
      {groups.map(({ label, changes }) =>
        changes.length ? (
          <FoldSection
            key={label}
            id={`dependency-changes-${label.replace(' ', '-').toLowerCase()}`}
            title={label}
            rows={changes.length}
          >
            <div className="review-table">
              {changes.map((change, index) => (
                <ChangeRow key={`${index}-${changeKey(change)}`} change={change} />
              ))}
            </div>
          </FoldSection>
        ) : null,
      )}
    </>
  );
}

function ChangeRow({ change }: { change: DependencyChange }) {
  const t = useTranslate();
  const { previous, current } = change;
  const entry = current ?? previous;

  return (
    <ItemRow
      title={<strong className="mono">{entry?.name ?? t('Unknown package')}</strong>}
      facts={
        entry
          ? [entry.ecosystem, t(scopeLabel(entry.scope))]
          : [t('No package context reported')]
      }
      note={
        <span className="mono">
          {previous && current
            ? `${dependencyLabel(previous)} → ${dependencyLabel(current)}`
            : entry
              ? dependencyLabel(entry)
              : t('No version reported')}
        </span>
      }
    />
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
