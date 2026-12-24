import type { ReactNode } from 'react';
import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { ExportReport } from '../../../components/ExportReport';
import { PathActions } from '../../../components/PathActions';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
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
  const t = useTranslate();
  const storage = scan.review;

  return (
    <section className="view-scroll" aria-labelledby="dependency-storage-title">
      <header className="view-header">
        <div className="view-header-copy">
          <h1 id="dependency-storage-title">{t('Installed size')}</h1>
          <p className="view-subtitle">
            {t(
              'Packages in your workspaces, crates Cargo downloaded, and global packages. This page only reports. To free space, use Workspace or Cleanup.',
            )}
            {scan.scannedAt ? ` ${t('Scanned {date}.', { date: formatDate(scan.scannedAt) })}` : ''}
          </p>
        </div>
        {scan.running ? (
          <Button variant="secondary" size="sm" onClick={scan.stop} disabled={scan.stopping}>
            {t(scan.stopping ? 'Stopping…' : 'Stop')}
          </Button>
        ) : (
          <Button
            variant={storage ? 'secondary' : 'primary'}
            size="sm"
            disabled={busy || !workspaces.length}
            onClick={() => void scan.scan({ workspaces })}
          >
            {t(storage ? 'Scan again' : 'Measure Dependencies')}
          </Button>
        )}
      </header>

      {scan.error ? (
        <StatusBanner tone="danger" role="alert">
          {translateMessage(t, scan.error)}
        </StatusBanner>
      ) : null}
      {scan.running ? (
        <StatusBanner tone="neutral" role="status">
          {scan.progress?.total
            ? t('Measured {measured} of {total} packages…', {
                measured: formatCount(scan.progress.measured),
                total: formatCount(scan.progress.total),
              })
            : t('Looking for installed packages…')}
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
              {t('The scan was stopped, so sizes are minimums.')}
            </StatusBanner>
          ) : null}
          {storage.warnings.map((warning) => (
            <StatusBanner tone="warning" role="status" key={warning}>
              {translateMessage(t, warning)}
            </StatusBanner>
          ))}
          <ExportReport fileName="dustfril-dependencies.json" report={storage} />
          {storage.installations.map((installation) => (
            <Installation key={installation.path} installation={installation} />
          ))}
          {!storage.installations.length ? (
            <p className="muted-copy">{t('No installed Node.js packages were found.')}</p>
          ) : null}
          <Crates crates={storage.crates} />
          {storage.globals.map((globals) => (
            <section className="view-section" key={globals.manager}>
              <div className="view-section-header">
                <h2>{t('Global {manager} packages', { manager: globals.manager })}</h2>
              </div>
              <p className="section-caption">
                {t(
                  'DustFril cannot tell whether you still use these and never removes them. To remove one yourself:',
                )}{' '}
                <code>{globals.removeCommand}</code>
              </p>
              <PackageTable
                label={t('Global {manager} packages', { manager: globals.manager })}
                packages={globals.packages}
              />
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
  const t = useTranslate();
  const { footprint, lockfile } = installation;
  return (
    <section className="view-section" aria-label={t('Packages of {project}', { project: installation.project })}>
      <div className="view-section-header">
        <h2>{installation.project}</h2>
        <span className="view-section-meta">
          {t(installation.partial ? '{size} or more in {count} packages' : '{size} in {count} packages', {
            size: formatBytes(footprint.logicalBytes),
            count: formatCount(installation.packageCount),
          })}
        </span>
      </div>
      <p className="section-caption">
        {[
          lockfile.state === 'compared'
            ? t(
                'Compared with {lockfile}: {extra} installed but not recorded, {absent} recorded but not installed (normal for other platforms).',
                {
                  lockfile: lockfileNames[lockfile.detail.kind] ?? t('the lockfile'),
                  extra: formatCount(lockfile.detail.notInLockfile),
                  absent: formatCount(lockfile.detail.notInstalled),
                },
              )
            : t('Not compared with a lockfile. {reason}', {
                reason: translateMessage(t, lockfile.detail),
              }),
          footprint.externallyLinkedBytes
            ? t('{size} is shared with files outside this folder, such as a package store.', {
                size: formatBytes(footprint.externallyLinkedBytes),
              })
            : null,
          installation.externalLinks
            ? t('{count} links to other folders are not measured.', {
                count: formatCount(installation.externalLinks),
              })
            : null,
          installation.unidentified
            ? t('{count} folders have no readable package metadata.', {
                count: formatCount(installation.unidentified),
              })
            : null,
        ]
          .filter(Boolean)
          .join(' ')}
      </p>
      <PathActions path={installation.path} />
      <PackageTable
        label={t('Largest packages of {project}', { project: installation.project })}
        packages={installation.packages}
      />
      {installation.omitted ? (
        <p className="muted-copy">
          {t('{count} smaller packages take up {size}.', {
            count: formatCount(installation.omitted),
            size: formatBytes(installation.omittedBytes),
          })}
        </p>
      ) : null}
      {installation.duplicates.length ? (
        <details className="disclosure-item">
          <summary className="disclosure-summary">
            <span className="disclosure-summary-main">
              <strong>{t('Packages installed more than once')}</strong>
            </span>
            <span className="view-section-meta">{formatCount(installation.duplicates.length)}</span>
          </summary>
          <div className="disclosure-body dependency-change-list">
            {installation.duplicates.map((duplicate) => (
              <div className="dependency-change-row" key={duplicate.name}>
                <strong className="mono">{duplicate.name}</strong>
                <span className="mono">
                  {duplicate.versions.join(' · ')} ·{' '}
                  {t('{count} copies', { count: duplicate.copies })} ·{' '}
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
  const t = useTranslate();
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
              item.scope === 'unknown' ? null : t(item.scope === 'direct' ? 'Direct' : 'Transitive'),
              item.alias ? t('installed as {name}', { name: item.alias }) : null,
              item.inLockfile === false ? t('not in the lockfile') : null,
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
  const t = useTranslate();
  if (!crates.crateCount) {
    return null;
  }
  return (
    <section className="view-section" aria-label={t('Downloaded crates')}>
      <div className="view-section-header">
        <h2>{t('Downloaded crates')}</h2>
        <span className="view-section-meta">
          {t('{size} in {count} crates', {
            size: formatBytes(crates.logicalBytes),
            count: formatCount(crates.crateCount),
          })}
        </span>
      </div>
      <p className="section-caption">
        {t('Shared by every project.')}{' '}
        {crates.notObservedBytes === null
          ? t('Use is unknown, because not every scanned project has a readable lockfile.')
          : t(
              '{size} is not recorded in the {count} lockfiles of your workspaces. Projects elsewhere, installed tools, and offline builds may still need it.',
              {
                size: formatBytes(crates.notObservedBytes),
                count: formatCount(crates.lockfilesRead),
              },
            )}
      </p>
      <Table label={t('Largest downloaded crates')} columns={['Crate', 'Version', 'Size', 'Lockfiles']}>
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
              <Badge tone="neutral">{t(referenceLabels[item.reference])}</Badge> {item.source}
            </span>
          </div>
        ))}
      </Table>
      {crates.omitted ? (
        <p className="muted-copy">
          {t('{count} smaller crates take up {size}.', {
            count: formatCount(crates.omitted),
            size: formatBytes(crates.omittedBytes),
          })}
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
  const t = useTranslate();
  return (
    <div className="dependency-entry-list" role="table" aria-label={label}>
      <div className="dependency-entry-row dependency-entry-header" role="row">
        {columns.map((column) => (
          <span role="columnheader" key={column}>
            {t(column)}
          </span>
        ))}
      </div>
      {children}
    </div>
  );
}
