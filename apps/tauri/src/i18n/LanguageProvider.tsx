import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  LanguageContext,
  parseLanguagePreference,
  resolveLanguage,
  translate,
  type LanguagePreference,
} from './language';

const STORAGE_KEY = 'dustfril.language';

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [preference, setStoredPreference] = useState<LanguagePreference>(() => {
    try {
      return parseLanguagePreference(localStorage.getItem(STORAGE_KEY));
    } catch {
      return 'system';
    }
  });
  const language = resolveLanguage(preference, navigator.languages);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const value = useMemo(
    () => ({
      preference,
      language,
      setPreference: (next: LanguagePreference) => {
        setStoredPreference(next);
        try {
          localStorage.setItem(STORAGE_KEY, next);
        } catch {
          // The choice still applies until the window closes.
        }
      },
      t: (text: string, values?: Record<string, string | number>) =>
        translate(language, text, values),
    }),
    [language, preference],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
