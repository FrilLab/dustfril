import type { ReactNode } from 'react';
import { PlayIcon, RefreshIcon } from '../../../components/icons';
import { IconButton, StopButton } from '../../../components/ui/IconButton';
import { ScanError } from '../../../components/OperationNotice';
import { Button } from '../../../components/ui/Button';
import { countLabel, useTranslate, type Translate } from '../../../i18n/language';
import { formatBytes, formatDate } from '../../../lib/format';
import { isInside } from '../../../model/selection';
import type { ProjectPackageManager, ProjectReport } from '../../../types/checks';
import type { VulnerabilityReport } from '../../../types/vulnerability';
import type { ArtifactAnalysis, ArtifactSnapshotResult } from '../../../types/workflow';
import type { ReviewScan } from '../hooks/useReviewScan';

export type ProjectPage = 'supply-chain' | 'vulnerabilities' | 'unused' | 'artifact-history';

type ProjectFactsProps = {
  /** Folder of the project. */
  root: string;
  artifacts: ArtifactAnalysis[];
  /** What the last analysis found changed. */
  snapshot: ArtifactSnapshotResult | undefined;
  vulnerabilities: VulnerabilityReport | null;
  scan: ReviewScan<string, ProjectReport>;
  busy: boolean;
  onOpen: (page: ProjectPage) => void;
};

/**
 * What is known about the project of an artifact. Facts from other checks are
 * reused, and one that is missing says so. There is no score.
 */
export function ProjectFacts(props: ProjectFactsProps) {
  const t = useTranslate();
  const { root, scan } = props;
  const artifacts = props.artifacts.filter(({ project }) => project.root === root);
  const isShown = scan.reviewed === root;
  const report = isShown ? scan.review : null;
  const recommended = artifacts.filter(({ recommendation }) => recommendation === 'SafeToClean');

  return (
    <section className="project-facts" aria-label={t('Project')}>
      <h3>{t('Project')}</h3>
      <dl className="project-facts-list">
        {report ? (
          <Fact label="Project size">{formatBytes(report.footprint.logicalBytes)}</Fact>
        ) : null}
        <Fact label="Generated files">
          {formatBytes(sum(artifacts))} ·{' '}
          {countLabel(t, artifacts.length, '{count} item', '{count} items')}
        </Fact>
        {report?.dependencyBytes ? (
          <Fact label="Installed packages">{formatBytes(report.dependencyBytes)}</Fact>
        ) : null}
        <Fact label="Recommended cleanup">{formatBytes(sum(recommended))}</Fact>
        <Fact label="Since the last analysis">
          <Button variant="link" onClick={() => props.onOpen('artifact-history')}>
            {changes(props.snapshot, root, t)}
          </Button>
        </Fact>
        {report ? (
          <>
            <Fact label="Last changed">
              {report.lastModifiedMs === null ? t('Unknown') : formatDate(report.lastModifiedMs, t)}
            </Fact>
            <Fact label="Lockfile">
              {report.packageManagers.length
                ? report.packageManagers.map((manager) => (
                    <span key={manager.name}>{lockfileLabel(manager, t)}</span>
                  ))
                : t('No package manager found')}
            </Fact>
            <Fact label="Supply Chain">
              <Button variant="link" onClick={() => props.onOpen('supply-chain')}>
                {countLabel(t, report.supplyChainFindings, '{count} finding', '{count} findings')}
                {report.highestRisk ? ` · ${t(report.highestRisk)}` : ''}
              </Button>
            </Fact>
          </>
        ) : null}
        <Fact label="Known vulnerabilities">
          <Button variant="link" onClick={() => props.onOpen('vulnerabilities')}>
            {vulnerabilityLabel(props.vulnerabilities, root, t)}
          </Button>
        </Fact>
        <Fact label="Possibly Unused">
          <Button variant="link" onClick={() => props.onOpen('unused')}>
            {t('Check with an analyzer')}
          </Button>
        </Fact>
      </dl>
      {report?.partial ? (
        <p className="muted-copy">{t('Something could not be read, so this is incomplete.')}</p>
      ) : null}
      {scan.running ? null : <ScanError error={scan.error} />}
      {scan.running ? (
        <StopButton stopping={scan.stopping} onStop={scan.stop} />
      ) : (
        <IconButton
          variant="secondary"
          label={t(report ? 'Check again' : 'Check this project')}
          detail={t('Reads size, lockfiles, and supply-chain risks on this computer.')}
          icon={report ? <RefreshIcon /> : <PlayIcon />}
          disabled={props.busy}
          onClick={() => void scan.scan(root)}
        />
      )}
    </section>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  const t = useTranslate();
  return (
    <div>
      <dt>{t(label)}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function sum(artifacts: ArtifactAnalysis[]) {
  return artifacts.reduce((total, { sizeBytes }) => total + sizeBytes, 0);
}

function changes(snapshot: ArtifactSnapshotResult | undefined, root: string, t: Translate) {
  if (snapshot?.status !== 'compared') {
    return t('Nothing to compare yet');
  }
  const changed = snapshot.changes.filter(
    ({ kind, path }) => kind !== 'unchanged' && isInside(path, root),
  );
  if (!changed.length) {
    return t('No change');
  }
  const delta = changed.reduce((total, { deltaBytes }) => total + deltaBytes, 0);
  return `${delta > 0 ? '+' : delta < 0 ? '−' : ''}${formatBytes(Math.abs(delta))}`;
}

/** A lookup covers a project only when it read a lockfile in it. */
function vulnerabilityLabel(report: VulnerabilityReport | null, root: string, t: Translate) {
  if (!report?.lockfiles.some((path) => isInside(path, root))) {
    return t('Not looked up');
  }
  const found = report.vulnerabilities.filter(({ manifestOrLockfilePaths }) =>
    manifestOrLockfilePaths.some((path) => isInside(path, root)),
  );
  const count = countLabel(t, found.length, '{count} finding', '{count} findings');
  return report.status === 'complete' ? count : `${count} · ${t('Partial')}`;
}

function lockfileLabel({ name, lockfile, status }: ProjectPackageManager, t: Translate) {
  return `${name} · ${t(lockfile === null ? 'Missing' : (status ?? 'Not checked'))}`;
}
