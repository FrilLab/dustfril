import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ja, ko } from './dictionaries';
import { resolveLanguage, translate, useLanguage } from './language';
import { LanguageProvider } from './LanguageProvider';

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

function Probe() {
  const { t, setPreference } = useLanguage();
  return <button onClick={() => setPreference('ko')}>{t('Move to Trash')}</button>;
}

describe('language', () => {
  beforeEach(() => {
    const stored = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
    });
  });

  it('has the same labels and values in every language', () => {
    expect(Object.keys(ja).sort()).toEqual(Object.keys(ko).sort());
    for (const dictionary of [ko, ja]) {
      for (const [english, translated] of Object.entries(dictionary)) {
        expect(placeholders(translated), english).toEqual(placeholders(english));
      }
    }
  });

  it('keeps moving to the Trash and deleting apart', () => {
    for (const dictionary of [ko, ja]) {
      expect(dictionary['Move to Trash']).not.toBe(dictionary['Delete permanently']);
      expect(dictionary['Moved to Trash']).not.toBe(dictionary.Deleted);
    }
  });

  it('follows the system and falls back to English', () => {
    expect(resolveLanguage('system', ['fr-FR', 'ko-KR', 'en-US'])).toBe('ko');
    expect(resolveLanguage('system', ['fr-FR'])).toBe('en');
    expect(resolveLanguage('ja', ['ko-KR'])).toBe('ja');
    expect(translate('ko', 'Not in the dictionary {size}', { size: 1 })).toBe(
      'Not in the dictionary 1',
    );
  });

  it('remembers the chosen language', () => {
    const { unmount } = render(<Probe />, { wrapper: LanguageProvider });
    fireEvent.click(screen.getByRole('button', { name: 'Move to Trash' }));
    expect(screen.getByRole('button', { name: '휴지통으로 이동' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('ko');
    unmount();
    render(<Probe />, { wrapper: LanguageProvider });
    expect(screen.getByRole('button', { name: '휴지통으로 이동' })).toBeInTheDocument();
  });
});
