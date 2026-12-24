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
