import { useMemo, useState } from 'react';
import { EmptyState } from '../../../components/EmptyState/EmptyState';
import { FolderIcon, SearchIcon } from '../../../components/icons';
import { PathActions } from '../../../components/PathActions';
import { SortableHeader } from '../../../components/SortableHeader/SortableHeader';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatBytes, formatCount, formatDate } from '../../../lib/format';
import {
  entrySizeLabel,
  sortEntries,
  visibleEntries,
  type FolderSizes,
  type FolderSort,
  type FolderSortColumn,
} from '../../../model/folder';
import type { FolderEntry } from '../../../types/folder';
import { useFolderBrowser } from '../hooks/useFolderBrowser';

const ROW_LIMIT = 500;

type FolderBrowserProps = {
  /** The open folder, or null to list every saved workspace. */
  path: string | null;
  busy: boolean;
  /** Opens a folder in the path bar. Rejects when it cannot be opened. */
  onOpen: (path: string) => Promise<void>;
  /** Opens the review of related files for a listed item. */
  onReviewRelated?: (path: string) => void;
};

/** Contents of the open folder. It never selects or removes anything. */
export function FolderBrowser({ path, busy, onOpen, onReviewRelated }: FolderBrowserProps) {
  const t = useTranslate();
  const browser = useFolderBrowser(path);
  const { listing, sizes, total, measuring } = browser;
  const [showHidden, setShowHidden] = useState(true);
  const [text, setText] = useState('');
  const [sort, setSort] = useState<FolderSort>({ column: 'size', direction: 'desc' });
  const [limit, setLimit] = useState(ROW_LIMIT);
  const [openError, setOpenError] = useState<string | null>(null);
  const [shownPath, setShownPath] = useState(path);

  // A filter for one folder would hide the contents of the next one.
  if (shownPath !== path) {
    setShownPath(path);
    setText('');
    setLimit(ROW_LIMIT);
    setOpenError(null);
  }

  const entries = useMemo(
    () => sortEntries(visibleEntries(listing?.entries ?? [], { showHidden, text }), sizes, sort),
    [listing, showHidden, text, sizes, sort],
  );
  const parent = listing?.parent ?? null;
  const error = openError ?? browser.error;

  async function open(folder: string) {
    try {
      setOpenError(null);
      await onOpen(folder);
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
          : column === 'name'
            ? 'asc'
            : 'desc',
    }));
  }

  const header = (label: string, column: FolderSortColumn) => (
    <SortableHeader
      label={label}
      align={column === 'size' ? 'right' : 'left'}
      active={sort.column === column}
      direction={sort.direction}
      onSort={() => handleSort(column)}
    />
  );

  return (
    <>
      <div className="workspace-toolbar">
        <div className="workspace-filters">
          {path !== null ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy || parent === null}
              title={parent ?? undefined}
              onClick={() => parent && void open(parent)}
            >
              ↑ {t('Parent folder')}
            </Button>
          ) : null}
          <button
            type="button"
            className={`filter-pill${showHidden ? ' filter-pill-active' : ''}`}
            aria-pressed={showHidden}
            onClick={() => setShowHidden(!showHidden)}
          >
            {t('Show hidden items')}
          </button>
        </div>
        <div className="workspace-toolbar-right">
          <label className="workspace-search">
            <SearchIcon />
            <input
              value={text}
              onChange={(event) => setText(event.currentTarget.value)}
              placeholder={t('Filter by name')}
              aria-label={t('Filter by name')}
              spellCheck={false}
            />
          </label>
          {measuring ? (
            <Button variant="secondary" size="sm" onClick={browser.stop}>
              {t('Stop')}
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={browser.refresh}>
              {t('Refresh')}
            </Button>
          )}
        </div>
      </div>

      <div className="workspace-summary-strip" aria-live="polite">
        <span>
          {listing ? (
            <>
              <strong>{t('{count} items', { count: formatCount(entries.length) })}</strong> ·{' '}
              {totalLabel()}
            </>
          ) : (
            t(error ? 'Unavailable' : 'Reading the folder…')
          )}
        </span>
      </div>

      {error ? (
        <div className="workspace-banner-wrap">
          <StatusBanner tone="danger" role="alert">
            {translateMessage(t, error)}
          </StatusBanner>
        </div>
      ) : null}
      {listing?.unreadable ? (
        <div className="workspace-banner-wrap">
          <StatusBanner tone="warning">
            {t('{count} items could not be read.', { count: formatCount(listing.unreadable) })}
          </StatusBanner>
        </div>
      ) : null}

      {listing && !entries.length ? (
        <EmptyState
          icon={<FolderIcon />}
          message={listing.entries.length ? 'No items match the filter.' : 'This folder is empty.'}
        />
      ) : null}
      {entries.length ? (
        <div className="workspace-table" role="table" aria-label={t('Folder contents')}>
          <div className="result-row result-row-header folder-row" role="row">
            {header('Name', 'name')}
            {header('Size', 'size')}
            {header('Modified', 'modified')}
            <span aria-hidden="true" />
          </div>
          <div className="workspace-table-body">
            {entries.slice(0, limit).map((entry) => (
              <FolderRow
                key={entry.path}
                entry={entry}
                sizes={sizes}
                measuring={measuring}
                busy={busy}
                showPath={path === null}
                onOpen={() => void open(entry.path)}
                onReviewRelated={onReviewRelated}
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
    </>
  );

  /** The total covers the whole folder, whatever the filter shows. */
  function totalLabel() {
    if (measuring) {
      return t('Measuring…');
    }
    if (!total || total.cancelled) {
      return t('Total size not measured');
    }
    const size = formatBytes(total.footprint.logicalBytes);
    if (total.footprint.partial) {
      return total.footprint.logicalBytes
        ? t('{size} or more in total', { size })
        : t('Total size not measured');
    }
    return t('{size} in total', { size });
  }
}

function FolderRow({
  entry,
  sizes,
  measuring,
  busy,
  showPath,
  onOpen,
  onReviewRelated,
}: {
  entry: FolderEntry;
  sizes: FolderSizes;
  measuring: boolean;
  busy: boolean;
  showPath: boolean;
  onOpen: () => void;
  onReviewRelated?: (path: string) => void;
}) {
  const t = useTranslate();
  const canOpen = entry.kind === 'directory' && entry.unmeasured !== 'unavailable';
  const name = (
    <>
      <strong>
        {entry.name}
        {entry.kind === 'directory' ? '/' : ''}
      </strong>
      {showPath ? <small>{entry.path}</small> : null}
    </>
  );

  return (
    <div className={`result-row folder-row${entry.hidden ? ' folder-row-hidden' : ''}`} role="row">
      <span className="folder-name" role="cell" title={entry.path}>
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
        ) : (
          <span className="scope-open">{name}</span>
        )}
        {entry.hidden ? <Badge>{t('Hidden')}</Badge> : null}
        {entry.kind === 'symbolicLink' ? <Badge>{t('Link')}</Badge> : null}
      </span>
      <span className="result-size" role="cell">
        {entrySizeLabel(entry, sizes, measuring, t)}
      </span>
      <span className="result-modified" role="cell">
        {entry.modifiedMs === null ? t('Unknown') : formatDate(entry.modifiedMs)}
      </span>
      <span role="cell">
        <PathActions path={entry.path} onReviewRelated={onReviewRelated} disabled={busy} />
      </span>
    </div>
  );
}
