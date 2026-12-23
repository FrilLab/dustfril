import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import type { AsyncOperationState } from '../../../model/async';
import type {
  RiskLevel,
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
  const report = reportFromOperation(props.operation);
  const error = props.operation.status === 'error' ? props.operation.error : null;

  return (
    <div className="view-scroll github-actions-view">
      <header className="view-header">
        <div className="view-header-copy">
          <h1>GitHub Actions</h1>
          <p className="view-subtitle">
            Static offline inspection of local workflow files. Nothing is executed, uploaded, or
            resolved from GitHub.
          </p>
        </div>
        <div className="view-header-actions">
          <Button
            variant="primary"
            size="sm"
            onClick={() => void props.onScan()}
            disabled={!props.canScan}
          >
            Scan Workflows
          </Button>
        </div>
      </header>

      {props.operation.status === 'idle' ? (
        <AsyncStatePanel
          status="idle"
          title="Ready for an explicit scan"
          description="Choose Scan Workflows to inspect only .github/workflows/*.yml and *.yaml files in the selected workspace."
        />
      ) : null}

      {props.operation.status === 'loading' ? (
        <AsyncStatePanel
          status="loading"
          title="Inspecting workflows"
          description="DustFril is parsing local workflow structure and applying supported static rules."
        />
      ) : null}

      {props.operation.status === 'error' && !report ? (
        <AsyncStatePanel
          status="error"
          title="Workflow inspection failed"
          description="The workflow files could not be inspected. Malformed or unreadable input is not treated as clean."
          error={error ?? 'The workflow scan failed.'}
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

function WorkflowResults({
  report,
  staleError,
  operationStatus,
}: {
  report: WorkflowScanResponse;
  staleError: string | null;
  operationStatus: AsyncOperationState<WorkflowScanResponse>['status'];
}) {
  if (!report.workflows.length) {
    return (
      <>
        {staleError ? <ScanErrorNotice error={staleError} /> : null}
        <AsyncStatePanel
          status={report.notices.length ? 'partial' : 'empty'}
          title="No workflow files found"
          description="This workspace has no direct .github/workflows/*.yml or *.yaml files. That is an empty inspection result, not a clean security verdict."
          warnings={report.notices.map(formatNotice)}
        />
      </>
    );
  }

  const findingsByCategory = groupFindings(report.findings);
  const jobCount = report.workflows.reduce((total, workflow) => total + workflow.jobs.length, 0);
  const highestRisk = highestRiskLevel(report.findings);
  const partial = report.notices.length > 0 || operationStatus === 'partial';

  return (
    <>
      {staleError ? <ScanErrorNotice error={staleError} /> : null}
      {partial ? (
        <AsyncStatePanel
          status="partial"
          title="Analysis is partial"
          description="Some workflow semantics are outside the supported offline rules. The notices below do not claim those paths are safe or leaked."
          warnings={report.notices.map(formatNotice)}
        />
      ) : null}

      <section className="summary-strip" aria-label="Workflow scan summary">
        <div className="summary-cell">
          <span className="summary-cell-label">Workflows inspected</span>
          <strong className="summary-cell-value">{report.workflows.length}</strong>
        </div>
        <div className="summary-cell">
          <span className="summary-cell-label">Jobs parsed</span>
          <strong className="summary-cell-value">{jobCount}</strong>
        </div>
        <div className="summary-cell">
          <span className="summary-cell-label">Supported findings</span>
          <strong className="summary-cell-value">{report.findings.length}</strong>
        </div>
        <div className="summary-cell">
          <span className="summary-cell-label">Highest risk</span>
          <strong className="summary-cell-value">{highestRisk ?? 'None'}</strong>
        </div>
      </section>

      <section className="view-section" aria-labelledby="workflow-overview-heading">
        <div className="view-section-header">
          <h2 id="workflow-overview-heading">Workflow overview</h2>
          <span className="view-section-meta">{report.workflows.length} parsed</span>
        </div>
        <div className="dependency-change-list">
          {report.workflows.map((workflow) => {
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
                    {workflow.jobs.length} job{workflow.jobs.length === 1 ? '' : 's'} ·{' '}
                    {workflow.jobs.reduce((total, job) => total + job.stepCount, 0)} steps ·{' '}
                    {findingCount} finding{findingCount === 1 ? '' : 's'}
                    {noticeCount ? ` · ${noticeCount} notice${noticeCount === 1 ? '' : 's'}` : ''}
                  </span>
                  <Badge tone={findingCount ? 'warning' : 'neutral'}>Analyzed</Badge>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <FindingSection
        title="Command findings"
        description="Supported suspicious run commands reported by Core."
        category="suspiciousCommand"
        findings={findingsByCategory.suspiciousCommand}
      />
      <FindingSection
        title="Permission findings"
        description="Effective workflow/job token permissions, including exact write scopes."
        category="tokenPermissions"
        findings={findingsByCategory.tokenPermissions}
      />
      <FindingSection
        title="Secret-exposure findings"
        description="Only direct references reaching supported stdout or network sinks are reported as findings."
        category="secretExposure"
        findings={findingsByCategory.secretExposure}
      />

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
    <section className="view-section" aria-labelledby={`${category}-heading`}>
      <div className="view-section-header">
        <h2 id={`${category}-heading`}>{title}</h2>
        <span className="view-section-meta">{findings.length}</span>
      </div>
      <p className="section-caption">{description}</p>
      {findings.length ? (
        <div className="disclosure-list">
          {findings.map((finding, index) => (
            <FindingRow
              finding={finding}
              key={`${finding.workflowPath}-${finding.ruleId}-${index}`}
            />
          ))}
        </div>
      ) : (
        <p className="muted-copy">No findings in this category.</p>
      )}
    </section>
  );
}

function FindingRow({ finding }: { finding: WorkflowFinding }) {
  const secretFinding = finding.category === 'secretExposure';
  const step =
    finding.stepIndex === undefined
      ? null
      : `${finding.stepName || 'Step'} (${finding.stepIndex + 1})`;

  return (
    <details className="disclosure-item" open>
      <summary className="disclosure-summary">
        <span className="disclosure-summary-main">
          <strong className="mono">{finding.ruleId}</strong>
          <span className="disclosure-summary-sub">{categoryLabel(finding.category)}</span>
          {finding.jobId ? <span className="disclosure-summary-sub">job: {finding.jobId}</span> : null}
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
            <dt>Workflow</dt>
            <dd className="mono" title={finding.workflowPath}>
              {finding.workflowPath}
            </dd>
          </div>
          <div className="kv-item">
            <dt>Job</dt>
            <dd>{finding.jobId || 'Workflow scope'}</dd>
          </div>
          {step ? (
            <div className="kv-item">
              <dt>Step</dt>
              <dd>{step}</dd>
            </div>
          ) : null}
          {secretFinding ? (
            <>
              <div className="kv-item">
                <dt>Secret reference</dt>
                <dd className="mono">{finding.secretReference || 'Reference name unavailable'}</dd>
              </div>
              <div className="kv-item">
                <dt>Known sink</dt>
                <dd>{sinkLabel(finding.exposureSink)}</dd>
              </div>
            </>
          ) : null}
        </dl>
        {finding.evidence ? <code className="evidence-code">{finding.evidence}</code> : null}
        <p className="muted-copy">{finding.reason}</p>
      </div>
    </details>
  );
}

function ScanErrorNotice({ error }: { error: string }) {
  return (
    <StatusBanner tone="danger" role="status">
      The latest scan failed: {error}. Showing the previous result until another scan completes.
    </StatusBanner>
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

function reportFromOperation(
  operation: AsyncOperationState<WorkflowScanResponse>,
): WorkflowScanResponse | undefined {
  if ('data' in operation) {
    return operation.data;
  }

  return operation.status === 'loading' || operation.status === 'error'
    ? operation.previous
    : undefined;
}

function groupFindings(findings: WorkflowFinding[]) {
  return findings.reduce(
    (groups, finding) => {
      groups[finding.category].push(finding);
      return groups;
    },
    {
      suspiciousCommand: [],
      tokenPermissions: [],
      secretExposure: [],
    } as Record<WorkflowFindingCategory, WorkflowFinding[]>,
  );
}

function highestRiskLevel(findings: WorkflowFinding[]): RiskLevel | null {
  const order: RiskLevel[] = ['None', 'Low', 'Medium', 'High', 'Critical'];
  return findings.reduce<RiskLevel | null>((highest, finding) => {
    if (!highest || order.indexOf(finding.riskLevel) > order.indexOf(highest)) {
      return finding.riskLevel;
    }
    return highest;
  }, null);
}

function categoryLabel(category: WorkflowFindingCategory) {
  switch (category) {
    case 'suspiciousCommand':
      return 'Suspicious command';
    case 'tokenPermissions':
      return 'Token permissions';
    case 'secretExposure':
      return 'Secret exposure';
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

function formatNotice(notice: WorkflowScanResponse['notices'][number]) {
  return `${notice.workflowPath}${notice.jobId ? ` · job ${notice.jobId}` : ''}: ${notice.reason}`;
}
