import type { ReactNode } from 'react';
import wordmark from '../../assets/dustfril.svg';
import {
  CachesIcon,
  HistoryIcon,
  OverviewIcon,
  SearchIcon,
  SecurityIcon,
  SettingsIcon,
  WorkspaceIcon,
} from '../icons';
import type { CategoryConfig, SidebarCategory } from '../../model/categories';
import { useTranslate } from '../../i18n/language';
import { shortcutLabel } from '../../lib/platform';

export type SidebarEntry = CategoryConfig & {
  count: number | null;
};

type SidebarProps = {
  entries: SidebarEntry[];
  activeCategory: SidebarCategory;
  onCategoryChange: (category: SidebarCategory) => void;
  /** Looks for a page or an action by its name. */
  onOpenPalette: () => void;
};

const NAV_ICONS: Record<SidebarCategory, ReactNode> = {
  overview: <OverviewIcon />,
  workspace: <WorkspaceIcon />,
  caches: <CachesIcon />,
  security: <SecurityIcon />,
  history: <HistoryIcon />,
  settings: <SettingsIcon />,
};

export function Sidebar(props: SidebarProps) {
  const t = useTranslate();

  return (
    <aside className="app-sidebar">
      <div className="sidebar-brand" aria-label="DustFril">
        <img className="brand-wordmark" src={wordmark} alt="" aria-hidden="true" />
        <span className="brand-wordmark-compact" aria-hidden="true">
          <span className="brand-dust">D</span>
          <span className="brand-fril">F</span>
        </span>
      </div>

      <button
        type="button"
        className="sidebar-item sidebar-palette"
        title={`${t('Go to or run')} (${shortcutLabel('K')})`}
        onClick={props.onOpenPalette}
      >
        <SearchIcon />
        <span className="sidebar-item-label">{t('Go to or run')}</span>
        <kbd aria-hidden="true">{shortcutLabel('K')}</kbd>
      </button>

      <nav className="sidebar-nav" aria-label={t('Primary navigation')}>
        {props.entries.map((entry) => {
          const active = entry.key === props.activeCategory;
          return (
            <button
              key={entry.key}
              type="button"
              data-nav-id={entry.key}
              onClick={() => props.onCategoryChange(entry.key)}
              className={`sidebar-item${active ? ' sidebar-item-active' : ''}`}
              aria-current={active ? 'page' : undefined}
              title={t(entry.description)}
            >
              {NAV_ICONS[entry.key]}
              <span className="sidebar-item-label">{t(entry.title)}</span>
              {entry.count !== null ? (
                <span className="sidebar-count" aria-hidden="true">
                  {entry.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
