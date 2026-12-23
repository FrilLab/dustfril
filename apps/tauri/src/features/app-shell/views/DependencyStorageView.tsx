import type { ReactNode } from 'react';
import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { ExportReport } from '../../../components/ExportReport';
import { PathActions } from '../../../components/PathActions';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { formatBytes, formatCount, formatDate } from '../../../lib/format';
import type {
  CachedCrate,
  DependencyStorage,
  InstalledPackage,
  NodeInstallation,
} from '../../../types/dependencyStorage';
import type { CacheScanRequest } from '../../../types/review';
import type { ReviewScan } from '../hooks/useReviewScan';

type DependencyStorageViewProps = {
  scan: ReviewScan<CacheScanRequest, DependencyStorage>;
  workspaces: string[];
  busy: boolean;
};

export function DependencyStorageView({ scan, workspaces, busy }: DependencyStorageViewProps) {
  const storage = scan.review;

  return (
    <section className="view-scroll" aria-labelledby="dependency-storage-title">
      <header className="view-header">
        <div className="view-header-copy">
          <h1 id="dependency-storage-title">Installed size</h1>
          <p className="view-subtitle">
            Packages in your workspaces, crates Cargo downloaded, and global packages. This page
            only reports. To free space, use Workspace or Cleanup.
            {scan.scannedAt ? ` Scanned ${formatDate(scan.scannedAt)}.` : ''}
          </p>
        </div>
        {scan.running ? (
          <Button variant="secondary" size="sm" onClick={scan.stop} disabled={scan.stopping}>
            {scan.stopping ? 'Stopping…' : 'Stop'}
          </Button>
        ) : (
          <Button
            variant={storage ? 'secondary' : 'primary'}
            size="sm"
            disabled={busy || !workspaces.length}
            onClick={() => void scan.scan({ workspaces })}
          >
            {storage ? 'Scan again' : 'Measure Dependencies'}
          </Button>
        )}
      </header>

      {scan.error ? (
        <StatusBanner tone="danger" role="alert">
          {scan.error}
        </StatusBanner>
      ) : null}
      {scan.running ? (
        <StatusBanner tone="neutral" role="status">
          {scan.progress?.total
            ? `Measured ${formatCount(scan.progress.measured)} of ${formatCount(scan.progress.total)} packages…`
            : 'Looking for installed packages…'}
        </StatusBanner>
      ) : null}

      {!storage && !scan.running ? (
        <AsyncStatePanel
          status="empty"
          title={workspaces.length ? 'Measured only when you ask' : 'Add a workspace first'}
          description="Package metadata and file sizes are read. No package manager is started."
        />
      ) : null}

      {storage ? (
        <>
          {storage.cancelled ? (
            <StatusBanner tone="warning" role="status">
              The scan was stopped, so sizes are minimums.
            </StatusBanner>
          ) : null}
          {storage.warnings.map((warning) => (
            <StatusBanner tone="warning" role="status" key={warning}>
              {warning}
            </StatusBanner>
          ))}
          <ExportReport fileName="dustfril-dependencies.json" report={storage} />
          {storage.installations.map((installation) => (
            <Installation key={installation.path} installation={installation} />
          ))}
          {!storage.installations.length ? (
            <p className="muted-copy">No installed Node.js packages were found.</p>
          ) : null}
          <Crates crates={storage.crates} />
          {storage.globals.map((globals) => (
            <section className="view-section" key={globals.manager}>
              <div className="view-section-header">
                <h2>Global {globals.manager} packages</h2>
              </div>
              <p className="section-caption">
                DustFril cannot tell whether you still use these and never removes them. To remove
                one yourself: <code>{globals.removeCommand}</code>
              </p>
              <PackageTable label={`Global ${globals.manager} packages`} packages={globals.packages} />
            </section>
          ))}
        </>
      ) : null}
    </section>
  );
}

const lockfileNames: Record<string, string> = {
  PackageLockJson: 'package-lock.json',
  PnpmLockYaml: 'pnpm-lock.yaml',
  BunLock: 'bun.lock',
};

function Installation({ installation }: { installation: NodeInstallation }) {
  const { footprint, lockfile } = installation;
  return (
    <section className="view-section" aria-label={`Packages of ${installation.project}`}>
      <div className="view-section-header">
        <h2>{installation.project}</h2>
        <span className="view-section-meta">
          {formatBytes(footprint.logicalBytes)}
          {installation.partial ? ' or more' : ''} in {formatCount(installation.packageCount)}{' '}
          packages
        </span>
      </div>
      <p className="section-caption">
        {lockfile.state === 'compared'
          ? `Compared with ${lockfileNames[lockfile.detail.kind] ?? 'the lockfile'}: ${formatCount(lockfile.detail.notInLockfile)} installed but not recorded, ${formatCount(lockfile.detail.notInstalled)} recorded but not installed (normal for other platforms).`
          : `Not compared with a lockfile. ${lockfile.detail}`}
        {footprint.externallyLinkedBytes
          ? ` ${formatBytes(footprint.externallyLinkedBytes)} is shared with files outside this folder, such as a package store.`
          : ''}
        {installation.externalLinks
          ? ` ${formatCount(installation.externalLinks)} links to other folders are not measured.`
          : ''}
        {installation.unidentified
          ? ` ${formatCount(installation.unidentified)} folders have no readable package metadata.`
          : ''}
      </p>
      <PathActions path={installation.path} />
      <PackageTable
        label={`Largest packages of ${installation.project}`}
        packages={installation.packages}
      />
      {installation.omitted ? (
        <p className="muted-copy">
          {formatCount(installation.omitted)} smaller packages take up{' '}
          {formatBytes(installation.omittedBytes)}.
        </p>
      ) : null}
      {installation.duplicates.length ? (
        <details className="disclosure-item">
          <summary className="disclosure-summary">
            <span className="disclosure-summary-main">
              <strong>Packages installed more than once</strong>
            </span>
            <span className="view-section-meta">{formatCount(installation.duplicates.length)}</span>
          </summary>
          <div className="disclosure-body dependency-change-list">
            {installation.duplicates.map((duplicate) => (
              <div className="dependency-change-row" key={duplicate.name}>
                <strong className="mono">{duplicate.name}</strong>
                <span className="mono">
                  {duplicate.versions.join(' · ')} · {duplicate.copies} copies ·{' '}
                  {formatBytes(duplicate.logicalBytes)}
                </span>
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </section>
  );
}

function PackageTable({ label, packages }: { label: string; packages: InstalledPackage[] }) {
  return (
    <Table label={label} columns={['Package', 'Version', 'Size', 'Notes']}>
      {packages.map((item) => (
        <div className="dependency-entry-row" role="row" key={item.path}>
          <strong className="mono" role="cell" title={item.path}>
            {item.name}
          </strong>
          <span className="mono" role="cell">
            {item.version}
          </span>
          <span role="cell">{formatBytes(item.footprint.logicalBytes)}</span>
          <span role="cell">
            {[
              item.scope === 'unknown' ? null : item.scope === 'direct' ? 'Direct' : 'Transitive',
              item.alias ? `installed as ${item.alias}` : null,
              item.inLockfile === false ? 'not in the lockfile' : null,
              item.source ?? null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
      ))}
    </Table>
  );
}

const referenceLabels: Record<CachedCrate['reference'], string> = {
  referenced: 'In a lockfile',
  notObserved: 'Not observed',
  unknown: 'Unknown',
};

function Crates({ crates }: { crates: DependencyStorage['crates'] }) {
  if (!crates.crateCount) {
    return null;
  }
  return (
    <section className="view-section" aria-label="Downloaded crates">
      <div className="view-section-header">
        <h2>Downloaded crates</h2>
        <span className="view-section-meta">
          {formatBytes(crates.logicalBytes)} in {formatCount(crates.crateCount)} crates
        </span>
      </div>
      <p className="section-caption">
        Shared by every project.{' '}
        {crates.notObservedBytes === null
          ? 'Use is unknown, because not every scanned project has a readable lockfile.'
          : `${formatBytes(crates.notObservedBytes)} is not recorded in the ${formatCount(crates.lockfilesRead)} lockfiles of your workspaces. Projects elsewhere, installed tools, and offline builds may still need it.`}
      </p>
      <Table label="Largest downloaded crates" columns={['Crate', 'Version', 'Size', 'Lockfiles']}>
        {crates.crates.map((item) => (
          <div
            className="dependency-entry-row"
            role="row"
            key={`${item.source}-${item.name}-${item.version}`}
          >
            <strong className="mono" role="cell">
              {item.name}
            </strong>
            <span className="mono" role="cell">
              {item.version}
            </span>
            <span role="cell">{formatBytes(item.archiveBytes + item.unpackedBytes)}</span>
            <span role="cell">
              <Badge tone="neutral">{referenceLabels[item.reference]}</Badge> {item.source}
            </span>
          </div>
        ))}
      </Table>
      {crates.omitted ? (
        <p className="muted-copy">
          {formatCount(crates.omitted)} smaller crates take up {formatBytes(crates.omittedBytes)}.
        </p>
      ) : null}
    </section>
  );
}

function Table({
  label,
  columns,
  children,
}: {
  label: string;
  columns: string[];
  children: ReactNode;
}) {
  return (
    <div className="dependency-entry-list" role="table" aria-label={label}>
      <div className="dependency-entry-row dependency-entry-header" role="row">
        {columns.map((column) => (
          <span role="columnheader" key={column}>
            {column}
          </span>
        ))}
      </div>
      {children}
    </div>
  );
}
