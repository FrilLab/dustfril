import { english, type Translate } from '../i18n/language';
import { formatBytes, formatCount } from '../lib/format';
import { explorerLabels } from './explorer';
import { canonicalEcosystemLabel } from './presentation';
import { isInside } from './selection';
import { localPreference } from '../lib/localPreference';
import type { ExplorerEntry } from '../types/explorer';
import type { FolderEntry, FolderMatch, FolderSearch, FoundEntry, UnmeasuredReason } from '../types/folder';
import type { StorageFootprint } from '../types/workflow';
import type { SortDirection } from './sorting';

export type FolderSortColumn = 'name' | 'kind' | 'files' | 'size' | 'modified';
export type FolderSort = { column: FolderSortColumn; direction: SortDirection };
export type FolderSizeOf = Pick<StorageFootprint, 'logicalBytes' | 'files' | 'partial'>;
export type FolderSizes = ReadonlyMap<string, FolderSizeOf>;

/** The name takes what these leave. */
export type ResizableFolderColumn = Exclude<FolderSortColumn, 'name'>;
export type FolderWidths = Record<ResizableFolderColumn, number>;
export const defaultFolderWidths: FolderWidths = { kind: 84, files: 76, size: 88, modified: 144 };
export const minimumFolderWidths: FolderWidths = { kind: 36, files: 56, size: 72, modified: 80 };

/** Widths the user chose, as JSON. Anything unusable falls back to the default. */
export const folderWidthsPreference = localPreference<string>(
  'dustfril.folderWidths',
  (stored) => JSON.stringify(parseFolderWidths(stored)),
);

export function parseFolderWidths(stored: string | null): FolderWidths {
  let saved: Partial<Record<ResizableFolderColumn, unknown>> | null = null;
  try {
    saved = JSON.parse(stored ?? 'null');
  } catch {
    // Damaged text counts as no choice.
  }
  const width = (column: ResizableFolderColumn) => {
    const value = saved?.[column];
    return typeof value === 'number' && value >= minimumFolderWidths[column] && value <= 2000
      ? value
      : defaultFolderWidths[column];
  };
  return {
    kind: width('kind'),
    files: width('files'),
    size: width('size'),
    modified: width('modified'),
  };
}

const unmeasuredLabels: Record<UnmeasuredReason, string> = {
  excluded: 'Excluded',
  inCloud: 'In the cloud',
  otherVolume: 'Other volume',
  noContent: '—',
  unavailable: 'Unavailable',
};

/**
 * What an entry is, as short as its column. Generated output reads as what its
 * project is built with, and any other file as its extension.
 */
export function entryKindLabel(
  { name, kind, label, ecosystem }: FolderEntry,
  t: Translate = english,
) {
  if (label === 'projectArtifact' && ecosystem) {
    return canonicalEcosystemLabel(ecosystem);
  }
  if (label) {
    return t(explorerLabels[label]);
  }
  switch (kind) {
    case 'directory':
      return t('Folder');
    case 'symbolicLink':
      return t('Link');
    case 'file':
      return /[^.]\.([a-z0-9]{1,8})$/i.exec(name)?.[1].toUpperCase() ?? t('File');
    case 'other':
      return '—';
  }
}

/** The same in full, for the tooltip. */
export function entryKindTitle(entry: FolderEntry, t: Translate = english) {
  return entry.label === 'projectArtifact' && entry.ecosystem
    ? t('{technology} artifact', { technology: canonicalEcosystemLabel(entry.ecosystem) })
    : entryKindLabel(entry, t);
}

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

/** Files inside a folder, or null for a file and while it is not known. */
export function entryFiles(entry: FolderEntry | FoundEntry, sizes: FolderSizes): number | null {
  if ('files' in entry) {
    return entry.files;
  }
  const footprint = sizes.get(entry.path);
  return !footprint || (footprint.partial && !footprint.files) ? null : footprint.files;
}

/**
 * The size beside it says why a count is missing, and in words what `+` means:
 * a part of the folder could not be counted.
 */
export function entryFilesLabel(entry: FolderEntry | FoundEntry, sizes: FolderSizes) {
  const files = entryFiles(entry, sizes);
  if (files === null) {
    return '—';
  }
  const count = formatCount(files);
  return !('files' in entry) && sizes.get(entry.path)?.partial ? `${count}+` : count;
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

const separatorOf = (path: string) => (path.startsWith('/') ? '/' : '\\');

const namesInside = (path: string, folder: string) =>
  path.slice(folder.length).split(separatorOf(folder)).filter(Boolean);

/** The same place below `to` as `path` has below `from`. */
export function rebase(path: string, from: string, to: string) {
  const inside = namesInside(path, from);
  const separator = separatorOf(to);
  return inside.length
    ? [to.endsWith(separator) ? to.slice(0, -1) : to, ...inside].join(separator)
    : to;
}

/** An item that was removed after its surroundings were read. */
export type Gone = {
  path: string;
  bytes: number;
  /** Null where the system does not say what it took on the disk. */
  allocatedBytes: number | null;
  files: number;
};

/** Whether `path` is somewhere below `folder`, which can be the top of a disk. */
export const isBelow = (path: string, folder: string) =>
  isInside(path, folder.replace(/[\\/]$/, ''));

/** A list without what was removed, and with the folders around it that much smaller. */
export function withoutGone(entries: FoundEntry[], gone: Gone[]): FoundEntry[] {
  return gone.reduce(
    (left, { path, bytes, files }) =>
      left
        .filter((entry) => entry.path !== path && !isBelow(entry.path, path))
        .map((entry) =>
          isBelow(path, entry.path)
            ? {
                ...entry,
                sizeBytes: entry.sizeBytes && Math.max(0, entry.sizeBytes - bytes),
                files: entry.files && Math.max(0, entry.files - files),
              }
            : entry,
        ),
    entries,
  );
}

/**
 * A search result as a row of the folder view. Core answers with the resolved
 * `root`, while the page keeps the path that is open.
 */
export function foundEntry(entry: ExplorerEntry, root: string, folder: string): FoundEntry {
  const separator = separatorOf(root);
  const inside = namesInside(entry.path, root);
  return {
    name: entry.name,
    path: rebase(entry.path, root, folder),
    kind: entry.kind === 'file' ? 'file' : 'directory',
    hidden: inside.some((name) => name.startsWith('.')),
    modifiedMs: entry.modifiedMs,
    sizeBytes: entry.logicalBytes,
    location: inside.slice(0, -1).join(separator),
    files: entry.kind === 'file' ? null : entry.files,
    label: entry.label,
    ecosystem: entry.ecosystem,
  };
}

/** A match as a row of the folder view. `root` is the folder that was searched. */
export function matchedEntry({ entry, line }: FolderMatch, root: string): FoundEntry {
  const inside = namesInside(entry.path, root);
  return {
    ...entry,
    hidden: inside.some((name) => name.startsWith('.')),
    location: inside.slice(0, -1).join(separatorOf(root)),
    files: null,
    line,
  };
}

/** What a search did not look at, or null. */
export function searchGaps(result: FolderSearch, t: Translate = english) {
  const gaps: Array<[string, number]> = [
    ['{count} files over 10 MB', result.large],
    ['{count} items only in the cloud', result.inCloud],
    ['{count} excluded folders or other volumes', result.leftOut],
    ['{count} unreadable items', result.unreadable],
  ];
  const named = gaps
    .filter(([, count]) => count > 0)
    .map(([label, count]) => t(label, { count: formatCount(count) }));
  return named.length ? t('Not searched: {items}', { items: named.join(', ') }) : null;
}

/** A text in parts, of which every second one is the match. */
export function matchParts(text: string, wanted: string) {
  const at = text.toLowerCase().indexOf(wanted.trim().toLowerCase());
  const end = at + wanted.trim().length;
  return at < 0 || !wanted.trim() ? [text] : [text.slice(0, at), text.slice(at, end), text.slice(end)];
}

export type FolderLayout = 'list' | 'icons';

/** How the folder view shows its items. */
export const folderLayoutPreference = localPreference<FolderLayout>(
  'dustfril.folderLayout',
  (stored) => (stored === 'icons' ? 'icons' : 'list'),
);

export function visibleEntries<Entry extends FolderEntry>(
  entries: Entry[],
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
export function sortEntries<Entry extends FolderEntry>(
  entries: Entry[],
  sizes: FolderSizes,
  sort: FolderSort,
  t: Translate = english,
) {
  const value = (entry: FolderEntry) =>
    sort.column === 'size'
      ? entryBytes(entry, sizes)
      : sort.column === 'files'
        ? entryFiles(entry, sizes)
        : entry.modifiedMs;
  const byName = (left: FolderEntry, right: FolderEntry) =>
    left.name.localeCompare(right.name, undefined, { numeric: true, sensitivity: 'base' }) ||
    (left.path < right.path ? -1 : 1);
  const sign = sort.direction === 'asc' ? 1 : -1;

  return [...entries].sort((left, right) => {
    if (sort.column === 'name') {
      return sign * byName(left, right);
    }
    if (sort.column === 'kind') {
      return (
        sign * entryKindLabel(left, t).localeCompare(entryKindLabel(right, t), t.language) ||
        byName(left, right)
      );
    }
    const [a, b] = [value(left), value(right)];
    if (a === null || b === null) {
      return a === b ? byName(left, right) : a === null ? 1 : -1;
    }
    return sign * (a - b) || byName(left, right);
  });
}
