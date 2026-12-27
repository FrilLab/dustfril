type ItemIconKind = 'folder' | 'document' | 'warning' | 'safe';

export function ItemIcon(props: { kind: ItemIconKind; large?: boolean }) {
  const sizeClass = props.large ? 'item-icon-lg' : 'item-icon-sm';

  if (props.kind === 'document') {
    return (
      <span className={`item-icon ${sizeClass}`} aria-hidden="true">
        <DocumentIcon />
      </span>
    );
  }

  if (props.kind === 'warning') {
    return (
      <span className={`item-icon item-icon-warning ${sizeClass}`} aria-hidden="true">
        <WarningIcon />
      </span>
    );
  }

  if (props.kind === 'safe') {
    return (
      <span className={`item-icon ${sizeClass}`} aria-hidden="true">
        <CheckIcon />
      </span>
    );
  }

  return (
    <span className={`item-icon ${sizeClass}`} aria-hidden="true">
      <FolderIcon />
    </span>
  );
}

export function FolderIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M3.75 7.5a2.25 2.25 0 0 1 2.25-2.25h4.182a2.25 2.25 0 0 1 1.591.659l1.136 1.137a2.25 2.25 0 0 0 1.591.659H18a2.25 2.25 0 0 1 2.25 2.25v6A2.25 2.25 0 0 1 18 18.75H6A2.25 2.25 0 0 1 3.75 16.5v-9Z" />
    </svg>
  );
}

export function ChevronDownIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="m7 10 5 5 5-5" />
    </svg>
  );
}

export function DocumentIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M7.5 3.75h6.879a2.25 2.25 0 0 1 1.591.659l2.621 2.621a2.25 2.25 0 0 1 .659 1.591V18A2.25 2.25 0 0 1 17 20.25H7A2.25 2.25 0 0 1 4.75 18V6A2.25 2.25 0 0 1 7 3.75Z" />
      <path d="M15 3.75V7.5a.75.75 0 0 0 .75.75h3.75" />
    </svg>
  );
}

export function WarningIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="m12 4.5 8.25 14.25H3.75L12 4.5Z" />
      <path d="M12 9.5v4" />
      <path d="M12 16.25h.01" />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M5 12.5 9.5 17 19 7.5" />
    </svg>
  );
}

export function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="m20 20-4.2-4.2" />
      <circle cx="10.75" cy="10.75" r="6.25" />
    </svg>
  );
}

export function OverviewIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <rect x="3.75" y="4.25" width="7" height="7" rx="1.25" />
      <rect x="13.25" y="4.25" width="7" height="7" rx="1.25" />
      <rect x="3.75" y="13.25" width="7" height="6.5" rx="1.25" />
      <rect x="13.25" y="13.25" width="7" height="6.5" rx="1.25" />
    </svg>
  );
}

export function WorkspaceIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M3.75 7.5a2 2 0 0 1 2-2h4.1l1.5 1.5h6.9a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-12.5a2 2 0 0 1-2-2v-9Z" />
      <path d="M3.75 10.25h16.5" />
    </svg>
  );
}

export function CachesIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <ellipse cx="12" cy="6.5" rx="7.25" ry="2.75" />
      <path d="M4.75 6.5v5.5c0 1.52 3.25 2.75 7.25 2.75s7.25-1.23 7.25-2.75V6.5" />
      <path d="M4.75 12v5.5c0 1.52 3.25 2.75 7.25 2.75s7.25-1.23 7.25-2.75V12" />
    </svg>
  );
}

export function SecurityIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M12 3.75 5 6.5v5.25c0 4.25 2.9 7.45 7 8.5 4.1-1.05 7-4.25 7-8.5V6.5L12 3.75Z" />
    </svg>
  );
}

export function HistoryIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  );
}

export function RevealIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m6 14 1.45-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.55 6A2 2 0 0 1 18.45 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.93a2 2 0 0 1 1.66.9l.82 1.2a2 2 0 0 0 1.66.9H18a2 2 0 0 1 2 2v2" />
    </svg>
  );
}

export function CopyIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Z" />
      <path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2" />
    </svg>
  );
}

export function GlobeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z" />
      <path d="M3 12h18" />
      <path d="M12 3c2.5 2.6 3.8 5.7 3.8 9s-1.300 6.400-3.800 9c-2.500-2.600-3.800-5.700-3.800-9S9.500 5.600 12 3Z" />
    </svg>
  );
}

export function BookIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 7v13" />
      <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3Z" />
    </svg>
  );
}

export function EditIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4.5H6a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h11.5a2 2 0 0 0 2-2v-6" />
      <path d="M17.6 3.6a1.9 1.9 0 0 1 2.8 2.8L12.6 14l-3.6.9.9-3.6 7.7-7.7Z" />
    </svg>
  );
}

export function ExternalIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </svg>
  );
}

export function FilesIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 2H9a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V7Z" />
      <path d="M15 2v5h5" />
      <path d="M4 7.500v11.500a2 2 0 0 0 2 2h10" />
    </svg>
  );
}

export function RefreshIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 0 1 9-9 9.750 9.750 0 0 1 6.740 2.740L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-9 9 9.750 9.750 0 0 1-6.740-2.740L3 16" />
      <path d="M8 16H3v5" />
    </svg>
  );
}

export function UndoIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.500a5.500 5.500 0 0 1 0 11H11" />
    </svg>
  );
}

export function TerminalIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
      <path d="m7 9.5 3 2.75L7 15M12.5 15H17" />
    </svg>
  );
}

export function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

export function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 7h-9" />
      <path d="M14 17H5" />
      <path d="M17 14a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" />
      <path d="M7 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

export function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function UpIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 19V5M6 11l6-6 6 6" />
    </svg>
  );
}

export function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}

export function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4v11" />
      <path d="m7.5 10.500 4.500 4.500 4.500-4.500" />
      <path d="M4.500 19.500h15" />
    </svg>
  );
}

export function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 5.500v13l10.500-6.500Z" />
    </svg>
  );
}

export function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M8.500 6.500v11M15.500 6.500v11" />
    </svg>
  );
}

/** Several checks, one after another. */
export function CheckListIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m3.500 6.500 1.500 1.500 3-3" />
      <path d="m3.500 16.500 1.500 1.500 3-3" />
      <path d="M12 7h8.500M12 17h8.500" />
    </svg>
  );
}

export function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}

export function IconViewIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z" />
    </svg>
  );
}

export function ListViewIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
      <path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01M9 6h10.5M9 12h10.5M9 18h10.5" />
    </svg>
  );
}

export function VisibleIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12s3.25-6 9-6 9 6 9 6-3.25 6-9 6-9-6-9-6Z" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}

export function QuestionIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8.25" />
      <path d="M9.75 9.75a2.25 2.25 0 1 1 3.4 1.94c-.7.42-1.15.86-1.15 1.56" />
      <path d="M12 16.25h.01" />
    </svg>
  );
}

export function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </svg>
  );
}

export function HiddenIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12s3.25-6 9-6 9 6 9 6-3.25 6-9 6-9-6-9-6Z" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M4.5 19.5 19.5 4.5" />
    </svg>
  );
}

export function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6.5 10a5.5 5.5 0 0 1 11 0c0 5 2 6 2 6.5h-15c0-.5 2-1.5 2-6.5Z" />
      <path d="M10 19.5a2.2 2.2 0 0 0 4 0" />
    </svg>
  );
}

type ArtProps = {
  /** Beside one line of text instead of above a name. */
  small?: boolean;
  /** Tells a kind apart at a glance. The kind is always written out as well. */
  tone?: 'artifact' | 'deep' | 'large' | 'archive';
};

const artClass = ({ small, tone }: ArtProps) =>
  ['item-art', small && 'item-art-sm', tone && `art-tone-${tone}`].filter(Boolean).join(' ');

/** Filled pictures of things on the disk, as a file manager shows them. */
export function FolderArt(props: ArtProps) {
  return (
    <svg viewBox="0 0 48 48" className={artClass(props)} aria-hidden="true">
      <path className="art-folder-back" d="M4 13a4 4 0 0 1 4-4h9.5a4 4 0 0 1 2.8 1.2l2.3 2.3a4 4 0 0 0 2.8 1.2H40a4 4 0 0 1 4 4V34H4V13Z" />
      <path className="art-folder-front" d="M4 19h40v17a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V19Z" />
    </svg>
  );
}

export function FileArt(props: ArtProps) {
  return (
    <svg viewBox="0 0 48 48" className={artClass(props)} aria-hidden="true">
      <path className="art-file" d="M13 4h15l11 11v25a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4Z" />
      <path className="art-file-fold" d="M28 4l11 11h-8a3 3 0 0 1-3-3V4Z" />
    </svg>
  );
}

/** A place for a folder that is not there yet. */
export function AddFolderArt() {
  return (
    <svg viewBox="0 0 48 48" className="item-art art-outline" aria-hidden="true">
      <path strokeDasharray="4 3" d="M5 13a3.5 3.5 0 0 1 3.5-3.5h9a4 4 0 0 1 2.8 1.2l2.3 2.3a4 4 0 0 0 2.8 1.2h14.1A3.5 3.5 0 0 1 43 17.7V35.5a3.5 3.5 0 0 1-3.5 3.5h-31A3.5 3.5 0 0 1 5 35.5V13Z" />
      <path d="M24 20.5v12M18 26.5h12" />
    </svg>
  );
}

export function DiskArt(props: ArtProps) {
  return (
    <svg viewBox="0 0 48 48" className={artClass(props)} aria-hidden="true">
      <path className="art-disk-top" d="M11.2 10h25.6a4 4 0 0 1 3.9 3L44 28H4l3.3-15a4 4 0 0 1 3.9-3Z" />
      <path className="art-disk-front" d="M4 27h40v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-8Z" />
      <circle className="art-disk-light" cx="37.5" cy="33" r="1.8" />
    </svg>
  );
}

export function CacheArt(props: ArtProps) {
  return (
    <svg viewBox="0 0 48 48" className={artClass(props)} aria-hidden="true">
      <path className="art-cache-side" d="M8 13v22c0 3.3 7.2 6 16 6s16-2.7 16-6V13H8Z" />
      <path className="art-cache-line" d="M8.75 21.7c1.4 2.7 7.6 4.8 15.25 4.8s13.85-2.1 15.25-4.8M8.75 29.2c1.4 2.7 7.6 4.8 15.25 4.8s13.85-2.1 15.25-4.8" />
      <ellipse className="art-cache-top" cx="24" cy="13" rx="16" ry="6" />
    </svg>
  );
}

/** The outline of an application that is gone, and a file it left. */
export function LeftoverArt(props: ArtProps) {
  return (
    <svg viewBox="0 0 48 48" className={artClass(props)} aria-hidden="true">
      <rect className="art-outline" strokeDasharray="4 3" x="6" y="7" width="32" height="32" rx="8" />
      <path className="art-file" d="M22 18h12l8 8v13a3 3 0 0 1-3 3H22a3 3 0 0 1-3-3V21a3 3 0 0 1 3-3Z" />
      <path className="art-file-fold" d="M34 18l8 8h-6a2 2 0 0 1-2-2v-6Z" />
    </svg>
  );
}
