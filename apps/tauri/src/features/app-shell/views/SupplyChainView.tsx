import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { relativePath } from '../../../model/presentation';
import type { AsyncOperationState } from '../../../model/async';
import type {
  LifecycleScript,
  LockfileCheck,
  RiskLevel,
  SecurityFinding,
  SecurityScanResponse,
} from '../../../types/workflow';
import { KnownVulnerabilities, type VulnerabilityLookup } from './KnownVulnerabilities';

type SupplyChainViewProps = {
  root: string;
  operation: AsyncOperationState<SecurityScanResponse>;
  canScan: boolean;
  onScan: () => void | Promise<void>;
  vulnerabilities: VulnerabilityLookup;
  /** Uses the network, so only the button may call it. */
  onQueryVulnerabilities: () => void | Promise<void>;
};

export function SupplyChainView(props: SupplyChainViewProps) {
  const t = useTranslate();
  const lookup = props.vulnerabilities;
  const report = reportFromOperation(props.operation);
  const error = props.operation.status === 'error' ? props.operation.error : null;

  return (
    <div className="view-scroll supply-chain-view">
      <header className="view-header">
        <div className="view-header-copy">
          <h1>Supply Chain</h1>
          <p className="view-subtitle">
            {t(
              'The supply-chain scan inspects lifecycle scripts, dependency sources, and lockfiles offline. It never runs scripts or contacts a service.',
            )}
          </p>
          <p className="view-subtitle">
            {t('Query Vulnerability DB (OSV)')}:{' '}
            {t('Sends only package names and versions to OSV.dev (no code or paths).')}
          </p>
        </div>
        <div className="view-header-actions">
          {lookup.running ? (
            <Button variant="secondary" size="sm" onClick={lookup.stop} disabled={lookup.stopping}>
              {t('Stop')}
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void props.onQueryVulnerabilities()}
              disabled={!props.canScan}
            >
              {t('Query Vulnerability DB (OSV)')}
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            onClick={() => void props.onScan()}
            disabled={!props.canScan}
          >
            Scan Supply Chain
          </Button>
        </div>
      </header>

      <KnownVulnerabilities root={props.root} lookup={lookup} />

      {props.operation.status === 'idle' ? (
        <AsyncStatePanel
          status="idle"
          title="Ready for an explicit scan"
          description="Choose Scan Supply Chain to inspect the selected workspace. Navigating here does not start a scan."
        />
      ) : null}

      {props.operation.status === 'loading' ? (
        <AsyncStatePanel
          status="loading"
          title="Inspecting supply chain inputs"
          description="DustFril is reading supported manifests and lockfiles and applying offline rules."
        />
      ) : null}

      {props.operation.status === 'error' && !report ? (
        <AsyncStatePanel
          status="error"
          title="Supply-chain inspection failed"
          description="The required project input could not be inspected. Malformed or unreadable input is not treated as clean."
          error={error ?? 'The supply-chain scan failed.'}
        />
      ) : null}

      {report ? (
        <SupplyChainResults
          root={props.root}
          report={report}
          staleError={error}
          partial={props.operation.status === 'partial'}
        />
      ) : null}
    </div>
  );
}

function SupplyChainResults({
  root,
  report,
  staleError,
  partial,
}: {
  root: string;
  report: SecurityScanResponse;
  staleError: string | null;
  partial: boolean;
}) {
  const lifecycleScripts = report.lifecycleScripts ?? [];
  const findings = report.findings ?? [];
  const lifecycleFindings = findings.filter((finding) => finding.rule === 'suspicious-script');
  const dependencyFindings = findings.filter((finding) => finding.rule !== 'suspicious-script');
  const highestRisk = highestRiskLevel(findings, lifecycleScripts);
  const hasSupportedInput =
    report.manifests.length > 0 || report.lockfiles.length > 0 || lifecycleScripts.length > 0;
  const t = useTranslate();
  const notices = report.notices ?? [];
  const hasUnsupportedScope =
    notices.length === 0 &&
    report.lockfiles.length === 0 &&
    report.manifests.some((path) => fileName(path) === 'package.json');
  const hasWarnings = partial || hasUnsupportedScope || notices.length > 0;
  const warnings = [
    report.historyWarning,
    hasUnsupportedScope
      ? 'No supported lockfile format was inspected for this package manager; the result is partial.'
      : undefined,
    ...notices.map(
      (notice) =>
        `${t('Not inspected')}: ${relativePath(root, notice.path)} — ${notice.reason}`,
    ),
  ].filter((warning): warning is string => Boolean(warning));
  const context = scanContext(report, lifecycleScripts);

  return (
    <>
      {staleError ? (
        <StatusBanner tone="danger" role="status">
          The latest scan failed: {staleError}. Showing the previous result until another scan
          completes.
        </StatusBanner>
      ) : null}

      {hasWarnings ? (
        <AsyncStatePanel
          status="partial"
          title="Scan completed with a warning"
          description="The security result is available, but part of the requested scope needs review."
          warnings={warnings}
        />
      ) : null}

      <section className="summary-strip" aria-label="Supply-chain scan summary">
        <div className="summary-cell">
          <span className="summary-cell-label">Scan result</span>
          <strong className="summary-cell-value">
            {!hasSupportedInput
              ? 'No input'
              : findings.length
                ? 'Findings'
                : hasWarnings
                  ? 'Partial'
                  : 'No findings'}
          </strong>
        </div>
        <div className="summary-cell">
          <span className="summary-cell-label">Findings</span>
          <strong className="summary-cell-value">{findings.length}</strong>
        </div>
        <div className="summary-cell">
          <span className="summary-cell-label">Highest risk</span>
          <strong className="summary-cell-value">{highestRisk ?? 'None'}</strong>
        </div>
        <div className="summary-cell">
          <span className="summary-cell-label">Ecosystem / manager</span>
          <strong className="summary-cell-value" title={context.join(' · ') || 'Unknown'}>
            {context.join(' · ') || 'Unknown'}
          </strong>
        </div>
      </section>

      {!hasSupportedInput ? (
        <AsyncStatePanel
          status="empty"
          title="No supported project input found"
          description="No supported package manifest, lifecycle script, or lockfile was returned. This is not a clean security verdict."
        />
      ) : null}

      <section className="view-section" aria-labelledby="lifecycle-scripts-heading">
        <div className="view-section-header">
          <h2 id="lifecycle-scripts-heading">Lifecycle scripts</h2>
          <span className="view-section-meta">{lifecycleScripts.length} hooks</span>
        </div>
        <p className="section-caption">
          Core-discovered install and lifecycle hooks. A listed script is not itself a malicious
          finding.
        </p>
        {lifecycleScripts.length ? (
          <div className="disclosure-list">
            {lifecycleScripts.map((script, index) => (
              <LifecycleScriptRow
                key={`${script.package}-${script.scriptType}-${index}`}
                script={script}
                finding={findLifecycleFinding(script, lifecycleFindings)}
              />
            ))}
          </div>
        ) : (
          <p className="muted-copy">No supported lifecycle hooks were found.</p>
        )}
      </section>

      <section className="view-section" aria-labelledby="lockfile-status-heading">
        <div className="view-section-header">
          <h2 id="lockfile-status-heading">Lockfile status</h2>
          <span className="view-section-meta">{report.lockfiles.length} checked</span>
        </div>
        {report.lockfiles.length ? (
          <div className="lockfile-table" role="table" aria-label="Lockfile status">
            <div className="lockfile-row lockfile-row-header" role="row">
              <span role="columnheader">Lockfile</span>
              <span role="columnheader">Format</span>
              <span role="columnheader">Status</span>
            </div>
            {report.lockfiles.map((lockfile) => (
              <LockfileRow
                key={`${lockfile.path}-${lockfile.kind}`}
                root={root}
                lockfile={lockfile}
              />
            ))}
          </div>
        ) : (
          <p className="muted-copy">
            No supported lockfile was checked. Unsupported or not-applicable package managers are
            not reported as a missing npm lockfile.
          </p>
        )}
      </section>

      <section className="view-section" aria-labelledby="dependency-findings-heading">
        <div className="view-section-header">
          <h2 id="dependency-findings-heading">Dependency source findings</h2>
          <span className="view-section-meta">{dependencyFindings.length} findings</span>
        </div>
        {dependencyFindings.length ? (
          <div className="disclosure-list">
            {dependencyFindings.map((finding, index) => (
              <FindingRow finding={finding} key={`${finding.path}-${finding.rule}-${index}`} />
            ))}
          </div>
        ) : (
          <p className="muted-copy">No dependency source or lockfile findings.</p>
        )}
      </section>

      {!findings.length && hasSupportedInput ? (
        <AsyncStatePanel
          status={hasWarnings ? 'partial' : 'success'}
          title={
            hasWarnings ? 'No findings in the analyzed inputs' : 'Scan completed with zero findings'
          }
          description={
            hasWarnings
              ? 'The analyzed inputs produced no findings, but the warning above still needs review.'
              : 'The inspected inputs produced no findings from the supported offline rules.'
          }
        />
      ) : null}
    </>
  );
}

function LifecycleScriptRow({
  script,
  finding,
}: {
  script: LifecycleScript;
  finding: SecurityFinding | undefined;
}) {
  const risk = finding?.riskLevel ?? script.riskLevel;

  return (
    <details className="disclosure-item" open={Boolean(finding)}>
      <summary className="disclosure-summary">
        <span className="disclosure-summary-main">
          <strong>{script.package}</strong>
          <span className="disclosure-summary-sub mono">{script.scriptType}</span>
          <span className="disclosure-summary-sub">{script.packageManager}</span>
        </span>
        <span className="disclosure-summary-meta">
          <Badge tone={finding ? riskBadgeTone(risk) : 'neutral'}>
            {finding ? risk : 'No finding'}
          </Badge>
          <span className="disclosure-chevron" aria-hidden="true">
            ›
          </span>
        </span>
      </summary>
      <div className="disclosure-body">
        <dl className="kv-grid">
          <div className="kv-item">
            <dt>Package manager</dt>
            <dd>{script.packageManager}</dd>
          </div>
          <div className="kv-item">
            <dt>Core risk classification</dt>
            <dd>{script.riskLevel}</dd>
          </div>
          <div className="kv-item">
            <dt>Source</dt>
            <dd className="mono" title={script.manifestPath}>
              {script.manifestPath}
            </dd>
          </div>
        </dl>
        <code className="evidence-code">{script.command}</code>
        <p className="muted-copy">
          {finding?.reason ?? 'No security finding was reported for this lifecycle hook.'}
        </p>
      </div>
    </details>
  );
}

function LockfileRow({ root, lockfile }: { root: string; lockfile: LockfileCheck }) {
  return (
    <div className="lockfile-row" role="row">
      <span className="mono" title={lockfile.path}>
        {relativePath(root, lockfile.path)}
      </span>
      <span>{lockfileFormatLabel(lockfile.kind)}</span>
      <span>
        <Badge tone={lockfileStatusTone(lockfile.status)}>{lockfile.status}</Badge>
      </span>
    </div>
  );
}

function FindingRow({ finding }: { finding: SecurityFinding }) {
  return (
    <details className="disclosure-item" open>
      <summary className="disclosure-summary">
        <span className="disclosure-summary-main">
          <strong>{finding.package ?? 'Workspace input'}</strong>
          <span className="disclosure-summary-sub">{findingLabel(finding.rule)}</span>
        </span>
        <span className="disclosure-summary-meta">
          <Badge tone={riskBadgeTone(finding.riskLevel)}>{finding.riskLevel}</Badge>
          <span className="disclosure-chevron" aria-hidden="true">
            ›
          </span>
        </span>
      </summary>
      <div className="disclosure-body">
        <dl className="kv-grid">
          <div className="kv-item">
            <dt>Source</dt>
            <dd className="mono" title={finding.path}>
              {finding.path}
            </dd>
          </div>
        </dl>
        {finding.evidence ? <code className="evidence-code">{finding.evidence}</code> : null}
        <p className="muted-copy">{finding.reason}</p>
      </div>
    </details>
  );
}

function riskBadgeTone(risk: RiskLevel): BadgeTone {
  switch (risk) {
    case 'Critical':
    case 'High':
      return 'danger';
    case 'Medium':
      return 'warning';
    case 'Low':
      return 'info';
    case 'None':
      return 'neutral';
  }
}

function lockfileStatusTone(status: LockfileCheck['status']): BadgeTone {
  switch (status) {
    case 'Clean':
      return 'success';
    case 'Modified':
    case 'Untracked':
      return 'warning';
    case 'Missing':
      return 'danger';
  }
}

function reportFromOperation(
  operation: AsyncOperationState<SecurityScanResponse>,
): SecurityScanResponse | undefined {
  if ('data' in operation) {
    return operation.data;
  }

  return operation.status === 'loading' || operation.status === 'error'
    ? operation.previous
    : undefined;
}

function findLifecycleFinding(script: LifecycleScript, findings: SecurityFinding[]) {
  return findings.find(
    (finding) =>
      finding.package === script.package &&
      finding.riskLevel === script.riskLevel &&
      finding.evidence === script.command,
  );
}

function scanContext(report: SecurityScanResponse, scripts: LifecycleScript[]) {
  const context = new Set<string>();
  if (report.manifests.some((path) => fileName(path) === 'package.json') || scripts.length) {
    context.add('Node');
  }
  if (report.manifests.some((path) => fileName(path) === 'Cargo.toml')) {
    context.add('Rust');
  }
  for (const script of scripts) {
    context.add(script.packageManager);
  }
  for (const lockfile of report.lockfiles) {
    if (lockfile.kind === 'PackageLockJson') context.add('npm');
    if (lockfile.kind === 'PnpmLockYaml') context.add('pnpm');
    if (lockfile.kind === 'BunLock') context.add('bun');
    if (lockfile.kind === 'CargoLock') context.add('Cargo');
  }
  return [...context];
}

function highestRiskLevel(findings: SecurityFinding[], scripts: LifecycleScript[]): RiskLevel | null {
  const order: RiskLevel[] = ['None', 'Low', 'Medium', 'High', 'Critical'];
  return [
    ...findings.map((finding) => finding.riskLevel),
    ...scripts.map((script) => script.riskLevel),
  ].reduce<RiskLevel | null>((highest, risk) => {
    if (!highest || order.indexOf(risk) > order.indexOf(highest)) {
      return risk;
    }
    return highest;
  }, null);
}

function findingLabel(rule: string) {
  return rule
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function lockfileFormatLabel(kind: LockfileCheck['kind']) {
  switch (kind) {
    case 'PackageLockJson':
      return 'npm';
    case 'PnpmLockYaml':
      return 'pnpm';
    case 'BunLock':
      return 'bun';
    case 'CargoLock':
      return 'Cargo';
  }
}

function fileName(path: string) {
  return path.split(/[\\/]/).pop() ?? path;
}
