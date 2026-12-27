import { useEffect, useId, useState, type ReactNode } from 'react';
import { DocumentIcon, SettingsIcon, TrashIcon } from '../../../components/icons';
import { ExportReport } from '../../../components/ExportReport';
import { Hint } from '../../../components/ui/IconButton';
import { useLanguage, type LanguagePreference } from '../../../i18n/language';
import { loadDiagnostics } from '../../../lib/tauri';
import { cleanupModePreference } from '../../../model/cleanupMode';
import { searchEnginePreference, searchEngines, type SearchEngine } from '../../../model/webSearch';
import { useTheme, type ThemePreference } from '../../../theme/theme';
import type { DeleteMode } from '../../../types/workflow';
import type { PreferenceChange, Preferences } from '../../../types/workspaces';

/** The command line accepts any number of days, so that one is listed as well. */
function historyDays(chosen?: number) {
  return [...new Set([30, 90, 365, ...(chosen ? [chosen] : [])])].sort((a, b) => a - b);
}

/** Choices that every page follows. Each one applies at once. */
export function SettingsView({
  preferences,
  onChange,
  children,
}: {
  preferences: Preferences;
  onChange: (change: PreferenceChange) => void;
  /** What is scanned, kept, and warned about. */
  children?: ReactNode;
}) {
  const { t, preference: language, setPreference: setLanguage } = useLanguage();
  const { theme, setTheme } = useTheme();
  const id = useId();
  const engine = searchEnginePreference.use();
  const mode = cleanupModePreference.use();
  const [diagnostics, setDiagnostics] = useState<unknown>(null);
  useEffect(() => {
    let current = true;
    loadDiagnostics()
      .then((found) => current && setDiagnostics(found))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, []);

  return (
    <div className="view-scroll settings-view">
      <h1 className="visually-hidden">{t('Settings')}</h1>

      <section className="settings-section" aria-labelledby={`${id}-general`}>
        <h2 id={`${id}-general`}>
          <SettingsIcon />
          {t('General')}
        </h2>
        <div className="settings-group">
          <div className="settings-row">
            <label htmlFor={`${id}-language`}>{t('Language')}</label>
            <select
              id={`${id}-language`}
              value={language}
              onChange={(event) => setLanguage(event.currentTarget.value as LanguagePreference)}
            >
              <option value="system">{t('System language')}</option>
              <option value="en">English</option>
              <option value="ko">한국어</option>
              <option value="ja">日本語</option>
            </select>
          </div>
          <div className="settings-row">
            <label htmlFor={`${id}-theme`}>{t('Color theme')}</label>
            <select
              id={`${id}-theme`}
              value={theme}
              onChange={(event) => setTheme(event.currentTarget.value as ThemePreference)}
            >
              <option value="system">{t('Auto')}</option>
              <option value="light">{t('Light')}</option>
              <option value="dark">{t('Dark')}</option>
            </select>
          </div>
          <div className="settings-row">
            <div className="title-with-hint">
              <label htmlFor={`${id}-engine`}>{t('Search engine')}</label>
              <Hint
                text={t('Used when you look something up. The words are always shown first.')}
              />
            </div>
            <select
              id={`${id}-engine`}
              value={engine}
              onChange={(event) =>
                searchEnginePreference.set(event.currentTarget.value as SearchEngine)
              }
            >
              {Object.entries(searchEngines).map(([key, { name }]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <section className="settings-section" aria-labelledby={`${id}-cleanup`}>
        <h2 id={`${id}-cleanup`}>
          <TrashIcon />
          {t('Cleanup')}
        </h2>
        <div className="settings-group">
          <div className="settings-row">
            <div className="title-with-hint">
              <label htmlFor={`${id}-mode`}>{t('Cleanup mode at first')}</label>
              <Hint
                text={t(
                  'A page keeps this until you change it there. Every cleanup is still confirmed.',
                )}
              />
            </div>
            <select
              id={`${id}-mode`}
              value={mode}
              onChange={(event) =>
                cleanupModePreference.set(event.currentTarget.value as DeleteMode)
              }
            >
              <option value="Trash">{t('Move to Trash')}</option>
              <option value="Permanent">{t('Delete permanently')}</option>
            </select>
          </div>
          <div className="settings-row">
            <label htmlFor={`${id}-history`}>{t('Keep activity for')}</label>
            <select
              id={`${id}-history`}
              value={preferences.historyDays ?? ''}
              onChange={(event) =>
                onChange({ type: 'keepHistory', days: Number(event.currentTarget.value) || null })
              }
            >
              <option value="">{t('No time limit')}</option>
              {historyDays(preferences.historyDays).map((days) => (
                <option key={days} value={days}>
                  {t('{count} days', { count: days })}
                </option>
              ))}
            </select>
            <p>
              {t(
                'The latest 500 activities are kept at most. DustFril can no longer put an item back after its activity is forgotten. The item itself stays in the Trash.',
              )}
            </p>
          </div>
        </div>
      </section>

      {children}

      <section className="settings-section" aria-labelledby={`${id}-report`}>
        <div className="settings-section-header">
          <h2 id={`${id}-report`}>
            <DocumentIcon />
            {t('Problem report')}
          </h2>
          <Hint
            text={t(
              'Saves the version, the system, and counts to a file. It holds no names or paths, and nothing is sent.',
            )}
          />
          {diagnostics ? (
            <ExportReport fileName="dustfril-diagnostics.json" report={diagnostics} plain />
          ) : null}
        </div>
      </section>
    </div>
  );
}
