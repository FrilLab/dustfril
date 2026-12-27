import { ExternalIcon } from '../../../components/icons';
import { ItemRow } from '../../../components/ItemRow';
import { WebSearchButton, type WebSearchTopic } from '../../../components/WebSearch/WebSearch';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate, type Translate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatCount } from '../../../lib/format';
import { openWebPage } from '../../../lib/tauri';
import { PartialNotice, ScanMark } from '../../../components/OperationNotice';
import { countRows, FoldSection } from '../../../components/SectionHeader';
import { OPERATION_CANCELLED } from '../../../model/async';
import { relativePath } from '../../../model/presentation';
import {
  commonUpgrade,
  groupByPackage,
  type VulnerablePackage,
} from '../../../model/vulnerability';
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

  // Stable, so malicious packages without a severity keep the place Core gave
  // them in front of their group.
  const vulnerabilities = [...(report?.vulnerabilities ?? [])].sort(
    (left, right) => sortRank(left) - sortRank(right),
  );

  return (
    <FoldSection
      id="known-vulnerabilities-heading"
      title="Known vulnerabilities (CVE / GHSA)"
      rows={vulnerabilities.length}
      counts={countRows(
        vulnerabilities.map(({ severity }) => severity),
        severityOrder,
        (severity) => severityTones[severity],
      )}
      mark={<ScanMark scan={{ review: report, running, error }} />}
      meta={
        report
          ? t('{checked} of {total} packages checked', {
              checked: formatCount(report.checkedPackages),
              total: formatCount(report.totalPackages),
            })
          : null
      }
      notice={
        <>
          {running ? (
            <StatusBanner tone="neutral">
              {lookup.stopping ? t('Stopping…') : progressLabel(t, lookup.progress)}
            </StatusBanner>
          ) : null}
          {error && error !== OPERATION_CANCELLED ? (
            <StatusBanner tone="danger" role="alert">
              <strong>{t('The vulnerability lookup failed. This is not a clean result.')}</strong>{' '}
              {translateMessage(t, error)}
            </StatusBanner>
          ) : null}
          {report && (error || running) ? (
            <p className="muted-copy">{t('Showing the previous result.')}</p>
          ) : null}
          {report && report.status !== 'complete' ? <Coverage root={root} report={report} /> : null}
        </>
      }
    >
      {vulnerabilities.length ? (
        <div className="review-table">
          {groupByPackage(vulnerabilities).map((group) =>
            group.vulnerabilities.length > 1 ? (
              <PackageRow key={group.key} root={root} group={group} />
            ) : (
              <VulnerabilityRow
                key={group.key}
                root={root}
                vulnerability={group.vulnerabilities[0]}
              />
            ),
          )}
        </div>
      ) : report ? (
        <p className="muted-copy">
          {report.status === 'complete'
            ? t('OSV.dev knows no vulnerability for the checked packages.')
            : t('No vulnerability was found in the checked part. The rest is unknown.')}
        </p>
      ) : null}
    </FoldSection>
  );
}

function Coverage({ root, report }: { root: string; report: VulnerabilityReport }) {
  const t = useTranslate();
  const unanswered = report.totalPackages - report.checkedPackages;
  const reasons = [
    unanswered > 0 &&
      t('Packages without an answer: {count}', { count: formatCount(unanswered) }),
    report.unsentPackages > 0 &&
      t('Packages that were not sent: {count}', { count: formatCount(report.unsentPackages) }),
    ...report.unchecked.map((notice) => (
      <>
        {t(noticeLabels[notice.kind])}:{' '}
        <span className="mono" title={notice.reason}>
          {relativePath(root, notice.path)}
        </span>
      </>
    )),
    ...report.errors.map((error) => translateMessage(t, error)),
  ].filter(Boolean);

  return (
    <PartialNotice
      title={
        report.status === 'nothingChecked'
          ? t('Not checked: no package from a supported lockfile was found.')
          : `${t('Not checked (partial result)')}: ${formatCount(reasons.length)}`
      }
      reasons={reasons}
    />
  );
}

/** Several vulnerabilities that one update of the package can solve. */
function PackageRow({ root, group }: { root: string; group: VulnerablePackage }) {
  const t = useTranslate();
  const { identity, vulnerabilities } = group;
  const upgrade = commonUpgrade(vulnerabilities);
  return (
    <ItemRow
      title={<strong className="mono">{identity}</strong>}
      facts={[t('{count} vulnerabilities', { count: formatCount(vulnerabilities.length) })]}
      note={
        upgrade
          ? t('Update that fixes all of them: {version}', { version: upgrade })
          : vulnerabilities.some(({ recommendedUpgrade }) => recommendedUpgrade)
            ? t('No single update is known to fix all of them. Each one says what is known.')
            : t('No patched version is known')
      }
      meta={countRows(
        vulnerabilities.map(({ severity }) => severity),
        severityOrder,
        (severity) => severityTones[severity],
      ).map(({ label, tone, count }) => (
        <Badge key={label} tone={tone}>
          {t(label)} {formatCount(count)}
        </Badge>
      ))}
    >
      <div className="review-table">
        {vulnerabilities.map((vulnerability) => (
          <VulnerabilityRow
            key={vulnerability.id}
            root={root}
            vulnerability={vulnerability}
            grouped
          />
        ))}
      </div>
    </ItemRow>
  );
}

function VulnerabilityRow({
  root,
  vulnerability,
  grouped = false,
}: {
  root: string;
  vulnerability: Vulnerability;
  /** The row around it already names the package. */
  grouped?: boolean;
}) {
  const t = useTranslate();
  const { severity, cvssScore, threats, recommendedUpgrade } = vulnerability;
  const identity = `${vulnerability.package}@${vulnerability.installedVersion}`;
  const threatNames = threats.length
    ? threats.map((threat) => t(threatLabels[threat]))
    : [t('General vulnerability')];
  const description = vulnerability.detailsAvailable
    ? vulnerability.summary || vulnerability.details
    : t('The package is affected, but the details could not be loaded.');

  return (
    <ItemRow
      title={
        grouped ? (
          <strong>{description || vulnerability.id}</strong>
        ) : (
          <strong className="mono">{identity}</strong>
        )
      }
      facts={threatNames}
      note={grouped ? null : description}
      meta={<Badge tone={severityTones[severity]}>{t(severity)}</Badge>}
      actions={<WebSearchButton topic={vulnerabilityTopic(vulnerability)} />}
    >
      {vulnerability.detailsAvailable && vulnerability.summary && vulnerability.details ? (
        <p>{vulnerability.details}</p>
      ) : null}
      <dl className="kv-grid">
        <div className="kv-item">
          <dt>{t('Advisory')}</dt>
          <dd className="mono">{[...vulnerability.aliases, vulnerability.id].join(' · ')}</dd>
        </div>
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
      </div>
    </ItemRow>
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
