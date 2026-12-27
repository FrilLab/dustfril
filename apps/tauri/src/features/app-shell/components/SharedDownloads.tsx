import type { ReactNode } from 'react';
import { StopButton } from '../../../components/ui/IconButton';
import { ExportReport } from '../../../components/ExportReport';
import { CommandLine } from '../../../components/CommandLine';
import { ItemRow } from '../../../components/ItemRow';
import { ScanError, ScanMark } from '../../../components/OperationNotice';
import { PackageTable, Table } from '../../../components/PackageTable';
import { SectionHeader } from '../../../components/SectionHeader';
import { Badge } from '../../../components/ui/Badge';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatBytes, formatCount } from '../../../lib/format';
import type { CachedCrate, DependencyStorage } from '../../../types/dependencyStorage';
import type { CacheScanRequest } from '../../../types/review';
import type { ReviewScan } from '../hooks/useReviewScan';

/** Crates and global packages one by one. Nothing here is offered for removal. */
export function SharedDownloads({ scan }: { scan: ReviewScan<CacheScanRequest, DependencyStorage> }) {
  const t = useTranslate();
  const storage = scan.review;
  if (!storage && !scan.running && scan.error === null) {
    return null;
  }
  const listed = storage && (storage.crates.crateCount > 0 || storage.globals.length > 0);
  return (
    <section className="view-section" aria-labelledby="shared-downloads-title">
      <SectionHeader
        id="shared-downloads-title"
        title="Crates and global packages"
        hint="What Cargo, npm, and Bun downloaded for every project, one by one. This list only reports."
      >
        {scan.running ? (
          <StopButton stopping={scan.stopping} onStop={scan.stop} />
        ) : null}
        <ScanMark scan={scan} />
        {listed ? <ExportReport fileName="dustfril-shared-downloads.json" report={storage} /> : null}
      </SectionHeader>
      <ScanError error={scan.error} />
      {scan.running ? (
        <p className="muted-copy" role="status">
          {t('Looking for installed packages…')}
        </p>
      ) : null}
      {storage ? (
        <>
          {storage.warnings.map((warning) => (
            <StatusBanner tone="warning" role="status" key={warning}>
              {translateMessage(t, warning)}
            </StatusBanner>
          ))}
          {listed ? (
            <div className="review-table">
              <Crates crates={storage.crates} />
              {storage.globals.map((globals) => {
                const title = t('Global {manager} packages', { manager: globals.manager });
                const bytes = globals.packages.reduce(
                  (total, { footprint }) => total + footprint.logicalBytes,
                  0,
                );
                return (
                  <Disclosure
                    key={globals.manager}
                    title={title}
                    meta={t(
                      globals.packages.some(({ footprint }) => footprint.partial)
                        ? '{size} or more in {count} packages'
                        : '{size} in {count} packages',
                      { size: formatBytes(bytes), count: formatCount(globals.packages.length) },
                    )}
                  >
                    <p className="section-caption">
                      {t(
                        'DustFril cannot tell whether you still use these and never removes them. To remove one yourself:',
                      )}
                    </p>
                    <CommandLine command={globals.removeCommand} />
                    <PackageTable label={title} packages={globals.packages} />
                  </Disclosure>
                );
              })}
            </div>
          ) : (
            <p className="muted-copy">{t('No crates or global packages were found.')}</p>
          )}
        </>
      ) : null}
    </section>
  );
}

function Disclosure({
  title,
  meta,
  children,
}: {
  title: string;
  meta: string;
  children: ReactNode;
}) {
  return (
    <ItemRow title={<strong>{title}</strong>} meta={meta}>
      {children}
    </ItemRow>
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
    <Disclosure
      title={t('Downloaded crates')}
      meta={t('{size} in {count} crates', {
        size: formatBytes(crates.logicalBytes),
        count: formatCount(crates.crateCount),
      })}
    >
      <p className="section-caption">
        {t('Part of the Cargo caches above.')}{' '}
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
    </Disclosure>
  );
}
