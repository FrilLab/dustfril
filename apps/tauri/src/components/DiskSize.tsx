import { useTranslate } from '../i18n/language';
import { differentDiskSize } from '../lib/format';
import type { StorageFootprint } from '../types/workflow';

/** Second line for a size that is incomplete or clearly differs on the disk. */
export function DiskSize({
  bytes,
  footprint,
}: {
  bytes: number;
  footprint?: StorageFootprint;
}) {
  const t = useTranslate();
  if (footprint?.partial) {
    return <small className="disk-size">{t('Not fully measured')}</small>;
  }
  const size = differentDiskSize(bytes, footprint);
  return size ? <small className="disk-size">{t('{size} on disk', { size })}</small> : null;
}
