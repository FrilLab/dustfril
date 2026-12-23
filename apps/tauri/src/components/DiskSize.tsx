import { useTranslate } from '../i18n/language';
import { differentDiskSize } from '../lib/format';
import type { StorageFootprint } from '../types/workflow';

/** Second line for a size, shown only when the disk use clearly differs. */
export function DiskSize({
  bytes,
  footprint,
}: {
  bytes: number;
  footprint?: StorageFootprint;
}) {
  const t = useTranslate();
  const size = differentDiskSize(bytes, footprint);
  return size ? <small className="disk-size">{t('{size} on disk', { size })}</small> : null;
}
