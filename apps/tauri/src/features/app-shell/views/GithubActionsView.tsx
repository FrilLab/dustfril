import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { PartialNotice, StoppedNotice } from '../../../components/OperationNotice';
import { ItemRow } from '../../../components/ItemRow';
import { PathActions } from '../../../components/PathActions';
import { ScanHeader } from '../../../components/ScanHeader';
import { countRows, FoldSection, SummaryLine } from '../../../components/SectionHeader';
import { Badge } from '../../../components/ui/Badge';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { countLabel, useTranslate, type Translate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import {
  OPERATION_CANCELLED,
  operationData,
  type AsyncOperationState,
} from '../../../model/async';
import { leafName } from '../../../model/presentation';
import { highestRiskLevel, riskBadgeTone, risksFromHighest, sortByRisk } from '../../../model/security';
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
      <ScanHeader
        titleId="github-actions-title"
        title="GitHub Actions"
        hint="Static offline inspection of local workflow files. Nothing is executed, uploaded, or resolved from GitHub."
        action="Scan Workflows"
        idle="Checks the workflow files of the open folder and of every Git repository in it."
        scan={{
          review: report,
          running: props.operation.status === 'loading',
          error: props.operation.status === 'stopped' ? OPERATION_CANCELLED : null,
        }}
        summary={report?.workflows.length ? <WorkflowSummary report={report} /> : null}
        disabled={!props.canScan}
        onScan={() => void props.onScan()}
      />

      {props.operation.status === 'loading' ? (
        <AsyncStatePanel
          status="loading"
          title="Inspecting workflows"
          description="DustFril is parsing local workflow structure and applying supported static rules."
        />
      ) : null}

      {props.operation.status === 'stopped' && !report ? <StoppedNotice /> : null}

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

function WorkflowSummary({ report }: { report: WorkflowScanResponse }) {
  const t = useTranslate();
  const jobs = report.workflows.reduce((total, workflow) => total + workflow.jobs.length, 0);
  const highestRisk = highestRiskLevel(report.findings.map(({ riskLevel }) => riskLevel));
  return (
    <SummaryLine
      label="Workflow scan summary"
      items={[
        { label: 'Workflows inspected', value: report.workflows.length },
        { label: 'Jobs parsed', value: jobs },
        { label: 'Supported findings', value: report.findings.length },
        { label: 'Highest risk', value: t(highestRisk ?? 'None') },
      ]}
    />
  );
}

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
        <PartialNotice
          title={t('Analysis is partial')}
          description="Some workflow semantics are outside the supported offline rules. The notices below do not claim those paths are safe or leaked."
          reasons={notices}
        />
      ) : null}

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

      <FoldSection
        id="workflow-overview-heading"
        title="Workflow overview"
        rows={workflows.length}
      >
        <div className="review-table">
          {workflows.map((workflow) => {
            const findingCount = report.findings.filter(
              (finding) => finding.workflowPath === workflow.path,
            ).length;
            const noticeCount = report.notices.filter(
              (notice) => notice.workflowPath === workflow.path,
            ).length;

            return (
              <ItemRow
                key={workflow.path}
                title={<strong>{workflow.name || leafName(workflow.path)}</strong>}
                facts={[
                  countLabel(t, workflow.jobs.length, '{count} job', '{count} jobs'),
                  countLabel(
                    t,
                    workflow.jobs.reduce((total, job) => total + job.stepCount, 0),
                    '{count} step',
                    '{count} steps',
                  ),
                  noticeCount
                    ? countLabel(t, noticeCount, '{count} notice', '{count} notices')
                    : null,
                ]}
                note={<span className="mono">{workflow.path}</span>}
                tooltip={workflow.path}
                meta={countLabel(t, findingCount, '{count} finding', '{count} findings')}
                actions={<PathActions path={workflow.path} openPath={workflow.path} />}
              />
            );
          })}
        </div>
      </FoldSection>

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
  return (
    <FoldSection
      id={`${category}-heading`}
      title={title}
      hint={description}
      rows={findings.length}
      counts={countRows(
        findings.map(({ riskLevel }) => riskLevel),
        risksFromHighest,
        riskBadgeTone,
      )}
    >
      <div className="review-table">
        {findings.map((finding, index) => (
          <FindingRow
            finding={finding}
            key={`${finding.workflowPath}-${finding.ruleId}-${index}`}
          />
        ))}
      </div>
    </FoldSection>
  );
}

function FindingRow({ finding }: { finding: WorkflowFinding }) {
  const t = useTranslate();
  const secretFinding = finding.category === 'secretExposure';
  // Many findings share this rule, and only the action tells them apart.
  const action = finding.category === 'unpinnedAction' ? finding.evidence : null;
  const step =
    finding.stepIndex === undefined
      ? null
      : `${finding.stepName || t('Step')} (${finding.stepIndex + 1})`;

  return (
    <ItemRow
      title={<strong className="mono">{action ?? finding.ruleId}</strong>}
      facts={[
        action && finding.ruleId,
        leafName(finding.workflowPath),
        finding.jobId && t('job: {job}', { job: finding.jobId }),
      ]}
      note={translateMessage(t, finding.reason)}
      meta={<Badge tone={riskBadgeTone(finding.riskLevel)}>{t(finding.riskLevel)}</Badge>}
      actions={<PathActions path={finding.workflowPath} openPath={finding.workflowPath} />}
    >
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
      {finding.evidence && !action ? <code className="evidence-code">{finding.evidence}</code> : null}
    </ItemRow>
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
