import { english, type Translate } from '../i18n/language';
import { formatBytes } from '../lib/format';
import type { FolderEntry, UnmeasuredReason } from '../types/folder';
import type { StorageFootprint } from '../types/workflow';
import type { SortDirection } from './sorting';

export type FolderSortColumn = 'name' | 'size' | 'modified';
export type FolderSort = { column: FolderSortColumn; direction: SortDirection };
export type FolderSizes = ReadonlyMap<string, StorageFootprint>;

const unmeasuredLabels: Record<UnmeasuredReason, string> = {
  excluded: 'Excluded',
  inCloud: 'In the cloud',
  otherVolume: 'Other volume',
  noContent: '—',
  unavailable: 'Unavailable',
};

/** Known bytes, or null. An unknown size is never zero. */
export function entryBytes(entry: FolderEntry, sizes: FolderSizes): number | null {
  if (entry.sizeBytes !== null) {
    return entry.sizeBytes;
  }
  const footprint = sizes.get(entry.path);
  return !footprint || (footprint.partial && !footprint.logicalBytes)
    ? null
    : footprint.logicalBytes;
}

/** Size, or the reason why there is none yet or at all. */
export function entrySizeLabel(
  entry: FolderEntry,
  sizes: FolderSizes,
  measuring: boolean,
  t: Translate = english,
) {
  if (entry.unmeasured) {
    return t(unmeasuredLabels[entry.unmeasured]);
  }
  const bytes = entryBytes(entry, sizes);
  const footprint = sizes.get(entry.path);
  if (bytes !== null) {
    return footprint?.partial
      ? t('{size} or more', { size: formatBytes(bytes) })
      : formatBytes(bytes);
  }
  if (footprint) {
    return t('Unavailable');
  }
  return t(measuring ? 'Measuring…' : 'Not measured');
}

export function visibleEntries(
  entries: FolderEntry[],
  { showHidden, text }: { showHidden: boolean; text: string },
) {
  // Finder stores Hangul decomposed, while keyboards enter it composed.
  const wanted = text.trim().normalize('NFC').toLowerCase();
  return entries.filter(
    (entry) =>
      (showHidden || !entry.hidden) &&
      entry.name.normalize('NFC').toLowerCase().includes(wanted),
  );
}

/** Entries without the sorted value come last in both directions. */
export function sortEntries(entries: FolderEntry[], sizes: FolderSizes, sort: FolderSort) {
  const value = (entry: FolderEntry) =>
    sort.column === 'size' ? entryBytes(entry, sizes) : entry.modifiedMs;
  const byName = (left: FolderEntry, right: FolderEntry) =>
    left.name.localeCompare(right.name, undefined, { numeric: true, sensitivity: 'base' }) ||
    (left.path < right.path ? -1 : 1);
  const sign = sort.direction === 'asc' ? 1 : -1;

  return [...entries].sort((left, right) => {
    if (sort.column === 'name') {
      return sign * byName(left, right);
    }
    const [a, b] = [value(left), value(right)];
    if (a === null || b === null) {
      return a === b ? byName(left, right) : a === null ? 1 : -1;
    }
    return sign * (a - b) || byName(left, right);
  });
}
