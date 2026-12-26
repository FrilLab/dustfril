import { ExternalIcon } from '../../../components/icons';
import { WebSearchButton, type WebSearchTopic } from '../../../components/WebSearch/WebSearch';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate, type Translate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatCount } from '../../../lib/format';
import { openWebPage } from '../../../lib/tauri';
import { OPERATION_CANCELLED } from '../../../model/async';
import { relativePath } from '../../../model/presentation';
import type { SecurityNotice } from '../../../types/workflow';
import type {
  ThreatType,
  Vulnerability,
  VulnerabilityLookupRequest,
  VulnerabilityReport,
  VulnerabilityScanProgress,
  VulnerabilitySeverity,
} from '../../../types/vulnerability';
import type { ReviewScan } from '../hooks/useReviewScan';

export type VulnerabilityLookup = ReviewScan<
  VulnerabilityLookupRequest,
  VulnerabilityReport,
  VulnerabilityScanProgress
>;

const severityOrder: VulnerabilitySeverity[] = ['Critical', 'High', 'Medium', 'Low', 'Unknown'];

const severityTones: Record<VulnerabilitySeverity, BadgeTone> = {
  Critical: 'danger',
  High: 'danger',
  Medium: 'warning',
  Low: 'info',
  Unknown: 'neutral',
};

const threatLabels: Record<ThreatType, string> = {
  maliciousCode: 'Malicious code',
  remoteCodeExecution: 'Remote code execution (RCE)',
  codeExecution: 'Code execution',
  commandInjection: 'Command injection',
  privilegeEscalation: 'Privilege escalation',
  authenticationBypass: 'Authentication bypass',
  prototypePollution: 'Prototype pollution',
  pathTraversal: 'Path traversal',
  sqlInjection: 'SQL injection',
  crossSiteScripting: 'Cross-site scripting (XSS)',
  requestForgery: 'Request forgery (CSRF/SSRF)',
  unsafeDeserialization: 'Unsafe deserialization',
  memoryCorruption: 'Memory corruption',
  informationExposure: 'Information exposure',
  denialOfService: 'Denial of service (DoS)',
  cryptographicWeakness: 'Cryptographic weakness',
  openRedirect: 'Open redirect',
  unmaintained: 'Unmaintained package',
};

const noticeLabels: Record<SecurityNotice['kind'], string> = {
  unreadable: 'Could not be read',
  unsupportedLockfile: 'Unsupported lockfile',
  missingLockfile: 'No lockfile',
};

/** Shows an explicit lookup. Nothing appears before the user asks for one. */
export function KnownVulnerabilities({
  root,
  lookup,
}: {
  root: string;
  lookup: VulnerabilityLookup;
}) {
  const t = useTranslate();
  const { error, running } = lookup;
  // A result of another folder must never look like a result of this one.
  const report = lookup.reviewed?.root === root ? lookup.review : null;
  if (!running && !error && !report) {
    return null;
  }

  return (
    <section className="view-section" aria-labelledby="known-vulnerabilities-heading">
      <div className="view-section-header">
        <h2 id="known-vulnerabilities-heading">{t('Known vulnerabilities (CVE / GHSA)')}</h2>
        {report ? (
          <span className="view-section-meta">
            {t('{checked} of {total} packages checked', {
              checked: formatCount(report.checkedPackages),
              total: formatCount(report.totalPackages),
            })}
          </span>
        ) : null}
      </div>
      {running ? (
        <StatusBanner tone="neutral">
          {lookup.stopping ? t('Stopping…') : progressLabel(t, lookup.progress)}
        </StatusBanner>
      ) : null}
      {error ? (
        error === OPERATION_CANCELLED ? (
          <StatusBanner tone="neutral">
            {t('The lookup was stopped. No result was produced.')}
          </StatusBanner>
        ) : (
          <StatusBanner tone="danger" role="alert">
            <strong>{t('The vulnerability lookup failed. This is not a clean result.')}</strong>{' '}
            {translateMessage(t, error)}
          </StatusBanner>
        )
      ) : null}
      {report && (error || running) ? (
        <p className="muted-copy">{t('Showing the previous result.')}</p>
      ) : null}
      {report ? <Results root={root} report={report} /> : null}
    </section>
  );
}

function Results({ root, report }: { root: string; report: VulnerabilityReport }) {
  const t = useTranslate();
  // Stable, so malicious packages without a severity keep the place Core gave
  // them in front of their group.
  const vulnerabilities = [...report.vulnerabilities].sort(
    (left, right) => sortRank(left) - sortRank(right),
  );

  return (
    <>
      {report.status !== 'complete' ? <Coverage root={root} report={report} /> : null}
      {vulnerabilities.length ? (
        <div className="disclosure-list">
          {vulnerabilities.map((vulnerability) => (
            <VulnerabilityRow
              key={`${vulnerability.ecosystem}-${vulnerability.package}-${vulnerability.installedVersion}-${vulnerability.id}`}
              root={root}
              vulnerability={vulnerability}
            />
          ))}
        </div>
      ) : (
        <p className="muted-copy">
          {report.status === 'complete'
            ? t('OSV.dev knows no vulnerability for the checked packages.')
            : t('No vulnerability was found in the checked part. The rest is unknown.')}
        </p>
      )}
    </>
  );
}

function Coverage({ root, report }: { root: string; report: VulnerabilityReport }) {
  const t = useTranslate();
  const unanswered = report.totalPackages - report.checkedPackages;

  return (
    <StatusBanner tone="warning">
      <strong>
        {report.status === 'nothingChecked'
          ? t('Not checked: no package from a supported lockfile was found.')
          : t('Not checked (partial result)')}
      </strong>
      <ul className="async-state-warnings">
        {unanswered > 0 ? (
          <li>{t('Packages without an answer: {count}', { count: formatCount(unanswered) })}</li>
        ) : null}
        {report.unsentPackages > 0 ? (
          <li>
            {t('Packages that were not sent: {count}', {
              count: formatCount(report.unsentPackages),
            })}
          </li>
        ) : null}
        {report.unchecked.map((notice, index) => (
          <li key={`${notice.path}-${index}`}>
            {t(noticeLabels[notice.kind])}:{' '}
            <span className="mono" title={notice.reason}>
              {relativePath(root, notice.path)}
            </span>
          </li>
        ))}
        {report.errors.map((error) => (
          <li key={error}>{translateMessage(t, error)}</li>
        ))}
      </ul>
    </StatusBanner>
  );
}

function VulnerabilityRow({
  root,
  vulnerability,
}: {
  root: string;
  vulnerability: Vulnerability;
}) {
  const t = useTranslate();
  const { severity, cvssScore, threats, recommendedUpgrade } = vulnerability;
  const identity = `${vulnerability.package}@${vulnerability.installedVersion}`;
  const threatNames = threats.length
    ? threats.map((threat) => t(threatLabels[threat]))
    : [t('General vulnerability')];

  return (
    <details className="disclosure-item" open={severity === 'Critical' || severity === 'High'}>
      <summary className="disclosure-summary">
        <span className="disclosure-summary-main">
          <strong className="mono">{identity}</strong>
          <span className="disclosure-summary-sub mono">
            {[...vulnerability.aliases, vulnerability.id].join(' · ')}
          </span>
        </span>
        <span className="disclosure-summary-meta">
          {threatNames.map((name) => (
            <Badge tone="neutral" key={name}>
              {name}
            </Badge>
          ))}
          <Badge tone={severityTones[severity]}>{t(severity)}</Badge>
          <span className="disclosure-chevron" aria-hidden="true">
            ›
          </span>
        </span>
      </summary>
      <div className="disclosure-body">
        {vulnerability.detailsAvailable ? (
          <>
            {vulnerability.summary ? <strong>{vulnerability.summary}</strong> : null}
            {vulnerability.details ? <p className="muted-copy">{vulnerability.details}</p> : null}
          </>
        ) : (
          <p className="muted-copy">
            {t('The package is affected, but the details could not be loaded.')}
          </p>
        )}
        <dl className="kv-grid">
          <div className="kv-item">
            <dt>{t('Version in the lockfile')}</dt>
            <dd className="mono">{vulnerability.installedVersion}</dd>
          </div>
          <div className="kv-item">
            <dt>{t('Recommended patched version')}</dt>
            <dd className={recommendedUpgrade ? 'mono' : undefined}>
              {recommendedUpgrade ?? t('No patched version is known')}
            </dd>
          </div>
          {cvssScore !== null ? (
            <div className="kv-item">
              <dt>CVSS</dt>
              <dd>{cvssScore.toFixed(1)}</dd>
            </div>
          ) : null}
          <div className="kv-item">
            <dt>{t('Affected projects')}</dt>
            {vulnerability.manifestOrLockfilePaths.map((path) => (
              <dd className="mono" title={path} key={path}>
                {relativePath(root, path)}
              </dd>
            ))}
          </div>
        </dl>
        <div className="path-actions">
          <Button
            variant="secondary"
            size="xs"
            aria-label={`${t('Official advisory')}: ${vulnerability.id}`}
            onClick={() => void openWebPage(vulnerability.advisoryUrl).catch(() => undefined)}
          >
            <ExternalIcon />
            {t('Official advisory')}
          </Button>
          <WebSearchButton topic={vulnerabilityTopic(vulnerability)} />
        </div>
      </div>
    </details>
  );
}

/** OSV.dev already received this name, so it is known to be public. */
function vulnerabilityTopic({
  ecosystem,
  package: name,
  installedVersion,
  aliases,
  id,
  advisoryUrl,
}: Vulnerability): WebSearchTopic {
  const cve = aliases.find((alias) => alias.startsWith('CVE-')) ?? id;
  return {
    name: `${name}@${installedVersion}`,
    subject: { text: `${ecosystem === 'npm' ? 'npm' : 'Rust crate'} ${name} ${cve}` },
    intents: ['remediation', 'whatIsIt'],
    pages: [
      { label: 'Official advisory', url: advisoryUrl },
      {
        label: 'Package information',
        url:
          ecosystem === 'npm'
            ? `https://www.npmjs.com/package/${name}`
            : `https://crates.io/crates/${name}`,
      },
    ],
  };
}

function sortRank({ severity, threats }: Vulnerability) {
  return threats.includes('maliciousCode') ? -1 : severityOrder.indexOf(severity);
}

function progressLabel(t: Translate, progress: VulnerabilityScanProgress | null) {
  if (!progress || progress.phase === 'readingLockfiles') {
    return t('Reading lockfiles…');
  }
  const values = {
    completed: formatCount(progress.completed),
    total: formatCount(progress.total),
  };
  return progress.phase === 'queryingPackages'
    ? t('Asking OSV.dev about packages: {completed} of {total}', values)
    : t('Loading advisories: {completed} of {total}', values);
}
