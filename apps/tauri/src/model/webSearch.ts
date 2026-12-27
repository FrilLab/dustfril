import type { Language } from '../i18n/language';
import { localPreference } from '../lib/localPreference';

export type SearchEngine = 'duckduckgo' | 'google' | 'bing' | 'naver';

export const searchEngines: Record<SearchEngine, { name: string }> = {
  duckduckgo: { name: 'DuckDuckGo' },
  google: { name: 'Google' },
  bing: { name: 'Bing' },
  naver: { name: 'Naver' },
};

export const searchEnginePreference = localPreference<SearchEngine>(
  'dustfril.searchEngine',
  (stored) =>
    stored !== null && Object.prototype.hasOwnProperty.call(searchEngines, stored)
      ? (stored as SearchEngine)
      : 'duckduckgo',
);

/**
 * Public words only. A name goes in here when DustFril knows it from its own
 * lists, never because it was found on the disk. The one exception is the name
 * of an application that the user picked. The dialog shows it before it is sent.
 */
export type SearchSubject = { text: string; noun?: 'cache' };

export type SearchIntent =
  | 'whatIsIt'
  | 'safeToRemove'
  | 'howToClean'
  | 'afterRemoval'
  | 'remediation'
  | 'officialSite'
  | 'removeCompletely';

export const intentLabels: Record<SearchIntent, string> = {
  whatIsIt: 'What is this?',
  safeToRemove: 'Is it safe to remove?',
  howToClean: 'How to clean this?',
  afterRemoval: 'What happens after removing it?',
  remediation: 'How to fix the vulnerability?',
  officialSite: 'Where is its official website?',
  removeCompletely: 'How to remove it completely?',
};

const nouns: Record<Language, Record<NonNullable<SearchSubject['noun']>, string>> = {
  en: { cache: 'cache' },
  ko: { cache: '캐시' },
  ja: { cache: 'キャッシュ' },
};

/** What people type in each language, not a translation word by word. */
const templates: Record<Language, Record<SearchIntent, string>> = {
  en: {
    whatIsIt: 'What is {subject}',
    safeToRemove: '{subject} safe to delete',
    howToClean: '{subject} cleanup',
    afterRemoval: 'what happens after deleting {subject}',
    remediation: '{subject} vulnerability remediation',
    officialSite: '{subject} official website',
    removeCompletely: 'how to completely uninstall {subject}',
  },
  ko: {
    whatIsIt: '{subject} 무슨 파일인가요',
    safeToRemove: '{subject} 삭제해도 되나요',
    howToClean: '{subject} 정리 방법',
    afterRemoval: '{subject} 삭제 후 영향',
    remediation: '{subject} 보안 취약점 해결 방법',
    officialSite: '{subject} 공식 사이트',
    removeCompletely: '{subject} 완전 삭제 방법',
  },
  ja: {
    whatIsIt: '{subject} とは',
    safeToRemove: '{subject} 削除しても安全か',
    howToClean: '{subject} 削除方法',
    afterRemoval: '{subject} 削除 影響',
    remediation: '{subject} 脆弱性 対処方法',
    officialSite: '{subject} 公式サイト',
    removeCompletely: '{subject} 完全 アンインストール',
  },
};

export function suggestedQuery(
  subject: SearchSubject | null,
  intent: SearchIntent,
  language: Language,
) {
  if (!subject) {
    return '';
  }
  const words = [subject.text, subject.noun && nouns[language][subject.noun]];
  return templates[language][intent].replace('{subject}', words.filter(Boolean).join(' '));
}

/** Regions from DuckDuckGo's documented parameters. The others document none. */
const regions: Record<Language, string> = { en: 'us-en', ko: 'kr-kr', ja: 'jp-jp' };

export function searchUrl(query: string, engine: SearchEngine, language: Language) {
  const words = encodeURIComponent(query);
  switch (engine) {
    case 'google':
      return `https://www.google.com/search?q=${words}`;
    case 'bing':
      return `https://www.bing.com/search?q=${words}`;
    case 'naver':
      return `https://search.naver.com/search.naver?query=${words}`;
    default:
      return `https://duckduckgo.com/?q=${words}&kl=${regions[language]}`;
  }
}

/** Paths, addresses, and long tokens that a user may have pasted. */
export function looksPrivate(query: string) {
  return (
    /(^|\s)(~|\/[^\s/]+\/|[A-Za-z]:\\)/.test(query) ||
    /[^\s@]+@[^\s@]+\.[^\s@]+/.test(query) ||
    query.split(/\s+/).some((word) => /^[A-Za-z0-9_-]{28,}$/.test(word) && /\d/.test(word))
  );
}
