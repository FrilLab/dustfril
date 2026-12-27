import { useState } from 'react';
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
import { PartialNotice } from '../../../components/OperationNotice';
import { PathActions } from '../../../components/PathActions';
import { ScanHeader } from '../../../components/ScanHeader';
import { countRows, SummaryLine } from '../../../components/SectionHeader';
import { OPERATION_CANCELLED } from '../../../model/async';
import { manifestBeside, relativePath } from '../../../model/presentation';
import type { RunOptions, SecurityNotice } from '../../../types/workflow';
import type {
  ThreatType,
  Vulnerability,
  VulnerabilityLookupConsent,
  VulnerabilityLookupRequest,
  VulnerabilityReport,
  VulnerabilityScanProgress,
  VulnerabilitySeverity,
} from '../../../types/vulnerability';
import type { ReviewScan } from '../hooks/useReviewScan';
import { LookupConsentDialog } from './LookupConsentDialog';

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

type VulnerabilitiesViewProps = {
  root: string;
  lookup: VulnerabilityLookup;
  /** What a lookup covers. */
  options: RunOptions;
  canScan: boolean;
  /** Uses the network, so only an agreed list may call it. */
  onLookup: (consent: VulnerabilityLookupConsent) => void | Promise<void>;
};

/** Behind the question mark. The page itself says only what matters before a lookup. */
const about = [
  'Compares the exact package versions in the lockfiles of the open folder with OSV.dev, a public list of known security problems (CVE, GHSA).',
  'Sends only package names and versions to OSV.dev (no code or paths).',
  'You see the whole list first and can leave packages out.',
  'Shows how severe each problem is, the version that fixes it, and the file to edit.',
];

/** The only check that asks a service. Nothing is sent before the user agrees to the list. */
export function VulnerabilitiesView({
  root,
  lookup,
  options,
  canScan,
  onLookup,
}: VulnerabilitiesViewProps) {
  const t = useTranslate();
  const [reviewing, setReviewing] = useState(false);
  const { error, running } = lookup;
  // A result of another folder must never look like a result of this one.
  const report = lookup.reviewed?.root === root ? lookup.review : null;

  return (
    <div className="view-scroll vulnerabilities-view">
      <ScanHeader
        titleId="vulnerabilities-title"
        title="Known Vulnerabilities"
        hint={about.map((text) => t(text)).join(' ')}
        action="Check for Vulnerabilities"
        idle="Compares package versions with the public list OSV.dev. Only names and versions are sent, after you agree."
        scan={{ ...lookup, review: report, scannedAt: null }}
        summary={report ? <Summary report={report} /> : null}
        disabled={!canScan}
        onScan={() => setReviewing(true)}
      />

      {reviewing ? (
        <LookupConsentDialog
          options={options}
          onClose={() => setReviewing(false)}
          onAgree={(consent) => {
            setReviewing(false);
            void onLookup(consent);
          }}
        />
      ) : null}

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

      {report ? (
        <>
          {report.status !== 'complete' ? <Coverage root={root} report={report} /> : null}
          <Results root={root} report={report} />
        </>
      ) : null}
    </div>
  );
}

function Summary({ report }: { report: VulnerabilityReport }) {
  const t = useTranslate();
  const { vulnerabilities } = report;
  return (
    <>
      <SummaryLine
        label="Known Vulnerabilities"
        items={[
          { label: 'Vulnerabilities', value: formatCount(vulnerabilities.length) },
          {
            label: 'Packages checked',
            value: `${formatCount(report.checkedPackages)} / ${formatCount(report.totalPackages)}`,
          },
        ]}
      />
      {countRows(
        vulnerabilities.map(({ severity }) => severity),
        severityOrder,
        (severity) => severityTones[severity],
      ).map(({ label, tone, count }) => (
        <Badge key={label} tone={tone}>
          {t(label)} {formatCount(count)}
        </Badge>
      ))}
    </>
  );
}

function Results({ root, report }: { root: string; report: VulnerabilityReport }) {
  const t = useTranslate();
  // Stable, so malicious packages without a severity keep the place Core gave
  // them in front of their group.
  const vulnerabilities = [...report.vulnerabilities].sort(
    (left, right) => sortRank(left) - sortRank(right),
  );
  return vulnerabilities.length ? (
    <div className="review-table">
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
  const paths = vulnerability.manifestOrLockfilePaths;
  const search = <WebSearchButton topic={vulnerabilityTopic(vulnerability)} />;
  const threatNames = threats.length
    ? threats.map((threat) => t(threatLabels[threat]))
    : [t('General vulnerability')];
  const description = vulnerability.detailsAvailable
    ? vulnerability.summary || vulnerability.details
    : t('The package is affected, but the details could not be loaded.');

  return (
    <ItemRow
      title={<strong className="mono">{identity}</strong>}
      facts={[
        ...threatNames,
        recommendedUpgrade && t('Fixed in {version}', { version: recommendedUpgrade }),
      ]}
      note={description}
      meta={<Badge tone={severityTones[severity]}>{t(severity)}</Badge>}
      actions={
        // Several projects are told apart in the open row, each with its own file.
        paths.length === 1 ? (
          <PathActions path={paths[0]} openPath={manifestBeside(paths[0])}>
            {search}
          </PathActions>
        ) : (
          search
        )
      }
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
          {paths.map((path) => (
            <dd className="path-line" key={path}>
              <span className="mono" title={path}>
                {relativePath(root, path)}
              </span>
              {paths.length > 1 ? (
                <PathActions path={path} openPath={manifestBeside(path)} />
              ) : null}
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
