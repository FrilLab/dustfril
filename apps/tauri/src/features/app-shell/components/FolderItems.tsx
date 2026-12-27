import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FileArt, FolderArt, TrashIcon } from '../../../components/icons';
import { PathActions } from '../../../components/PathActions';
import { IconButton, Tooltip, useTooltip } from '../../../components/ui/IconButton';
import { useTranslate } from '../../../i18n/language';
import { formatCount, formatDate, formatDateShort } from '../../../lib/format';
import { revealLabel } from '../../../lib/platform';
import { fileOpener } from '../../../lib/tauri';
import {
  entryBytes,
  entryFiles,
  entryFilesLabel,
  entryKindLabel,
  entryKindTitle,
  entrySizeLabel,
  matchParts,
  type FolderSizes,
} from '../../../model/folder';
import type { FileOpener, FolderEntry, FoundEntry, MatchedLine } from '../../../types/folder';

type FolderItemProps = {
  entry: FolderEntry | FoundEntry;
  sizes: FolderSizes;
  measuring: boolean;
  busy: boolean;
  /** Where the entry is, when that is not the open folder itself. */
  location: string;
  /** Color of a file that is neither an installer nor an archive. */
  tone?: 'large';
  onOpen: () => void;
  onOpenFile: () => void;
  onReviewRelated?: (path: string) => void;
  trashBlocked: boolean;
  onTrash?: () => void;
};

/** One line of the list, with its columns. */
export function FolderRow({
  showFiles,
  share,
  searched = '',
  ...item
}: FolderItemProps & {
  showFiles: boolean;
  /** Between 0 and 1. */
  share: number;
  /** The text that was looked for in files. */
  searched?: string;
}) {
  const t = useTranslate();
  const { entry, sizes, measuring, location } = item;

  return (
    <div className={`result-row folder-row${entry.hidden ? ' folder-row-hidden' : ''}`} role="row">
      <span className="folder-name" role="cell" title={opensFile(entry) ? undefined : entry.path}>
        <EntryArt {...item} small />
        <EntryName {...item} className="scope-open">
          <strong>{entry.name}</strong>
          {location ? <small>{location}</small> : null}
        </EntryName>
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
        <EntryActions {...item} />
      </span>
      {'line' in entry && entry.line ? <FoundLine line={entry.line} searched={searched} /> : null}
      <span className="folder-share" aria-hidden="true">
        <span style={{ width: `${Math.min(100, share * 100)}%` }} />
      </span>
    </div>
  );
}

/** One item of the icon view. */
export function FolderTile(item: FolderItemProps) {
  const t = useTranslate();
  const { entry, sizes, measuring, location } = item;
  return (
    <div
      className={`folder-tile${entry.hidden ? ' folder-row-hidden' : ''}`}
      role="listitem"
      title={opensFile(entry) ? undefined : entry.path}
    >
      <EntryName {...item} className="folder-tile-name">
        <EntryArt {...item} />
        <strong>{entry.name}</strong>
        {location ? <small className="folder-tile-place">{location}</small> : null}
      </EntryName>
      {entry.hidden ? <span className="visually-hidden">{t('Hidden')}</span> : null}
      <small>{entrySizeLabel(entry, sizes, measuring, t)}</small>
      <span className="folder-actions">
        <EntryActions {...item} />
      </span>
    </div>
  );
}

const opensFile = (entry: FolderEntry) =>
  entry.kind === 'file' && entry.unmeasured !== 'unavailable';

function EntryArt({ entry, tone, small }: Pick<FolderItemProps, 'entry' | 'tone'> & { small?: boolean }) {
  const { kind, label } = entry;
  const packed = label === 'installer' || label === 'archive';
  return kind === 'directory' ? (
    <FolderArt small={small} tone={label === 'projectArtifact' ? 'artifact' : undefined} />
  ) : (
    <FileArt small={small} tone={packed ? 'archive' : tone} />
  );
}

/** Opens the item, if it can be opened. */
function EntryName({
  entry,
  busy,
  onOpen,
  onOpenFile,
  className,
  children,
}: Pick<FolderItemProps, 'entry' | 'busy' | 'onOpen' | 'onOpenFile'> & {
  className: string;
  children: ReactNode;
}) {
  const t = useTranslate();
  if (entry.kind === 'directory' && entry.unmeasured !== 'unavailable') {
    return (
      <button
        type="button"
        className={className}
        disabled={busy}
        aria-label={t('Open {name}', { name: entry.name })}
        onClick={onOpen}
      >
        {children}
      </button>
    );
  }
  return opensFile(entry) ? (
    <FileName entry={entry} className={className} onOpen={onOpenFile}>
      {children}
    </FileName>
  ) : (
    <span className={className}>{children}</span>
  );
}

function EntryActions({
  entry,
  busy,
  onReviewRelated,
  trashBlocked,
  onTrash,
}: Pick<FolderItemProps, 'entry' | 'busy' | 'onReviewRelated' | 'trashBlocked' | 'onTrash'>) {
  const t = useTranslate();
  return (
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
  );
}

/** The first line with the searched text, and how many more there are. */
function FoundLine({ line, searched }: { line: MatchedLine; searched: string }) {
  const t = useTranslate();
  const [before, match, after] = matchParts(line.text, searched);
  return (
    <span className="found-line" role="cell">
      <span className="found-line-number">
        <span className="visually-hidden">{t('Line')} </span>
        {line.number}
      </span>
      <code>
        {before}
        {match ? <mark>{match}</mark> : null}
        {after}
      </code>
      {line.count > 1 ? (
        <small>{t('{count} more lines', { count: formatCount(line.count - 1) })}</small>
      ) : null}
    </span>
  );
}

/** Opens the file, and says on hover which application does that. */
function FileName({
  entry,
  className,
  onOpen,
  children,
}: {
  entry: FolderEntry;
  className: string;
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
        className={className}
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
