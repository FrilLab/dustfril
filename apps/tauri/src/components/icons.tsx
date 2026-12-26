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

export function DependenciesIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="m12 3.75 7.5 4.25v8L12 20.25 4.5 16v-8L12 3.75Z" />
      <path d="M12 12 19.5 8M12 12 4.5 8M12 12v8.25" />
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

export function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon-sm" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M3 12h2M19 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  );
}

export function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon-sm" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M20 14.5A7.5 7.5 0 0 1 9.5 4a7.5 7.5 0 1 0 10.5 10.5Z" />
    </svg>
  );
}

export function MonitorIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="ui-icon-sm" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="11.5" rx="1.5" />
      <path d="M8.5 19.5h7M12 16v3.5" />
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
