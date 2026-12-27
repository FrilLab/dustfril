import { useContext, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { ColumnResizer } from '../../../components/ColumnResizer';
import { PutBackButton, PutBackContext } from '../../../components/PutBackButton/PutBackButton';
import { ReviewCleanupDialog } from '../../../components/ReviewCleanupDialog/ReviewCleanupDialog';
import { EmptyState } from '../../../components/EmptyState/EmptyState';
import {
  CloseIcon,
  FolderIcon,
  HiddenIcon,
  IconViewIcon,
  ListViewIcon,
  RefreshIcon,
  SearchIcon,
  StopIcon,
  VisibleIcon,
} from '../../../components/icons';
import { openInApplication } from '../../../components/openInApplication';
import { SortableHeader } from '../../../components/SortableHeader/SortableHeader';
import { Button } from '../../../components/ui/Button';
import { Hint, IconButton } from '../../../components/ui/IconButton';
import { FolderRow, FolderTile } from '../components/FolderItems';
import { KeptNotice } from '../components/KeptNotice';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatBytes, formatCount } from '../../../lib/format';
import { gapNotice } from '../../../model/explorer';
import {
  defaultFolderWidths,
  entryBytes,
  folderLayoutPreference,
  folderWidthsPreference,
  minimumFolderWidths,
  parseFolderWidths,
  searchGaps,
  sortEntries,
  visibleEntries,
  type FolderSizeOf,
  type FolderSizes,
  type FolderSort,
  type FolderSortColumn,
  type ResizableFolderColumn,
} from '../../../model/folder';
import type { FolderEntry, FolderSearchTarget, FolderTotal, FoundEntry } from '../../../types/folder';
import type { StorageFootprint } from '../../../types/workflow';
import { useMoveToTrash, type OnTrashed } from '../hooks/useMoveToTrash';
import { useFolderBrowser } from '../hooks/useFolderBrowser';
import type { FolderSubView } from '../../../model/categories';
import type { Explorations } from '../hooks/useExplorations';
import { useExploredSearch, useKnownEntries } from '../hooks/useExplored';
import { useFolderSearch } from '../hooks/useFolderSearch';

const ROW_LIMIT = 500;
const MB = 1000 ** 2;
const COLUMN_GAP = 20;

/** Where a typed text is looked for. */
type Scope = 'here' | FolderSearchTarget;
const scopes: Array<{ id: Scope; label: string }> = [
  { id: 'here', label: 'This folder' },
  { id: 'names', label: 'Names in subfolders' },
  { id: 'contents', label: 'Text in files' },
];

const sortColumns: Array<{ id: FolderSortColumn; label: string }> = [
  { id: 'name', label: 'Name' },
  { id: 'files', label: 'File count' },
  { id: 'size', label: 'Size' },
  { id: 'modified', label: 'Modified' },
  { id: 'kind', label: 'Kind' },
];

type FolderBrowserProps = {
  /** The open folder, or null to list every saved workspace. */
  path: string | null;
  /** The folder itself, or the largest of everything inside. */
  view: FolderSubView;
  onViewChange: (view: FolderSubView) => void;
  explorations: Explorations;
  busy: boolean;
  /** Opens a folder in the path bar. Rejects when it cannot be opened. */
  onOpen: (path: string) => Promise<void>;
  /** Opens the review of related files for a listed item. */
  onReviewRelated?: (path: string) => void;
  /** Says when an item starts and stops being moved to the Trash. */
  onTrashRunning: (running: boolean) => void;
  onTrashed: OnTrashed;
  /** Places the controls of the list, for example beside the tabs. */
  toolbar?: (controls: ReactNode) => ReactNode;
  /** Hands over the size of the whole folder once it is measured. */
  onMeasured?: (
    folder: string | null,
    total: FolderTotal,
    listed: ReadonlyMap<string, StorageFootprint>,
  ) => void;
  /** How much is listed, for the status bar. Null once the list is gone. */
  onStatus?: (status: string | null) => void;
};

/**
 * Contents of the open folder, or the largest items in it. Nothing is selected
 * here, and only one item at a time can go to the Trash.
 */
export function FolderBrowser({
  path,
  view,
  onViewChange,
  explorations,
  busy,
  onOpen,
  onReviewRelated,
  onTrashRunning,
  onTrashed,
  toolbar = (controls) => controls,
  onMeasured,
  onStatus,
}: FolderBrowserProps) {
  const t = useTranslate();
  // The list of saved workspaces has no single folder to look through.
  const searching = path !== null && view !== 'folder';
  // A search reads the same folder on its own.
  const browser = useFolderBrowser(path, !searching);
  const { listing, total } = browser;
  useEffect(() => {
    if (total && !total.cancelled) {
      onMeasured?.(total.folder, total, browser.sizes);
    }
  }, [total]);
  const onPutBack = useContext(PutBackContext);
  const trash = useMoveToTrash(path, onTrashRunning, (result, gone) => {
    if (gone) {
      browser.drop(gone);
      inside.drop(gone.path);
      explorations.drop(gone);
    } else if (!result) {
      explorations.clear();
      browser.refresh();
    }
    onTrashed(result, gone);
  });
  const [minimumMb, setMinimumMb] = useState(0);
  const [unchangedForDays, setUnchangedForDays] = useState(0);
  const [showHidden, setShowHidden] = useState(true);
  const [text, setText] = useState('');
  const [scope, setScope] = useState<Scope>('here');
  const canSearchInside = path !== null && view === 'folder';
  const inside = useFolderSearch(path, canSearchInside && scope !== 'here' ? scope : null, text);
  /** The list holds what was found below the folder. */
  const searchesInside = canSearchInside && scope !== 'here' && text.trim() !== '';
  const layout = folderLayoutPreference.use();
  // A line of a file needs the width of the list.
  const tiles = layout === 'icons' && !(searchesInside && scope === 'contents');
  const [sort, setSort] = useState<FolderSort>({ column: 'size', direction: 'desc' });
  const [limit, setLimit] = useState(ROW_LIMIT);
  const [openError, setOpenError] = useState<string | null>(null);
  const [shownPath, setShownPath] = useState(path);

  const explored = explorations.of(path);
  const reading = explorations.reading?.folder === path ? explorations.reading : null;
  const readError =
    explorations.failure?.folder === path ? explorations.failure.message : null;
  const wanted = searching && !explored && !reading && readError === null;
  useEffect(() => {
    if (wanted) {
      explorations.start(path);
    }
    // `explorations` changes on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, path]);
  const search = useExploredSearch(
    searching ? explored : null,
    searching
      ? {
          filter: view,
          text,
          minimumBytes: minimumMb * MB,
          unchangedForDays: unchangedForDays || null,
        }
      : null,
  );
  const known = useKnownEntries(path, explorations.covering(path));
  /** Measured sizes. Until one arrives, the size from an earlier reading. */
  const sizes = useMemo<FolderSizes>(() => {
    const merged = new Map<string, FolderSizeOf>();
    for (const { path: folder, sizeBytes, files } of known.values()) {
      if (sizeBytes !== null && files !== null) {
        merged.set(folder, { logicalBytes: sizeBytes, files, partial: false });
      }
    }
    browser.sizes.forEach((size, folder) => merged.set(folder, size));
    return merged;
  }, [known, browser.sizes]);
  const running = searchesInside
    ? inside.running
    : searching
      ? reading !== null
      : browser.measuring;

  // A name typed for one folder would hide the contents of the next one.
  if (shownPath !== path) {
    setShownPath(path);
    if (view === 'folder') {
      setText('');
      setScope('here');
    }
    setLimit(ROW_LIMIT);
    setOpenError(null);
  }

  const listed: Array<FolderEntry | FoundEntry> | undefined = searchesInside
    ? (inside.entries ?? undefined)
    : searching
      ? (search.entries ?? undefined)
      : listing?.entries;
  const entries = useMemo(
    () =>
      sortEntries(
        // Core has already compared the names of what it found.
        visibleEntries(listed ?? [], { showHidden, text: searching || searchesInside ? '' : text }),
        sizes,
        sort,
        t,
      ),
    [listed, searching, searchesInside, showHidden, text, sizes, sort, t],
  );
  /** What the bar under a row is a share of. */
  const whole = useMemo(() => {
    const bytes = (listed ?? []).map((entry) => entryBytes(entry, sizes) ?? 0);
    // Found folders can include each other, so they do not add up.
    return searching ? Math.max(0, ...bytes) : bytes.reduce((sum, size) => sum + size, 0);
  }, [listed, searching, sizes]);
  const widths = parseFolderWidths(folderWidthsPreference.use());
  // Lists of files alone have nothing to count.
  const showFiles = !searchesInside && (!searching || view === 'all' || view === 'artifacts');
  const columns: ResizableFolderColumn[] = [
    ...(showFiles ? (['files'] as const) : []),
    'size',
    'modified',
    'kind',
  ];
  const fixedWidths = columns.map((column) => widths[column]);
  const error =
    openError ??
    (searchesInside ? inside.error : searching ? (readError ?? search.error) : browser.error);
  const trashing = trash.pending;
  const notice = searching && explored ? gapNotice(explored.exploration, t) : null;
  const searchLabel = t(
    searching ? 'Search names' : canSearchInside ? 'Find in this folder' : 'Filter by name',
  );
  const status = statusLabel();
  useEffect(() => onStatus?.(status), [onStatus, status]);
  useEffect(() => () => onStatus?.(null), [onStatus]);

  /** The item is in this list again, wherever it was put back from. */
  function followPutBack() {
    browser.refresh();
    inside.again();
    onPutBack();
  }

  async function open(folder: string) {
    try {
      setOpenError(null);
      onViewChange('folder');
      await onOpen(folder);
    } catch (invokeError) {
      onViewChange(view);
      setOpenError(String(invokeError));
    }
  }

  async function openListed(entry: FolderEntry) {
    try {
      setOpenError(null);
      await openInApplication(entry.path, t);
    } catch (invokeError) {
      setOpenError(String(invokeError));
    }
  }

  function handleSort(column: FolderSortColumn) {
    setSort((current) => ({
      column,
      direction:
        current.column === column
          ? current.direction === 'asc'
            ? 'desc'
            : 'asc'
          : column === 'name' || column === 'kind'
            ? 'asc'
            : 'desc',
    }));
  }

  const resize = (column: ResizableFolderColumn, width: number) =>
    folderWidthsPreference.set(JSON.stringify({ ...widths, [column]: width }));
  const resizer = (label: string, column: ResizableFolderColumn) => (
    <ColumnResizer
      label={label}
      width={widths[column]}
      minimum={minimumFolderWidths[column]}
      onChange={(width) => resize(column, width)}
      onReset={() => resize(column, defaultFolderWidths[column])}
    />
  );

  const header = (label: string, column: FolderSortColumn) => (
    <SortableHeader
      label={label}
      align={column === 'size' || column === 'files' ? 'right' : 'left'}
      active={sort.column === column}
      direction={sort.direction}
      onSort={() => handleSort(column)}
      resizer={column === 'name' ? null : resizer(label, column)}
    />
  );

  const itemProps = (entry: FolderEntry | FoundEntry) => ({
    entry,
    sizes,
    measuring: browser.measuring && !searchesInside,
    busy,
    location: path === null ? entry.path : 'location' in entry ? entry.location : '',
    tone: view === 'files' ? ('large' as const) : undefined,
    onOpen: () => void open(entry.path),
    onOpenFile: () => void openListed(entry),
    onReviewRelated,
    trashBlocked: busy || trashing !== null,
    // A saved workspace is more than one item in a list.
    onTrash: path === null ? undefined : () => void trash.move(entry),
  });
  const more =
    entries.length > limit ? (
      <Button variant="ghost" size="sm" onClick={() => setLimit(limit + ROW_LIMIT)}>
        {t('Show {count} more', {
          count: formatCount(Math.min(ROW_LIMIT, entries.length - limit)),
        })}
      </Button>
    ) : null;

  return (
    <>
      {toolbar(
        <>
          <label className="workspace-search">
            <SearchIcon />
            <input
              value={text}
              onChange={(event) => setText(event.currentTarget.value)}
              data-view-search
              placeholder={searchLabel}
              aria-label={searchLabel}
              spellCheck={false}
            />
          </label>
          {tiles ? (
            <select
              className="folder-sort"
              aria-label={t('Sort by')}
              value={sort.column}
              onChange={(event) => handleSort(event.currentTarget.value as FolderSortColumn)}
            >
              {sortColumns
                .filter(({ id }) => id !== 'files' || showFiles)
                .map(({ id, label }) => (
                  <option key={id} value={id}>
                    {t(label)}
                  </option>
                ))}
            </select>
          ) : null}
          <IconButton
            label={t(layout === 'icons' ? 'View as list' : 'View as icons')}
            icon={layout === 'icons' ? <ListViewIcon /> : <IconViewIcon />}
            onClick={() => folderLayoutPreference.set(layout === 'icons' ? 'list' : 'icons')}
          />
          <IconButton
            label={t('Show hidden items')}
            icon={showHidden ? <VisibleIcon /> : <HiddenIcon />}
            aria-pressed={showHidden}
            onClick={() => setShowHidden(!showHidden)}
          />
          {running ? (
            <IconButton
              label={t('Stop')}
              icon={<StopIcon />}
              disabled={searching && reading?.stopping}
              onClick={searchesInside ? inside.stop : searching ? explorations.stop : browser.stop}
            />
          ) : (
            <IconButton
              label={t('Refresh')}
              icon={<RefreshIcon />}
              onClick={() => {
                if (searchesInside) {
                  inside.again();
                  return;
                }
                // What is known from before is no longer good enough.
                explorations.clear();
                browser.refresh();
              }}
            />
          )}
        </>,
      )}
      {canSearchInside && text.trim() ? (
        <div className="workspace-toolbar">
          <div className="workspace-filters" role="group" aria-label={t('Where to look')}>
            {scopes.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                className={`filter-pill${id === scope ? ' filter-pill-active' : ''}`}
                aria-pressed={id === scope}
                onClick={() => setScope(id)}
              >
                {t(label)}
              </button>
            ))}
          </div>
          {searchesInside ? (
            <span className="muted-copy">
              {t('Generated folders such as node_modules, and .git, are not searched.')}{' '}
              {inside.result ? searchGaps(inside.result, t) : null}
            </span>
          ) : null}
        </div>
      ) : null}
      {searching ? (
        <div className="workspace-toolbar">
          <div className="workspace-toolbar-right">
            <label className="cleanup-age-control">
              <span>{t('Size')}</span>
              <select
                aria-label={t('Minimum size')}
                value={minimumMb}
                onChange={(event) => setMinimumMb(Number(event.currentTarget.value))}
              >
                <option value={0}>{t('Any')}</option>
                <option value={100}>{t('{size} or more', { size: '100 MB' })}</option>
                <option value={1000}>{t('{size} or more', { size: '1 GB' })}</option>
              </select>
            </label>
            <label className="cleanup-age-control">
              <span>{t('Unchanged')}</span>
              <select
                aria-label={t('Unchanged for')}
                value={unchangedForDays}
                onChange={(event) => setUnchangedForDays(Number(event.currentTarget.value))}
              >
                <option value={0}>{t('Any time')}</option>
                <option value={90}>{t('{count} days', { count: 90 })}</option>
                <option value={365}>{t('1 year')}</option>
              </select>
            </label>
            <Hint
              text={
                view === 'artifacts'
                  ? t(
                      'Folders inside the open folder that a project can create again. Analyze Workspace shows which of them can be removed.',
                    )
                  : t(
                      'Looks through everything inside the open folder and lists up to {count} of the largest items. Size and age are hints, not reasons to delete.',
                      { count: 200 },
                    )
              }
            />
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="workspace-banner-wrap">
          <StatusBanner tone="danger" role="alert">
            {translateMessage(t, error)}
          </StatusBanner>
        </div>
      ) : null}
      {trash.error ? (
        <div className="workspace-banner-wrap">
          <StatusBanner tone="danger" role="alert">
            {trash.error.name === null
              ? translateMessage(t, trash.error.reason)
              : t('{name} was not moved: {reason}', {
                  name: trash.error.name,
                  reason: translateMessage(t, trash.error.reason),
                })}
          </StatusBanner>
        </div>
      ) : null}
      {trash.kept ? (
        <div className="workspace-banner-wrap">
          <KeptNotice {...trash.kept} onClose={trash.dismiss} />
        </div>
      ) : null}
      {notice ? (
        <div className="workspace-banner-wrap">
          <StatusBanner tone="warning" role="status">
            {notice}
          </StatusBanner>
        </div>
      ) : null}
      {searchesInside && (inside.result?.limited || inside.result?.cancelled) ? (
        <div className="workspace-banner-wrap">
          <StatusBanner tone="warning" role="status">
            {t(
              inside.result.limited
                ? 'Only the first {count} matches are listed. A longer text finds fewer.'
                : 'The search was stopped. There can be more matches.',
              { count: formatCount(inside.result.matches.length) },
            )}
          </StatusBanner>
        </div>
      ) : null}
      {!searching && !searchesInside && listing?.unreadable ? (
        <div className="workspace-banner-wrap">
          <StatusBanner tone="warning">
            {t('{count} items could not be read.', { count: formatCount(listing.unreadable) })}
          </StatusBanner>
        </div>
      ) : null}

      {searchesInside && !listed && !error ? (
        <div className="empty-state" role="status">
          <div className="empty-state-icon">
            <SearchIcon />
          </div>
          <p>{t('Searching…')}</p>
        </div>
      ) : null}
      {searching && !listed && !error ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <SearchIcon />
          </div>
          <p>{t('Reading the folder…')}</p>
          <small className="reading-place">{reading?.progress?.current}</small>
        </div>
      ) : null}
      {listed && !entries.length ? (
        <EmptyState
          icon={<FolderIcon />}
          message={
            searchesInside
              ? inside.result?.cancelled
                ? 'Nothing was found before the search was stopped.'
                : 'Nothing was found.'
              : searching || listed.length
                ? 'No items match the filter.'
                : 'This folder is empty.'
          }
        />
      ) : null}
      {entries.length && tiles ? (
        <div className="folder-tiles">
          <div role="list" aria-label={t('Folder contents')}>
            {entries.slice(0, limit).map((entry) => (
              <FolderTile key={entry.path} {...itemProps(entry)} />
            ))}
          </div>
          {more}
        </div>
      ) : null}
      {entries.length && !tiles ? (
        <div
          className="workspace-table"
          role="table"
          aria-label={t('Folder contents')}
          style={
            {
              '--fixed-columns': fixedWidths.map((width) => `${width}px`).join(' '),
              '--fixed-width': `${fixedWidths.reduce((sum, width) => sum + width + COLUMN_GAP, 0)}px`,
              '--column-gap': `${COLUMN_GAP}px`,
            } as CSSProperties
          }
        >
          <div className="result-row result-row-header folder-row" role="row">
            {header('Name', 'name')}
            {showFiles ? header('File count', 'files') : null}
            {header('Size', 'size')}
            {header('Modified', 'modified')}
            {header('Kind', 'kind')}
          </div>
          <div className="workspace-table-body">
            {entries.slice(0, limit).map((entry) => (
              <FolderRow
                key={entry.path}
                {...itemProps(entry)}
                showFiles={showFiles}
                share={whole && !searchesInside ? (entryBytes(entry, sizes) ?? 0) / whole : 0}
                searched={text}
              />
            ))}
          </div>
          {more}
        </div>
      ) : null}
      {/* Below the list, so that no row moves under the pointer. */}
      {trashing ? (
        <div className="trash-bar" role="status">
          <span>
            {t(trashing.moving ? 'Moving {name} to the Trash…' : 'Checking {name}…', {
              name: trashing.name,
            })}
          </span>
          {trashing.moving ? null : (
            <Button variant="secondary" size="xs" onClick={trash.stop}>
              {t('Cancel')}
            </Button>
          )}
        </div>
      ) : trash.moved ? (
        <div className="trash-bar" role="status">
          <span>
            {t('{name} is in the Trash. Emptying the Trash frees {size}.', {
              name: trash.moved.name,
              size: formatBytes(trash.moved.bytes),
            })}
          </span>
          {trash.moved.putBack ? (
            <PutBackContext.Provider value={followPutBack}>
              <PutBackButton key={trash.moved.path} {...trash.moved.putBack} path={trash.moved.path} />
            </PutBackContext.Provider>
          ) : null}
          <IconButton label={t('Close')} icon={<CloseIcon />} onClick={trash.dismiss} />
        </div>
      ) : null}
      {trash.request ? (
        <PutBackContext.Provider value={followPutBack}>
          <ReviewCleanupDialog
            request={trash.request}
            onClose={trash.closeDialog}
            onRunningChange={onTrashRunning}
            onFinished={trash.finish}
          />
        </PutBackContext.Provider>
      ) : null}
    </>
  );

  function statusLabel() {
    if (searchesInside) {
      return listed
        ? t('{count} found', { count: formatCount(entries.length) })
        : t(error ? 'Unavailable' : 'Searching…');
    }
    if (searching && reading?.progress) {
      const { files, logicalBytes } = reading.progress;
      return `${t('{count} files', { count: formatCount(files) })} · ${formatBytes(logicalBytes)}`;
    }
    return listed
      ? `${t('{count} items', { count: formatCount(entries.length) })} · ${totalLabel()}`
      : t(error ? 'Unavailable' : 'Reading the folder…');
  }

  /** The total covers the whole folder, whatever the filter shows. */
  function totalLabel() {
    if (running) {
      return t('Measuring…');
    }
    const found = searching ? explored?.exploration : null;
    const gone = explored?.gone ?? [];
    const footprint = found
      ? {
          logicalBytes: gone.reduce((left, { bytes }) => left - bytes, found.root.logicalBytes),
          files: gone.reduce((left, { files }) => left - files, found.root.files),
          partial: found.cancelled || found.gaps.unreadable > 0,
        }
      : total && !total.cancelled
        ? total.footprint
        : null;
    if (!footprint || (footprint.partial && !footprint.logicalBytes)) {
      return t('Total size not measured');
    }
    const size = formatBytes(footprint.logicalBytes);
    return [
      t('{count} files', { count: formatCount(footprint.files) }),
      t(footprint.partial ? '{size} or more in total' : '{size} in total', { size }),
      found?.cancelled ? t('Partial result') : null,
    ]
      .filter(Boolean)
      .join(' · ');
  }
}
