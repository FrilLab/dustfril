import { useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ColumnResizer } from '../../../components/ColumnResizer';
import { PutBackButton, PutBackContext } from '../../../components/PutBackButton/PutBackButton';
import { ReviewCleanupDialog } from '../../../components/ReviewCleanupDialog/ReviewCleanupDialog';
import { EmptyState } from '../../../components/EmptyState/EmptyState';
import {
  CloseIcon,
  FileArt,
  FolderArt,
  FolderIcon,
  HiddenIcon,
  RefreshIcon,
  SearchIcon,
  StopIcon,
  TrashIcon,
  VisibleIcon,
} from '../../../components/icons';
import { PathActions } from '../../../components/PathActions';
import { SortableHeader } from '../../../components/SortableHeader/SortableHeader';
import { Button } from '../../../components/ui/Button';
import { Hint, IconButton, Tooltip, useTooltip } from '../../../components/ui/IconButton';
import { KeptNotice } from '../components/KeptNotice';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatBytes, formatCount, formatDate, formatDateShort } from '../../../lib/format';
import { revealLabel } from '../../../lib/platform';
import { fileOpener, openFile } from '../../../lib/tauri';
import { gapNotice } from '../../../model/explorer';
import {
  defaultFolderWidths,
  entryBytes,
  entryFiles,
  entryFilesLabel,
  entryKindLabel,
  entryKindTitle,
  folderWidthsPreference,
  entrySizeLabel,
  minimumFolderWidths,
  parseFolderWidths,
  sortEntries,
  visibleEntries,
  type FolderSizeOf,
  type FolderSizes,
  type FolderSort,
  type FolderSortColumn,
  type ResizableFolderColumn,
} from '../../../model/folder';
import { showToast } from '../../../model/toast';
import type { FileOpener, FolderEntry, FolderTotal, FoundEntry } from '../../../types/folder';
import type { StorageFootprint } from '../../../types/workflow';
import { useMoveToTrash, type OnTrashed } from '../hooks/useMoveToTrash';
import { useFolderBrowser } from '../hooks/useFolderBrowser';
import type { FolderSubView } from '../../../model/categories';
import type { Explorations } from '../hooks/useExplorations';
import { useExploredSearch, useKnownEntries } from '../hooks/useExplored';

const ROW_LIMIT = 500;
const MB = 1000 ** 2;
const COLUMN_GAP = 20;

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
  /** A name another page asked to look for, taken over once. */
  initialSearch?: string;
  onSearchTaken?: () => void;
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
  initialSearch = '',
  onSearchTaken,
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
  const [text, setText] = useState(initialSearch);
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
  const running = searching ? reading !== null : browser.measuring;

  // A name typed for one folder would hide the contents of the next one.
  if (shownPath !== path) {
    setShownPath(path);
    if (view === 'folder') {
      setText('');
    }
    setLimit(ROW_LIMIT);
    setOpenError(null);
  }

  const listed: Array<FolderEntry | FoundEntry> | undefined = searching
    ? (search.entries ?? undefined)
    : listing?.entries;
  const entries = useMemo(
    () =>
      sortEntries(
        // Core has already compared the names of what it found.
        visibleEntries(listed ?? [], { showHidden, text: searching ? '' : text }),
        sizes,
        sort,
        t,
      ),
    [listed, searching, showHidden, text, sizes, sort, t],
  );
  /** What the bar under a row is a share of. */
  const whole = useMemo(() => {
    const bytes = (listed ?? []).map((entry) => entryBytes(entry, sizes) ?? 0);
    // Found folders can include each other, so they do not add up.
    return searching ? Math.max(0, ...bytes) : bytes.reduce((sum, size) => sum + size, 0);
  }, [listed, searching, sizes]);
  const widths = parseFolderWidths(folderWidthsPreference.use());
  // Lists of files alone have nothing to count.
  const showFiles = !searching || view === 'all' || view === 'artifacts';
  const columns: ResizableFolderColumn[] = [
    ...(showFiles ? (['files'] as const) : []),
    'size',
    'modified',
    'kind',
  ];
  const fixedWidths = columns.map((column) => widths[column]);
  const error = openError ?? (searching ? (readError ?? search.error) : browser.error);
  const trashing = trash.pending;
  const notice = searching && explored ? gapNotice(explored.exploration, t) : null;
  const status = statusLabel();
  useEffect(() => onStatus?.(status), [onStatus, status]);
  useEffect(() => () => onStatus?.(null), [onStatus]);
  // Runs once: the name is part of this page's own state from here on.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => onSearchTaken?.(), []);

  /** The item is in this list again, wherever it was put back from. */
  function followPutBack() {
    browser.refresh();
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

  async function openInApplication(entry: FolderEntry) {
    try {
      setOpenError(null);
      if ((await openFile(entry.path)) === 'revealed') {
        showToast(
          t('{name} could run a program when opened. It is shown in its folder instead.', {
            name: entry.name,
          }),
        );
      }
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
              placeholder={t(searching ? 'Search names' : 'Filter by name')}
              aria-label={t(searching ? 'Search names' : 'Filter by name')}
              spellCheck={false}
            />
          </label>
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
              onClick={searching ? explorations.stop : browser.stop}
            />
          ) : (
            <IconButton
              label={t('Refresh')}
              icon={<RefreshIcon />}
              onClick={() => {
                // What is known from before is no longer good enough.
                explorations.clear();
                browser.refresh();
              }}
            />
          )}
        </>,
      )}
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
      {!searching && listing?.unreadable ? (
        <div className="workspace-banner-wrap">
          <StatusBanner tone="warning">
            {t('{count} items could not be read.', { count: formatCount(listing.unreadable) })}
          </StatusBanner>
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
            searching || listed.length ? 'No items match the filter.' : 'This folder is empty.'
          }
        />
      ) : null}
      {entries.length ? (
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
                entry={entry}
                sizes={sizes}
                measuring={browser.measuring}
                showFiles={showFiles}
                busy={busy}
                location={
                  path === null ? entry.path : 'location' in entry ? entry.location : ''
                }
                tone={view === 'files' ? 'large' : undefined}
                share={whole ? (entryBytes(entry, sizes) ?? 0) / whole : 0}
                onOpen={() => void open(entry.path)}
                onOpenFile={() => void openInApplication(entry)}
                onReviewRelated={onReviewRelated}
                trashBlocked={busy || trashing !== null}
                // A saved workspace is more than one item in a list.
                onTrash={path === null ? undefined : () => void trash.move(entry)}
              />
            ))}
          </div>
          {entries.length > limit ? (
            <Button variant="ghost" size="sm" onClick={() => setLimit(limit + ROW_LIMIT)}>
              {t('Show {count} more', {
                count: formatCount(Math.min(ROW_LIMIT, entries.length - limit)),
              })}
            </Button>
          ) : null}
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

function FolderRow({
  entry,
  sizes,
  measuring,
  showFiles,
  busy,
  location,
  tone,
  share,
  onOpen,
  onOpenFile,
  onReviewRelated,
  trashBlocked,
  onTrash,
}: {
  entry: FolderEntry | FoundEntry;
  sizes: FolderSizes;
  measuring: boolean;
  showFiles: boolean;
  busy: boolean;
  /** Where the entry is, when that is not the open folder itself. */
  location: string;
  /** Color of a file that is neither an installer nor an archive. */
  tone?: 'large';
  /** Between 0 and 1. */
  share: number;
  onOpen: () => void;
  onOpenFile: () => void;
  onReviewRelated?: (path: string) => void;
  trashBlocked: boolean;
  onTrash?: () => void;
}) {
  const t = useTranslate();
  const canOpen = entry.kind === 'directory' && entry.unmeasured !== 'unavailable';
  const opensFile = entry.kind === 'file' && entry.unmeasured !== 'unavailable';
  const { label } = entry;
  const packed = label === 'installer' || label === 'archive';
  const name = (
    <>
      <strong>{entry.name}</strong>
      {location ? <small>{location}</small> : null}
    </>
  );

  return (
    <div className={`result-row folder-row${entry.hidden ? ' folder-row-hidden' : ''}`} role="row">
      <span className="folder-name" role="cell" title={opensFile ? undefined : entry.path}>
        {entry.kind === 'directory' ? (
          <FolderArt small tone={label === 'projectArtifact' ? 'artifact' : undefined} />
        ) : (
          <FileArt small tone={packed ? 'archive' : tone} />
        )}
        {canOpen ? (
          <button
            type="button"
            className="scope-open"
            disabled={busy}
            aria-label={t('Open {name}', { name: entry.name })}
            onClick={onOpen}
          >
            {name}
          </button>
        ) : opensFile ? (
          <FileName entry={entry} onOpen={onOpenFile}>
            {name}
          </FileName>
        ) : (
          <span className="scope-open">{name}</span>
        )}
        {entry.hidden ? <span className="visually-hidden">{t('Hidden')}</span> : null}
      </span>
      {showFiles ? (
        <span
          className={`result-files${entryFiles(entry, sizes) === null ? ' result-size-unknown' : ''}`}
          role="cell"
          title={entryFilesLabel(entry, sizes)}
        >
          {entryFilesLabel(entry, sizes)}
        </span>
      ) : null}
      <span
        className={`result-size${entryBytes(entry, sizes) === null ? ' result-size-unknown' : ''}`}
        role="cell"
      >
        {entrySizeLabel(entry, sizes, measuring, t)}
      </span>
      <span className="result-modified" role="cell" title={formatDate(entry.modifiedMs, t)}>
        {formatDateShort(entry.modifiedMs, t)}
      </span>
      <span className="result-kind" role="cell" title={entryKindTitle(entry, t)}>
        {entryKindLabel(entry, t)}
      </span>
      <span className="folder-actions" role="cell">
        <PathActions path={entry.path} onReviewRelated={onReviewRelated} disabled={busy}>
          {onTrash && (entry.kind === 'directory' || entry.kind === 'file') ? (
            <IconButton
              label={t('Move to Trash')}
              about={entry.path}
              icon={<TrashIcon />}
              disabled={trashBlocked}
              onClick={(event) => {
                // The second press of a double click could meet the next row.
                if (event.detail < 2) {
                  onTrash();
                }
              }}
            />
          ) : null}
        </PathActions>
      </span>
      <span className="folder-share" aria-hidden="true">
        <span style={{ width: `${Math.min(100, share * 100)}%` }} />
      </span>
    </div>
  );
}

/** Opens the file, and says on hover which application does that. */
function FileName({
  entry,
  onOpen,
  children,
}: {
  entry: FolderEntry;
  onOpen: () => void;
  children: ReactNode;
}) {
  const t = useTranslate();
  const ref = useRef<HTMLButtonElement>(null);
  const tooltip = useTooltip(ref);
  const [opener, setOpener] = useState<FileOpener | null>(null);
  useEffect(() => {
    if (!tooltip.open) {
      return;
    }
    let current = true;
    // Asked each time, since the application can be changed in between.
    fileOpener(entry.path).then(
      (answer) => current && setOpener(answer),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [tooltip.open, entry.path]);

  const action = !opener
    ? null
    : opener.runs
      ? `${t(revealLabel())} · ${t('Opening it could run a program')}`
      : opener.application
        ? t('Open with {application}', { application: opener.application })
        : t('Open with the default application');

  return (
    <>
      <button
        ref={ref}
        type="button"
        className="scope-open"
        aria-label={t('Open {name}', { name: entry.name })}
        aria-description={action ?? undefined}
        onPointerEnter={tooltip.showLater}
        onPointerLeave={tooltip.hide}
        onPointerDown={tooltip.hide}
        onFocus={(event) => event.currentTarget.matches(':focus-visible') && tooltip.show()}
        onBlur={tooltip.hide}
        onClick={(event) => {
          // A double click opens it once.
          if (event.detail < 2) {
            onOpen();
          }
        }}
      >
        {children}
      </button>
      {tooltip.open ? (
        <Tooltip
          trigger={ref}
          label={
            <>
              {action}
              <small>{entry.path}</small>
            </>
          }
        />
      ) : null}
    </>
  );
}
