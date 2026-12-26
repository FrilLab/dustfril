import { createContext, useContext } from 'react';
import { ja, ko } from './dictionaries';

export type Language = 'en' | 'ko' | 'ja';
export type LanguagePreference = 'system' | Language;
export type Translate = {
  (text: string, values?: Record<string, string | number>): string;
  /** The language that dates and other values must match. */
  language: Language;
};

const dictionaries: Record<Language, Record<string, string>> = { en: {}, ko, ja };

export function parseLanguagePreference(value: unknown): LanguagePreference {
  return value === 'en' || value === 'ko' || value === 'ja' ? value : 'system';
}

/** The first system language DustFril has labels for. */
export function resolveLanguage(
  preference: LanguagePreference,
  systemLanguages: readonly string[],
): Language {
  if (preference !== 'system') {
    return preference;
  }
  for (const tag of systemLanguages) {
    const language = parseLanguagePreference(tag.toLowerCase().split('-')[0]);
    if (language !== 'system') {
      return language;
    }
  }
  return 'en';
}

export function translate(
  language: Language,
  text: string,
  values: Record<string, string | number> = {},
) {
  const dictionary = dictionaries[language];
  const template = Object.prototype.hasOwnProperty.call(dictionary, text) ? dictionary[text] : text;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => String(values[name] ?? match));
}

export function translatorFor(language: Language): Translate {
  return Object.assign(
    (text: string, values?: Record<string, string | number>) => translate(language, text, values),
    { language },
  );
}

export const english = translatorFor('en');

type LanguageContextValue = {
  preference: LanguagePreference;
  language: Language;
  setPreference: (next: LanguagePreference) => void;
  t: Translate;
};

export const LanguageContext = createContext<LanguageContextValue>({
  preference: 'system',
  language: 'en',
  setPreference: () => {},
  t: english,
});

export function useLanguage() {
  return useContext(LanguageContext);
}

export function useTranslate(): Translate {
  return useLanguage().t;
}

/** Labels a count. English needs both forms, other languages can share one. */
export function countLabel(t: Translate, count: number, one: string, many: string) {
  return t(count === 1 ? one : many, { count: count.toLocaleString('en-US') });
}
