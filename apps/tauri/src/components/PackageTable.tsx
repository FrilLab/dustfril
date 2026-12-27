import type { ReactNode } from 'react';
import { useTranslate } from '../i18n/language';
import { formatBytes } from '../lib/format';
import type { InstalledPackage } from '../types/dependencyStorage';

export function PackageTable({ label, packages }: { label: string; packages: InstalledPackage[] }) {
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

export function Table({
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
