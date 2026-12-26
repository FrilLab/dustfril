import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { StoppedNotice } from '../../../components/OperationNotice';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { countLabel, useTranslate, type Translate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { operationData, type AsyncOperationState } from '../../../model/async';
import { highestRiskLevel, riskBadgeTone, riskRank, sortByRisk } from '../../../model/security';
import type {
  WorkflowFinding,
  WorkflowFindingCategory,
  WorkflowScanResponse,
} from '../../../types/workflow';

type GithubActionsViewProps = {
  root: string;
  operation: AsyncOperationState<WorkflowScanResponse>;
  canScan: boolean;
  onScan: () => void | Promise<void>;
};

export function GithubActionsView(props: GithubActionsViewProps) {
  const t = useTranslate();
  const report = operationData(props.operation);
  const error = props.operation.status === 'error' ? props.operation.error : null;

  return (
    <div className="view-scroll github-actions-view">
      <header className="view-header">
        <div className="view-header-copy">
          <h1>GitHub Actions</h1>
          <p className="view-subtitle">
            {t(
              'Static offline inspection of local workflow files. Nothing is executed, uploaded, or resolved from GitHub.',
            )}
          </p>
        </div>
        <div className="view-header-actions">
          <Button
            variant="primary"
            size="sm"
            onClick={() => void props.onScan()}
            disabled={!props.canScan}
          >
            {t('Scan Workflows')}
          </Button>
        </div>
      </header>

      {props.operation.status === 'idle' ? (
        <AsyncStatePanel
          status="idle"
          title="Ready for an explicit scan"
          description="Choose Scan Workflows to inspect .github/workflows/*.yml and *.yaml files of the open folder and of every Git repository in it."
        />
      ) : null}

      {props.operation.status === 'loading' ? (
        <AsyncStatePanel
          status="loading"
          title="Inspecting workflows"
          description="DustFril is parsing local workflow structure and applying supported static rules."
        />
      ) : null}

      {props.operation.status === 'stopped' ? (
        <StoppedNotice hasPrevious={report !== undefined} />
      ) : null}

      {props.operation.status === 'error' && !report ? (
        <AsyncStatePanel
          status="error"
          title="Workflow inspection failed"
          description="The workflow files could not be inspected. Malformed or unreadable input is not treated as clean."
          error={error ?? t('The workflow scan failed.')}
        />
      ) : null}

      {report ? (
        <WorkflowResults
          report={report}
          staleError={error}
          operationStatus={props.operation.status}
        />
      ) : null}
    </div>
  );
}

const findingSections: Array<{
  title: string;
  description: string;
  category: WorkflowFindingCategory;
}> = [
  {
    title: 'Command findings',
    description: 'Suspicious run commands that match a supported rule.',
    category: 'suspiciousCommand',
  },
  {
    title: 'Permission findings',
    description: 'Effective workflow/job token permissions, including exact write scopes.',
    category: 'tokenPermissions',
  },
  {
    title: 'Secret-exposure findings',
    description:
      'Only direct references reaching supported stdout or network sinks are reported as findings.',
    category: 'secretExposure',
  },
  {
    title: 'Code from pull requests',
    description: 'Workflows that a pull request from anyone starts with the rights of the repository.',
    category: 'untrustedCode',
  },
  {
    title: 'Movable actions',
    description: 'Actions of others that are named by a tag or branch instead of a commit.',
    category: 'unpinnedAction',
  },
];

function WorkflowResults({
  report,
  staleError,
  operationStatus,
}: {
  report: WorkflowScanResponse;
  staleError: string | null;
  operationStatus: AsyncOperationState<WorkflowScanResponse>['status'];
}) {
  const t = useTranslate();
  const notices = report.notices.map((notice) => formatNotice(notice, t));

  if (!report.workflows.length) {
    return (
      <>
        {staleError ? <ScanErrorNotice error={staleError} /> : null}
        <AsyncStatePanel
          status={report.notices.length ? 'partial' : 'empty'}
          title="No workflow files found"
          description="The open folder and the Git repositories in it have no .github/workflows/*.yml or *.yaml files. That is an empty inspection result, not a clean security verdict."
          warnings={notices}
        />
      </>
    );
  }

  const findingsByCategory = groupFindings(report.findings);
  const jobCount = report.workflows.reduce((total, workflow) => total + workflow.jobs.length, 0);
  const highestRisk = highestRiskLevel(report.findings.map(({ riskLevel }) => riskLevel));
  const riskOf = (path: string) =>
    highestRiskLevel(
      report.findings
        .filter((finding) => finding.workflowPath === path)
        .map(({ riskLevel }) => riskLevel),
    );
  const workflows = sortByRisk(report.workflows, (workflow) => riskOf(workflow.path));
  const sections = sortByRisk(
    findingSections,
    ({ category }) => findingsByCategory[category][0]?.riskLevel ?? null,
  );
  const hasFindings = ({ category }: { category: WorkflowFindingCategory }) =>
    findingsByCategory[category].length > 0;
  const partial = report.notices.length > 0 || operationStatus === 'partial';

  return (
    <>
      {staleError ? <ScanErrorNotice error={staleError} /> : null}
      {partial ? (
        <AsyncStatePanel
          status="partial"
          title="Analysis is partial"
          description="Some workflow semantics are outside the supported offline rules. The notices below do not claim those paths are safe or leaked."
          warnings={notices}
        />
      ) : null}

      <section className="summary-strip" aria-label={t('Workflow scan summary')}>
        <div className="summary-cell">
          <span className="summary-cell-label">{t('Workflows inspected')}</span>
          <strong className="summary-cell-value">{report.workflows.length}</strong>
        </div>
        <div className="summary-cell">
          <span className="summary-cell-label">{t('Jobs parsed')}</span>
          <strong className="summary-cell-value">{jobCount}</strong>
        </div>
        <div className="summary-cell">
          <span className="summary-cell-label">{t('Supported findings')}</span>
          <strong className="summary-cell-value">{report.findings.length}</strong>
        </div>
        <div className="summary-cell">
          <span className="summary-cell-label">{t('Highest risk')}</span>
          <strong className="summary-cell-value">{t(highestRisk ?? 'None')}</strong>
        </div>
      </section>

      {sections.filter(hasFindings).map((section) => (
        <FindingSection
          key={section.category}
          {...section}
          findings={findingsByCategory[section.category]}
        />
      ))}

      {report.findings.length && !sections.every(hasFindings) ? (
        <p className="muted-copy">
          {t('Checked without findings: {checks}', {
            checks: sections
              .filter((section) => !hasFindings(section))
              .map(({ title }) => t(title))
              .join(', '),
          })}
        </p>
      ) : null}

      <section className="view-section" aria-labelledby="workflow-overview-heading">
        <div className="view-section-header">
          <h2 id="workflow-overview-heading">{t('Workflow overview')}</h2>
          <span className="view-section-meta">{t('{count} parsed', { count: report.workflows.length })}</span>
        </div>
        <div className="dependency-change-list">
          {workflows.map((workflow) => {
            const findingCount = report.findings.filter(
              (finding) => finding.workflowPath === workflow.path,
            ).length;
            const noticeCount = report.notices.filter(
              (notice) => notice.workflowPath === workflow.path,
            ).length;

            return (
              <div className="dependency-change-row" key={workflow.path}>
                <div className="min-width-zero">
                  <strong>{workflow.name || workflow.path.split(/[\\/]/).pop()}</strong>{' '}
                  <span className="mono" title={workflow.path}>
                    {workflow.path}
                  </span>
                </div>
                <div className="disclosure-summary-meta">
                  <span>
                    {[
                      countLabel(t, workflow.jobs.length, '{count} job', '{count} jobs'),
                      countLabel(
                        t,
                        workflow.jobs.reduce((total, job) => total + job.stepCount, 0),
                        '{count} step',
                        '{count} steps',
                      ),
                      countLabel(t, findingCount, '{count} finding', '{count} findings'),
                      noticeCount
                        ? countLabel(t, noticeCount, '{count} notice', '{count} notices')
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <Badge tone={findingCount ? 'warning' : 'neutral'}>{t('Analyzed')}</Badge>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {!report.findings.length ? (
        <AsyncStatePanel
          status={partial ? 'partial' : 'success'}
          title={partial ? 'No supported findings in the analyzed paths' : 'No supported findings'}
          description={
            partial
              ? 'The analyzed portions produced no findings; review the partial-analysis notices before treating the result as complete.'
              : 'The inspected workflows produced no findings from the supported local rules.'
          }
        />
      ) : null}
    </>
  );
}

function FindingSection({
  title,
  description,
  category,
  findings,
}: {
  title: string;
  description: string;
  category: WorkflowFindingCategory;
  findings: WorkflowFinding[];
}) {
  const t = useTranslate();
  return (
    <section className="view-section" aria-labelledby={`${category}-heading`}>
      <div className="view-section-header">
        <h2 id={`${category}-heading`}>{t(title)}</h2>
        <span className="view-section-meta">{findings.length}</span>
      </div>
      <p className="section-caption">{t(description)}</p>
      <div className="disclosure-list">
        {findings.map((finding, index) => (
          <FindingRow
            finding={finding}
            key={`${finding.workflowPath}-${finding.ruleId}-${index}`}
          />
        ))}
      </div>
    </section>
  );
}

function FindingRow({ finding }: { finding: WorkflowFinding }) {
  const t = useTranslate();
  const secretFinding = finding.category === 'secretExposure';
  const step =
    finding.stepIndex === undefined
      ? null
      : `${finding.stepName || t('Step')} (${finding.stepIndex + 1})`;

  return (
    <details className="disclosure-item" open={riskRank(finding.riskLevel) >= riskRank('High')}>
      <summary className="disclosure-summary">
        <span className="disclosure-summary-main">
          <strong className="mono">{finding.ruleId}</strong>
          <span className="disclosure-summary-sub">{t(categoryLabel(finding.category))}</span>
          {finding.jobId ? <span className="disclosure-summary-sub">
              {t('job: {job}', { job: finding.jobId })}
            </span> : null}
        </span>
        <span className="disclosure-summary-meta">
          <Badge tone={riskBadgeTone(finding.riskLevel)}>{t(finding.riskLevel)}</Badge>
          <span className="disclosure-chevron" aria-hidden="true">
            ›
          </span>
        </span>
      </summary>
      <div className="disclosure-body">
        <dl className="kv-grid">
          <div className="kv-item">
            <dt>{t('Workflow')}</dt>
            <dd className="mono" title={finding.workflowPath}>
              {finding.workflowPath}
            </dd>
          </div>
          <div className="kv-item">
            <dt>{t('Job')}</dt>
            <dd>{finding.jobId || t('Workflow scope')}</dd>
          </div>
          {step ? (
            <div className="kv-item">
              <dt>{t('Step')}</dt>
              <dd>{step}</dd>
            </div>
          ) : null}
          {secretFinding ? (
            <>
              <div className="kv-item">
                <dt>{t('Secret reference')}</dt>
                <dd className="mono">{finding.secretReference || t('Reference name unavailable')}</dd>
              </div>
              <div className="kv-item">
                <dt>{t('Known sink')}</dt>
                <dd>{t(sinkLabel(finding.exposureSink))}</dd>
              </div>
            </>
          ) : null}
        </dl>
        {finding.evidence ? <code className="evidence-code">{finding.evidence}</code> : null}
        <p className="muted-copy">{translateMessage(t, finding.reason)}</p>
      </div>
    </details>
  );
}

function ScanErrorNotice({ error }: { error: string }) {
  const t = useTranslate();
  return (
    <StatusBanner tone="danger" role="status">
      {t(
        'The latest scan failed: {error}. Showing the previous result until another scan completes.',
        { error: translateMessage(t, error) },
      )}
    </StatusBanner>
  );
}

function groupFindings(findings: WorkflowFinding[]) {
  return sortByRisk(findings, (finding) => finding.riskLevel).reduce(
    (groups, finding) => {
      groups[finding.category].push(finding);
      return groups;
    },
    {
      suspiciousCommand: [],
      tokenPermissions: [],
      secretExposure: [],
      untrustedCode: [],
      unpinnedAction: [],
    } as Record<WorkflowFindingCategory, WorkflowFinding[]>,
  );
}

function categoryLabel(category: WorkflowFindingCategory) {
  switch (category) {
    case 'suspiciousCommand':
      return 'Suspicious command';
    case 'tokenPermissions':
      return 'Token permissions';
    case 'secretExposure':
      return 'Secret exposure';
    case 'untrustedCode':
      return 'Code from pull requests';
    case 'unpinnedAction':
      return 'Movable action';
  }
}

function sinkLabel(sink: WorkflowFinding['exposureSink']) {
  switch (sink) {
    case 'stdout':
      return 'stdout / logging';
    case 'networkRequest':
      return 'network request';
    default:
      return 'Supported sink';
  }
}

function formatNotice(notice: WorkflowScanResponse['notices'][number], t: Translate) {
  const job = notice.jobId ? ` · ${t('job: {job}', { job: notice.jobId })}` : '';
  return `${notice.workflowPath}${job}: ${translateMessage(t, notice.reason)}`;
}
