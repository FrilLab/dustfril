import { useMemo, useState, type ReactNode } from 'react';
import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { StoppedNotice } from '../../../components/OperationNotice';
import { SearchIcon } from '../../../components/icons';
import { PathActions } from '../../../components/PathActions';
import { WebSearchButton } from '../../../components/WebSearch/WebSearch';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { countLabel, useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { operationData, type AsyncOperationState } from '../../../model/async';
import { relativePath } from '../../../model/presentation';
import {
  actionLabels,
  conditionLabels,
  highestRiskLevel,
  impactLabels,
  lockfileRisk,
  packageLabel,
  riskBadgeTone,
  riskRank,
  sortByRisk,
} from '../../../model/security';
import type {
  LifecycleScript,
  LockfileCheck,
  RunOptions,
  SecurityFinding,
  SecurityGuidance,
  SecurityScanResponse,
} from '../../../types/workflow';
import type { VulnerabilityLookupConsent } from '../../../types/vulnerability';
import { LookupConsentDialog } from './LookupConsentDialog';
import { KnownVulnerabilities, type VulnerabilityLookup } from './KnownVulnerabilities';

type SupplyChainViewProps = {
  root: string;
  operation: AsyncOperationState<SecurityScanResponse>;
  canScan: boolean;
  onScan: () => void | Promise<void>;
  vulnerabilities: VulnerabilityLookup;
  /** What a lookup covers. */
  lookupOptions: RunOptions;
  /** Uses the network, so only an agreed list may call it. */
  onQueryVulnerabilities: (consent: VulnerabilityLookupConsent) => void | Promise<void>;
};

export function SupplyChainView(props: SupplyChainViewProps) {
  const t = useTranslate();
  const [reviewing, setReviewing] = useState(false);
  const lookup = props.vulnerabilities;
  const report = operationData(props.operation);
  const error = props.operation.status === 'error' ? props.operation.error : null;

  return (
    <div className="view-scroll supply-chain-view">
      <header className="view-header">
        <div className="view-header-copy">
          <h1>{t('Supply Chain')}</h1>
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
              onClick={() => setReviewing(true)}
              disabled={!props.canScan}
            >
              {t('Query Vulnerability DB (OSV)')}…
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            onClick={() => void props.onScan()}
            disabled={!props.canScan}
          >
            {t('Scan Supply Chain')}
          </Button>
        </div>
      </header>

      {reviewing ? (
        <LookupConsentDialog
          options={props.lookupOptions}
          onClose={() => setReviewing(false)}
          onAgree={(consent) => {
            setReviewing(false);
            void props.onQueryVulnerabilities(consent);
          }}
        />
      ) : null}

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

      {props.operation.status === 'stopped' ? (
        <StoppedNotice hasPrevious={report !== undefined} />
      ) : null}

      {props.operation.status === 'error' && !report ? (
        <AsyncStatePanel
          status="error"
          title="Supply-chain inspection failed"
          description="The required project input could not be inspected. Malformed or unreadable input is not treated as clean."
          error={error ?? t('The supply-chain scan failed.')}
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
  const t = useTranslate();
  const lifecycleScripts = report.lifecycleScripts ?? [];
  const findings = useMemo(
    () => sortByRisk(report.findings ?? [], (finding) => finding.riskLevel),
    [report],
  );
  const lockfiles = sortByRisk(report.lockfiles, (lockfile) => lockfileRisk(lockfile.status));
  const highestRisk = highestRiskLevel(
    [...findings, ...lifecycleScripts].map(({ riskLevel }) => riskLevel),
  );
  const hasSupportedInput =
    report.manifests.length > 0 || report.lockfiles.length > 0 || lifecycleScripts.length > 0;
  const notices = report.notices ?? [];
  const hasUnsupportedScope =
    notices.length === 0 &&
    report.lockfiles.length === 0 &&
    report.manifests.some((path) => fileName(path) === 'package.json');
  const hasWarnings = partial || hasUnsupportedScope || notices.length > 0;
  const warnings = [
    report.historyWarning,
    hasUnsupportedScope
      ? t(
          'No supported lockfile format was inspected for this package manager; the result is partial.',
        )
      : undefined,
    ...notices.map(
      (notice) =>
        `${t('Not inspected')}: ${relativePath(root, notice.path)} — ${translateMessage(t, notice.reason)}`,
    ),
  ].filter((warning): warning is string => Boolean(warning));
  const context = scanContext(report, lifecycleScripts);

  return (
    <>
      {staleError ? (
        <StatusBanner tone="danger" role="status">
          {t(
            'The latest scan failed: {error}. Showing the previous result until another scan completes.',
            { error: translateMessage(t, staleError) },
          )}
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

      <section className="summary-strip" aria-label={t('Supply-chain scan summary')}>
        <SummaryCell label={t('Scan result')}>
          {t(
            !hasSupportedInput
              ? 'No input'
              : findings.length
                ? 'Findings'
                : hasWarnings
                  ? 'Partial'
                  : 'No findings',
          )}
        </SummaryCell>
        <SummaryCell label={t('Findings')}>{findings.length}</SummaryCell>
        <SummaryCell label={t('Highest risk')}>{t(highestRisk ?? 'None')}</SummaryCell>
        <SummaryCell label={t('Ecosystem / manager')} title={context.join(' · ')}>
          {context.join(' · ') || t('Unknown')}
        </SummaryCell>
      </section>

      {!hasSupportedInput ? (
        <AsyncStatePanel
          status="empty"
          title="No supported project input found"
          description="No supported package manifest, lifecycle script, or lockfile was returned. This is not a clean security verdict."
        />
      ) : null}

      <section className="view-section" aria-labelledby="security-findings-heading">
        <div className="view-section-header">
          <h2 id="security-findings-heading">{t('Findings')}</h2>
          <span className="view-section-meta">
            {countLabel(t, findings.length, '{count} finding', '{count} findings')}
          </span>
        </div>
        {findings.length ? (
          <div className="disclosure-list">
            {findings.map((finding, index) => (
              <FindingRow finding={finding} key={`${finding.path}-${finding.rule}-${index}`} />
            ))}
          </div>
        ) : hasSupportedInput ? (
          <AsyncStatePanel
            status={hasWarnings ? 'partial' : 'success'}
            title={
              hasWarnings
                ? 'No findings in the analyzed inputs'
                : 'Scan completed with zero findings'
            }
            description={
              hasWarnings
                ? 'The analyzed inputs produced no findings, but the warning above still needs review.'
                : 'The inspected inputs produced no findings from the supported offline rules.'
            }
          />
        ) : (
          <p className="muted-copy">{t('Nothing was inspected.')}</p>
        )}
      </section>

      <section className="view-section" aria-labelledby="lockfile-status-heading">
        <div className="view-section-header">
          <h2 id="lockfile-status-heading">{t('Lockfile status')}</h2>
          <span className="view-section-meta">
            {t('{count} checked', { count: lockfiles.length })}
          </span>
        </div>
        {lockfiles.length ? (
          <div className="lockfile-table" role="table" aria-label={t('Lockfile status')}>
            <div className="lockfile-row lockfile-row-header" role="row">
              <span role="columnheader">{t('Lockfile')}</span>
              <span role="columnheader">{t('Format')}</span>
              <span role="columnheader">{t('Status')}</span>
            </div>
            {lockfiles.map((lockfile) => (
              <LockfileRow
                key={`${lockfile.path}-${lockfile.kind}`}
                root={root}
                lockfile={lockfile}
              />
            ))}
          </div>
        ) : (
          <p className="muted-copy">
            {t(
              'No supported lockfile was checked. Unsupported or not-applicable package managers are not reported as a missing npm lockfile.',
            )}
          </p>
        )}
      </section>

      <LifecycleSection scripts={lifecycleScripts} findings={findings} />
    </>
  );
}

function SummaryCell({
  label,
  title,
  children,
}: {
  label: string;
  title?: string;
  children: ReactNode;
}) {
  return (
    <div className="summary-cell">
      <span className="summary-cell-label">{label}</span>
      <strong className="summary-cell-value" title={title}>
        {children}
      </strong>
    </div>
  );
}

function LifecycleSection({
  scripts,
  findings,
}: {
  scripts: LifecycleScript[];
  findings: SecurityFinding[];
}) {
  const t = useTranslate();
  const [text, setText] = useState('');
  /** Null until the user decides. */
  const [choice, setChoice] = useState<boolean | null>(null);

  const rows = useMemo(() => {
    const reported = new Map(
      findings
        .filter((finding) => finding.rule === 'suspicious-script')
        .map((finding) => [
          hookKey(finding.path, finding.riskLevel, finding.evidence ?? ''),
          finding,
        ]),
    );
    return scripts
      .map((script) => ({
        script,
        finding: reported.get(hookKey(script.manifestPath, script.riskLevel, script.command)),
      }))
      .sort(
        (left, right) =>
          Number(Boolean(right.finding)) - Number(Boolean(left.finding)) ||
          riskRank(right.script.riskLevel) - riskRank(left.script.riskLevel),
      );
  }, [scripts, findings]);

  const findingsOnly = choice ?? rows.some(({ finding }) => finding);
  const query = text.trim().toLowerCase();
  const visible = rows.filter(
    ({ script, finding }) =>
      (!findingsOnly || finding) &&
      [
        packageLabel(script.package, script.version),
        script.scriptType,
        script.command,
        script.manifestPath,
      ].some((value) => value.toLowerCase().includes(query)),
  );

  return (
    <section className="view-section" aria-labelledby="lifecycle-scripts-heading">
      <div className="view-section-header">
        <h2 id="lifecycle-scripts-heading">{t('Lifecycle scripts')}</h2>
        <span className="view-section-meta">
          {t('{shown} of {count} hooks', { shown: visible.length, count: scripts.length })}
        </span>
      </div>
      <p className="section-caption">
        {t(
          'Install and lifecycle hooks found in the workspace. A listed script is not itself a malicious finding.',
        )}
      </p>
      {scripts.length ? (
        <>
          <div className="explorer-toolbar">
            <button
              type="button"
              className={`filter-pill${findingsOnly ? ' filter-pill-active' : ''}`}
              aria-pressed={findingsOnly}
              onClick={() => setChoice(!findingsOnly)}
            >
              {t('Findings only')}
            </button>
            <label className="workspace-search">
              <SearchIcon />
              <input
                value={text}
                onChange={(event) => setText(event.currentTarget.value)}
                data-view-search
                placeholder={t('Filter lifecycle scripts')}
                aria-label={t('Filter lifecycle scripts')}
                spellCheck={false}
              />
            </label>
          </div>
          {visible.length ? (
            <div className="disclosure-list">
              {visible.map(({ script, finding }, index) => (
                <LifecycleScriptRow
                  key={`${script.manifestPath}-${script.scriptType}-${index}`}
                  script={script}
                  finding={finding}
                />
              ))}
            </div>
          ) : (
            <p className="muted-copy">{t('No lifecycle scripts match the filter.')}</p>
          )}
        </>
      ) : (
        <p className="muted-copy">{t('No supported lifecycle hooks were found.')}</p>
      )}
    </section>
  );
}

/** Core reports a hook with its manifest, risk, and command. */
function hookKey(path: string, risk: string, command: string) {
  return JSON.stringify([path, risk, command]);
}

function LifecycleScriptRow({
  script,
  finding,
}: {
  script: LifecycleScript;
  finding: SecurityFinding | undefined;
}) {
  const t = useTranslate();

  return (
    <details className="disclosure-item">
      <summary className="disclosure-summary">
        <span className="disclosure-summary-main">
          <strong>{packageLabel(script.package, script.version)}</strong>
          <span className="disclosure-summary-sub mono">{script.scriptType}</span>
          <span className="disclosure-summary-sub">{script.packageManager}</span>
        </span>
        <span className="disclosure-summary-meta">
          <Badge tone={finding ? riskBadgeTone(finding.riskLevel) : 'neutral'}>
            {t(finding ? finding.riskLevel : 'No finding')}
          </Badge>
          <span className="disclosure-chevron" aria-hidden="true">
            ›
          </span>
        </span>
      </summary>
      <div className="disclosure-body">
        <dl className="kv-grid">
          <Fact label={t('Package manager')}>{script.packageManager}</Fact>
          <Fact label={t('Core risk classification')}>{t(script.riskLevel)}</Fact>
          {script.context ? (
            <Fact label={t('When it runs')}>{t(conditionLabels[script.context.condition])}</Fact>
          ) : null}
          <Fact label={t('Source')} mono>
            {script.manifestPath}
          </Fact>
        </dl>
        <code className="evidence-code">{script.command}</code>
        <p className="muted-copy">
          {finding
            ? translateMessage(t, finding.reason)
            : t('No security finding was reported for this lifecycle hook.')}
        </p>
      </div>
    </details>
  );
}

function Fact({ label, mono, children }: { label: string; mono?: boolean; children: ReactNode }) {
  return (
    <div className="kv-item">
      <dt>{label}</dt>
      <dd className={mono ? 'mono' : undefined}>{children}</dd>
    </div>
  );
}

function LockfileRow({ root, lockfile }: { root: string; lockfile: LockfileCheck }) {
  const t = useTranslate();
  return (
    <div className="lockfile-row" role="row">
      <span className="mono" title={lockfile.path}>
        {relativePath(root, lockfile.path)}
      </span>
      <span>{lockfileFormatLabel(lockfile.kind)}</span>
      <span>
        <Badge tone={lockfileStatusTone(lockfile.status)}>{t(lockfile.status)}</Badge>
      </span>
    </div>
  );
}

function FindingRow({ finding }: { finding: SecurityFinding }) {
  const t = useTranslate();

  return (
    <details className="disclosure-item" open={riskRank(finding.riskLevel) >= riskRank('High')}>
      <summary className="disclosure-summary">
        <span className="disclosure-summary-main">
          <strong>
            {finding.package
              ? packageLabel(finding.package, finding.version)
              : fileName(finding.path)}
          </strong>
          <span className="disclosure-summary-sub">{t(findingLabel(finding.rule))}</span>
        </span>
        <span className="disclosure-summary-meta">
          <Badge tone={riskBadgeTone(finding.riskLevel)}>{t(finding.riskLevel)}</Badge>
          <span className="disclosure-chevron" aria-hidden="true">
            ›
          </span>
        </span>
      </summary>
      <div className="disclosure-body">
        <p className="muted-copy">{translateMessage(t, finding.reason)}</p>
        {finding.evidence ? <code className="evidence-code">{finding.evidence}</code> : null}
        {finding.guidance ? <Guidance guidance={finding.guidance} /> : null}
        <dl className="kv-grid">
          <Fact label={t('Source')} mono>
            {finding.path}
          </Fact>
        </dl>
        <PathActions path={finding.path}>
          {finding.guidance?.incident && finding.package ? (
            // The name is on the built-in list, so it is public.
            <WebSearchButton
              topic={{
                name: packageLabel(finding.package, finding.version),
                subject: { text: `npm ${packageLabel(finding.package, finding.version)}` },
                intents: ['remediation', 'whatIsIt'],
                pages: [
                  {
                    label: 'Package information',
                    url: `https://www.npmjs.com/package/${finding.package}`,
                  },
                ],
              }}
            />
          ) : null}
        </PathActions>
      </div>
    </details>
  );
}

const exposureLabels = {
  affected: 'Confirmed affected version',
  notAffected: 'Not an affected version',
  versionUnknown: 'Unknown, because the exact version is not recorded',
};

function Guidance({ guidance }: { guidance: SecurityGuidance }) {
  const t = useTranslate();
  const { incident } = guidance;

  return (
    <>
      <dl className="kv-grid">
        <Fact label={t('Threat type')}>{t(impactLabels[guidance.impact])}</Fact>
        <Fact label={t('When it applies')}>{t(conditionLabels[guidance.condition])}</Fact>
        {incident ? (
          <>
            <Fact label={t('Affected versions')}>
              {incident.affectedVersions.join(', ') || t('All versions')}
            </Fact>
            <Fact label={t('Known incident')}>{t(incident.summary)}</Fact>
            {incident.exposure ? (
              <Fact label={t('This project')}>{t(exposureLabels[incident.exposure])}</Fact>
            ) : null}
            {incident.checkedUntil ? (
              <Fact label={t('Incident list as of')}>{incident.checkedUntil}</Fact>
            ) : null}
          </>
        ) : null}
      </dl>
      <div>
        <span className="control-label">{t('What to do')}</span>
        <ul className="guidance-list">
          {guidance.actions.map((action) => (
            <li key={action}>{t(actionLabels[action])}</li>
          ))}
        </ul>
      </div>
    </>
  );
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
