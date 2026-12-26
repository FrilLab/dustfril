import { useEffect, useId, useState } from 'react';
import { useLanguage, type LanguagePreference } from '../i18n/language';
import { translateMessage } from '../i18n/messages';
import { loadDiagnostics } from '../lib/tauri';
import { cleanupModePreference } from '../model/cleanupMode';
import { searchEnginePreference, searchEngines, type SearchEngine } from '../model/webSearch';
import { useTheme, type ThemePreference } from '../theme/theme';
import type { DeleteMode } from '../types/workflow';
import type { PreferenceChange, Preferences } from '../types/workspaces';
import { ExportReport } from './ExportReport';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import { StatusBanner } from './ui/StatusBanner';

/** The command line accepts any number of days, so that one is listed as well. */
function historyDays(chosen?: number) {
  return [...new Set([30, 90, 365, ...(chosen ? [chosen] : [])])].sort((a, b) => a - b);
}

/** Choices that every page follows. */
export function SettingsDialog({
  preferences,
  error,
  onChange,
  onClose,
}: {
  preferences: Preferences;
  error: string | null;
  onChange: (change: PreferenceChange) => void;
  onClose: () => void;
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
    <Dialog labelledBy={`${id}-title`} onClose={onClose}>
      <div className="dialog-header">
        <h2 id={`${id}-title`}>{t('Settings')}</h2>
      </div>
      <div className="settings-list">
        <label htmlFor={`${id}-language`}>{t('Language')}</label>
        <select
          id={`${id}-language`}
          data-autofocus
          value={language}
          onChange={(event) => setLanguage(event.currentTarget.value as LanguagePreference)}
        >
          <option value="system">{t('System language')}</option>
          <option value="en">English</option>
          <option value="ko">한국어</option>
          <option value="ja">日本語</option>
        </select>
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
        <label htmlFor={`${id}-mode`}>{t('Cleanup mode at first')}</label>
        <select
          id={`${id}-mode`}
          value={mode}
          onChange={(event) => cleanupModePreference.set(event.currentTarget.value as DeleteMode)}
        >
          <option value="Trash">{t('Move to Trash')}</option>
          <option value="Permanent">{t('Delete permanently')}</option>
        </select>
        <p className="muted-copy">
          {t('A page keeps this until you change it there. Every cleanup is still confirmed.')}
        </p>
        <label htmlFor={`${id}-engine`}>{t('Search engine')}</label>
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
        <p className="muted-copy">
          {t('Used when you look something up. The words are always shown first.')}
        </p>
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
        <p className="muted-copy">
          {t(
            'The latest 500 activities are kept at most. DustFril can no longer put an item back after its activity is forgotten. The item itself stays in the Trash.',
          )}
        </p>
        <span>{t('Problem report')}</span>
        {diagnostics ? (
          <ExportReport fileName="dustfril-diagnostics.json" report={diagnostics} plain />
        ) : (
          <span />
        )}
        <p className="muted-copy">
          {t(
            'Saves the version, the system, and counts to a file. It holds no names or paths, and nothing is sent.',
          )}
        </p>
      </div>
      {error ? (
        <StatusBanner tone="danger" role="alert">
          {translateMessage(t, error)}
        </StatusBanner>
      ) : null}
      <div className="dialog-actions">
        <Button variant="primary" size="sm" onClick={onClose}>
          {t('Done')}
        </Button>
      </div>
    </Dialog>
  );
}
