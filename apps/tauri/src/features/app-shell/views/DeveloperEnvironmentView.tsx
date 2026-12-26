import { ExportReport } from '../../../components/ExportReport';
import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { PathActions } from '../../../components/PathActions';
import { Badge } from '../../../components/ui/Badge';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { countLabel, useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatCount } from '../../../lib/format';
import { abbreviateHome } from '../../../model/presentation';
import { riskBadgeTone, riskRank } from '../../../model/security';
import type { EnvironmentCheck, EnvironmentFinding, EnvironmentReport } from '../../../types/checks';
import type { ReviewScan } from '../hooks/useReviewScan';
import { InventoryPage } from './InventoryViews';

const groupTitles: Record<EnvironmentCheck, string> = {
  secrets: 'Secrets in files',
  gitSettings: 'Git settings',
  gitHooks: 'Git hooks',
  searchPath: 'Folders in PATH',
  duplicatePrograms: 'Programs with the same name',
  credentialFiles: 'Files with sign-in data',
};

type DeveloperEnvironmentViewProps = {
  scan: ReviewScan<string[], EnvironmentReport>;
  folders: string[];
  home: string | null;
  busy: boolean;
};

/** Local places from which code runs unasked or secrets leave. Read-only. */
export function DeveloperEnvironmentView(props: DeveloperEnvironmentViewProps) {
  const t = useTranslate();
  const { scan } = props;
  const report = scan.review;
  // Core sorts by risk, so the first finding of a group is its highest.
  const checks = [...new Set(report?.findings.map(({ check }) => check))];

  return (
    <InventoryPage
      title="Developer Environment"
      description="Git settings and hooks, the programs in PATH, and files that hold secrets. Only the place and the kind of a secret are shown. Nothing is started, changed, or sent."
      action="Check"
      empty="Reads your workspaces, the Git settings of your account, and the folders in PATH on this computer."
      scan={scan}
      disabled={props.busy || !props.folders.length}
      onScan={() => void scan.scan(props.folders)}
      extraAction={
        report ? <ExportReport fileName="dustfril-environment.json" report={report} /> : null
      }
    >
      {report ? (
        <>
          <p className="muted-copy">
            {[
              countLabel(t, report.repositories, '{count} repository', '{count} repositories'),
              countLabel(t, report.files, '{count} file', '{count} files'),
              countLabel(t, report.searchPath.length, '{count} folder in PATH', '{count} folders in PATH'),
            ].join(' · ')}
          </p>
          {report.notices.length ? (
            <StatusBanner tone="warning" role="status">
              <details>
                <summary>
                  {t('Not everything was checked: {count}', {
                    count: formatCount(report.notices.length),
                  })}
                </summary>
                <ul>
                  {report.notices.map((notice, index) => (
                    <li key={index}>
                      {[notice.path, translateMessage(t, notice.reason)].filter(Boolean).join(' · ')}
                    </li>
                  ))}
                </ul>
              </details>
            </StatusBanner>
          ) : null}
          {checks.map((check) => (
            <FindingGroup
              key={check}
              title={groupTitles[check]}
              findings={report.findings.filter((finding) => finding.check === check)}
              home={props.home}
            />
          ))}
          {report.omitted ? (
            <p className="muted-copy">
              {t('{count} findings of lower risk are not listed.', {
                count: formatCount(report.omitted),
              })}
            </p>
          ) : null}
          {report.findings.length ? null : (
            <AsyncStatePanel
              status={report.notices.length ? 'partial' : 'success'}
              title="Nothing was found"
              description="None of the known patterns matched. That does not prove that there are no secrets."
            />
          )}
        </>
      ) : null}
    </InventoryPage>
  );
}

function FindingGroup({
  title,
  findings,
  home,
}: {
  title: string;
  findings: EnvironmentFinding[];
  home: string | null;
}) {
  const t = useTranslate();
  return (
    <section className="view-section" aria-label={t(title)}>
      <div className="view-section-header">
        <h2>{t(title)}</h2>
        <span className="view-section-meta">{formatCount(findings.length)}</span>
      </div>
      <div className="disclosure-list">
        {findings.map((finding, index) => (
          <Finding key={index} finding={finding} home={home} />
        ))}
      </div>
    </section>
  );
}

function Finding({ finding, home }: { finding: EnvironmentFinding; home: string | null }) {
  const t = useTranslate();
  const place = `${abbreviateHome(finding.path, home)}${finding.line ? `:${finding.line}` : ''}`;
  return (
    <details
      className="disclosure-item"
      open={riskRank(finding.riskLevel) >= riskRank('High')}
    >
      <summary className="disclosure-summary">
        <span className="disclosure-summary-main">
          <strong>{t(finding.subject)}</strong>
          <span className="disclosure-summary-sub mono" title={finding.path}>
            {place}
          </span>
        </span>
        <span className="disclosure-summary-meta">
          <Badge tone={riskBadgeTone(finding.riskLevel)}>{t(finding.riskLevel)}</Badge>
          <span className="disclosure-chevron" aria-hidden="true">
            ›
          </span>
        </span>
      </summary>
      <div className="disclosure-body">
        <p>{translateMessage(t, finding.reason)}</p>
        <p className="muted-copy">{translateMessage(t, finding.advice)}</p>
        {finding.others?.length ? (
          <dl className="kv-grid">
            <div className="kv-item">
              <dt>{t('Started')}</dt>
              <dd className="mono">{finding.path}</dd>
            </div>
            <div className="kv-item">
              <dt>{t('Hidden')}</dt>
              {finding.others.map((path) => (
                <dd className="mono" key={path}>
                  {path}
                </dd>
              ))}
            </div>
          </dl>
        ) : null}
        <PathActions path={finding.path} />
      </div>
    </details>
  );
}
