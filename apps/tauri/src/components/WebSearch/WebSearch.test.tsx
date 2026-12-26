import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageContext, translatorFor, type Language } from '../../i18n/language';
import { openWebPage } from '../../lib/tauri';
import { topicOf } from '../../model/documentation';
import { searchEnginePreference, type SearchSubject } from '../../model/webSearch';
import { reviewCandidate } from '../../test/review';
import { WebSearchButton, type WebSearchTopic } from './WebSearch';

vi.mock('../../lib/tauri', () => ({ openWebPage: vi.fn() }));

const cargo: SearchSubject = { text: 'Cargo registry', noun: 'cache' };

function view(topic: Partial<WebSearchTopic> = {}, language: Language = 'en') {
  return (
    <LanguageContext.Provider
      value={{
        preference: language,
        language,
        setPreference: () => undefined,
        t: translatorFor(language),
      }}
    >
      <WebSearchButton topic={{ name: 'Item', subject: cargo, ...topic }} />
    </LanguageContext.Provider>
  );
}

const openDialog = () => fireEvent.click(screen.getByRole('button', { name: /Item$/ }));
const query = () => screen.getByRole<HTMLInputElement>('textbox');

beforeEach(() => {
  vi.mocked(openWebPage).mockReset().mockResolvedValue(undefined);
  searchEnginePreference.set('duckduckgo');
});

describe('WebSearch', () => {
  it('sends nothing before the exact words were shown and confirmed', async () => {
    render(view());
    openDialog();
    expect(query()).toHaveValue('What is Cargo registry cache');
    expect(screen.getByText(/sends exactly these words to DuckDuckGo/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Is it safe to remove?' }));
    expect(query()).toHaveValue('Cargo registry cache safe to delete');
    expect(openWebPage).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Search in the browser' }));
    expect(openWebPage).toHaveBeenCalledExactlyOnceWith(
      'https://duckduckgo.com/?q=Cargo%20registry%20cache%20safe%20to%20delete&kl=us-en',
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it.each([
    ['ko', 'Cargo registry 캐시 무슨 파일인가요', 'kr-kr'],
    ['ja', 'Cargo registry キャッシュ とは', 'jp-jp'],
  ] as const)('follows the language of the app: %s', (language, words, region) => {
    render(view({}, language));
    openDialog();
    expect(query()).toHaveValue(words);
    fireEvent.submit(query());
    expect(openWebPage).toHaveBeenCalledWith(
      `https://duckduckgo.com/?q=${encodeURIComponent(words)}&kl=${region}`,
    );
  });

  it('keeps the words the user typed when the language changes', () => {
    const { rerender } = render(view());
    openDialog();
    fireEvent.change(query(), { target: { value: ' a&b=c #1 ' } });
    rerender(view({}, 'ko'));
    expect(query()).toHaveValue(' a&b=c #1 ');
    fireEvent.submit(query());
    expect(openWebPage).toHaveBeenCalledWith(
      'https://duckduckgo.com/?q=a%26b%3Dc%20%231&kl=kr-kr',
    );
  });

  it('uses the chosen search engine and remembers it', () => {
    render(view());
    openDialog();
    fireEvent.change(screen.getByRole('combobox', { name: 'Search engine' }), {
      target: { value: 'naver' },
    });
    expect(screen.getByText(/exactly these words to Naver/)).toBeInTheDocument();
    fireEvent.submit(query());
    expect(openWebPage).toHaveBeenCalledWith(
      'https://search.naver.com/search.naver?query=What%20is%20Cargo%20registry%20cache',
    );
    expect(localStorage.getItem('dustfril.searchEngine')).toBe('naver');
  });

  it('fills in nothing for a name that may be private, and warns about paths', () => {
    render(view({ subject: null }));
    openDialog();
    expect(query()).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Search in the browser' })).toBeDisabled();
    for (const text of ['/Users/me/x', '~/secret', 'me@example.com', 'ghp_0123456789012345678901234567']) {
      fireEvent.change(query(), { target: { value: `what is ${text}` } });
      expect(screen.getByText(/looks like a path/)).toBeInTheDocument();
    }
    fireEvent.change(query(), { target: { value: 'com.example.application macOS' } });
    expect(screen.queryByText(/looks like a path/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(openWebPage).not.toHaveBeenCalled();
  });

  it('offers official pages first and stays open when the browser fails', async () => {
    vi.mocked(openWebPage).mockRejectedValue(new Error('no browser'));
    render(view({ pages: [{ label: 'Official documentation', url: 'https://pnpm.io/' }] }));
    openDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Official documentation' }));
    expect(openWebPage).toHaveBeenCalledWith('https://pnpm.io/');
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be opened');
    fireEvent.submit(query());
    await waitFor(() => expect(openWebPage).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('gives the focus back and passes no key on to the row', () => {
    const onKeyDown = vi.fn();
    const onClick = vi.fn();
    render(
      <div onKeyDown={onKeyDown} onClick={onClick}>
        {view()}
      </div>,
    );
    const button = screen.getByRole('button', { name: /Item$/ });
    button.focus();
    openDialog();
    onClick.mockClear();
    expect(query()).toHaveFocus();
    fireEvent.keyDown(query(), { key: ' ' });
    fireEvent.click(query());
    expect(onKeyDown).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
    fireEvent.keyDown(query(), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button).toHaveFocus();
  });
});

describe('topicOf', () => {
  it('uses only names from the lists of DustFril', () => {
    const subject = (overrides: Parameters<typeof reviewCandidate>[0]) =>
      topicOf(reviewCandidate(overrides)).subject;
    expect(subject({ provider: 'developerCaches', owner: 'Cargo' })).toEqual(cargo);
    expect(
      subject({ provider: 'developerCaches', owner: 'Xcode', name: 'Simulators' }),
    ).toEqual({ text: 'Xcode CoreSimulator' });
    // A cache of a project is named after the project.
    expect(subject({ provider: 'developerCaches', owner: 'secret-project' })).toBeNull();
    expect(subject({ provider: 'applicationFiles', owner: 'Private App' })).toBeNull();
    expect(subject({ name: 'secret-output' })).toBeNull();
  });
});
