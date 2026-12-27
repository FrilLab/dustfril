import { ExportReport } from '../../../components/ExportReport';
import { ItemRow } from '../../../components/ItemRow';
import { PathActions } from '../../../components/PathActions';
import { PackageTable } from '../../../components/PackageTable';
import { ScanHeader } from '../../../components/ScanHeader';
import { PartialNotice, ScanError } from '../../../components/OperationNotice';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatBytes, formatCount } from '../../../lib/format';
import { manifestBeside } from '../../../model/presentation';
import type { DependencyStorage, NodeInstallation } from '../../../types/dependencyStorage';
import type { CacheScanRequest } from '../../../types/review';
import type { ReviewScan } from '../hooks/useReviewScan';

type DependencyStorageViewProps = {
  scan: ReviewScan<CacheScanRequest, DependencyStorage>;
  workspaces: string[];
  busy: boolean;
  /** Something in the result was removed after the scan. */
  outdated?: boolean;
};

/** Packages that the projects in the open folder installed. */
export function DependencyStorageView({
  scan,
  workspaces,
  busy,
  outdated,
}: DependencyStorageViewProps) {
  const t = useTranslate();
  const storage = scan.review;

  return (
    <section className="view-scroll" aria-labelledby="dependency-storage-title">
      <ScanHeader
        titleId="dependency-storage-title"
        title="Installed size"
        hint="Node.js packages installed in the open folder. This page only reports. To free space, remove their folders under Artifacts. Shared downloads are under Cleanup."
        action="Measure Dependencies"
        idle={
          workspaces.length
            ? 'Package metadata and file sizes are read. No package manager is started.'
            : 'Open a folder first'
        }
        scan={scan}
        disabled={busy || !workspaces.length}
        onScan={() => void scan.scan({ workspaces, scope: 'projects' })}
        outdated={outdated}
        extraAction={
          storage ? <ExportReport fileName="dustfril-dependencies.json" report={storage} /> : null
        }
      />

      <ScanError error={scan.error} />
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

      {storage ? (
        <>
          {storage.warnings.length ? (
            <PartialNotice
              title={t('Scan completed with a warning')}
              reasons={storage.warnings.map((warning) => translateMessage(t, warning))}
            />
          ) : null}
          {storage.installations.length ? (
            <div className="review-table">
              {storage.installations.map((installation) => (
                <Installation
                  key={installation.path}
                  installation={installation}
                  open={storage.installations.length === 1}
                />
              ))}
            </div>
          ) : null}
          {!storage.installations.length ? (
            <p className="muted-copy">{t('No installed Node.js packages were found.')}</p>
          ) : null}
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

function Installation({ installation, open }: { installation: NodeInstallation; open: boolean }) {
  const t = useTranslate();
  const { footprint, lockfile } = installation;
  const size = formatBytes(footprint.logicalBytes);
  return (
    <ItemRow
      open={open}
      title={<h2>{installation.project}</h2>}
      facts={[t('{count} packages', { count: formatCount(installation.packageCount) })]}
      note={<span className="mono">{installation.path}</span>}
      meta={installation.partial ? t('{size} or more', { size }) : size}
      actions={
        <PathActions path={installation.path} openPath={manifestBeside(installation.path)} />
      }
    >
      <p>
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
        <div className="row-part">
          <h3>
            {t('Packages installed more than once')}{' '}
            <span className="fold-count">{formatCount(installation.duplicates.length)}</span>
          </h3>
          <div className="dependency-change-list">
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
        </div>
      ) : null}
    </ItemRow>
  );
}
