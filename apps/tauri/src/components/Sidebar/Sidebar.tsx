import type { ReactNode } from 'react';
import wordmark from '../../assets/dustfril.svg';
import {
  CachesIcon,
  DependenciesIcon,
  HistoryIcon,
  MonitorIcon,
  MoonIcon,
  OverviewIcon,
  SearchIcon,
  SecurityIcon,
  SettingsIcon,
  SunIcon,
  WorkspaceIcon,
} from '../icons';
import { shortcutLabel } from '../../lib/platform';
import { IconButton } from '../ui/IconButton';
import type { CategoryConfig, SidebarCategory } from '../../model/categories';
import { useLanguage, type LanguagePreference } from '../../i18n/language';
import { useTheme, type ThemePreference } from '../../theme/theme';

export type SidebarEntry = CategoryConfig & {
  count: number | null;
};

type SidebarProps = {
  entries: SidebarEntry[];
  activeCategory: SidebarCategory;
  onCategoryChange: (category: SidebarCategory) => void;
  onOpenPalette: () => void;
  onOpenSettings: () => void;
};

const NAV_ICONS: Record<SidebarCategory, ReactNode> = {
  overview: <OverviewIcon />,
  workspace: <WorkspaceIcon />,
  explorer: <SearchIcon />,
  dependencies: <DependenciesIcon />,
  caches: <CachesIcon />,
  security: <SecurityIcon />,
  history: <HistoryIcon />,
};

const THEME_OPTIONS: ReadonlyArray<{
  value: ThemePreference;
  label: string;
  icon: ReactNode;
}> = [
  { value: 'light', label: 'Light', icon: <SunIcon /> },
  { value: 'dark', label: 'Dark', icon: <MoonIcon /> },
  { value: 'system', label: 'Auto', icon: <MonitorIcon /> },
];

export function Sidebar(props: SidebarProps) {
  const { theme, setTheme } = useTheme();
  const { t, preference, setPreference } = useLanguage();

  return (
    <aside className="app-sidebar">
      <div className="sidebar-brand" aria-label="DustFril">
        <img className="brand-wordmark" src={wordmark} alt="" aria-hidden="true" />
        <span className="brand-wordmark-compact" aria-hidden="true">
          <span className="brand-dust">D</span>
          <span className="brand-fril">F</span>
        </span>
      </div>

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

      <div className="sidebar-footer">
        <div className="sidebar-tools">
          <IconButton
            label={`${t('Go to or run')} (${shortcutLabel('K')})`}
            icon={<SearchIcon />}
            onClick={props.onOpenPalette}
          />
          <IconButton
            label={`${t('Settings')} (${shortcutLabel(',')})`}
            icon={<SettingsIcon />}
            onClick={props.onOpenSettings}
          />
        </div>
        <select
          className="language-select"
          aria-label={t('Language')}
          value={preference}
          onChange={(event) => setPreference(event.currentTarget.value as LanguagePreference)}
        >
          <option value="system">{t('System language')}</option>
          <option value="en">English</option>
          <option value="ko">한국어</option>
          <option value="ja">日本語</option>
        </select>
        <div className="theme-switcher" role="group" aria-label={t('Color theme')}>
          {THEME_OPTIONS.map((option) => {
            const active = theme === option.value;
            return (
              <button
                key={option.value}
                type="button"
                className={`theme-option${active ? ' theme-option-active' : ''}`}
                aria-pressed={active}
                aria-label={t(`${option.label} theme`)}
                title={t(`${option.label} theme`)}
                onClick={() => setTheme(option.value)}
              >
                {option.icon}
                <span className="theme-option-label">{t(option.label)}</span>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
