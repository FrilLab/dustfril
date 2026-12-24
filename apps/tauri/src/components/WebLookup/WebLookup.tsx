import { useId, useState, type FormEvent } from 'react';
import { useTranslate } from '../../i18n/language';
import { openWebPage } from '../../lib/tauri';
import { searchUrl } from '../../model/documentation';
import { Button } from '../ui/Button';

type WebLookupProps = {
  /** Item the search is about. It is only read out, never sent. */
  name: string;
  /** Suggested words. The user can change them before anything is sent. */
  words: string;
};

/** A web search in the browser, after the user saw and confirmed its words. */
export function WebLookup({ name, words }: WebLookupProps) {
  const t = useTranslate();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(words);
  const [failed, setFailed] = useState(false);
  const trimmed = query.trim();

  async function search(event: FormEvent) {
    event.preventDefault();
    if (!trimmed) {
      return;
    }
    try {
      setFailed(false);
      await openWebPage(searchUrl({ query: trimmed }));
    } catch {
      setFailed(true);
    }
  }

  if (!open) {
    return (
      <span className="path-actions">
        <Button
          variant="ghost"
          size="xs"
          aria-label={`${t('Look it up on the web…')} ${name}`}
          onClick={() => {
            setQuery(words);
            setOpen(true);
          }}
        >
          {t('Look it up on the web…')}
        </Button>
      </span>
    );
  }

  return (
    <form className="web-lookup" onSubmit={(event) => void search(event)}>
      <label htmlFor={id}>{t('Search words')}</label>
      <div className="web-lookup-row">
        <input
          id={id}
          value={query}
          autoFocus
          spellCheck={false}
          maxLength={200}
          aria-describedby={`${id}-note`}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
        <Button type="submit" variant="secondary" size="sm" disabled={!trimmed}>
          {t('Search in the browser')}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
          {t('Cancel')}
        </Button>
      </div>
      <p className="muted-copy" id={`${id}-note`}>
        {t(
          'Your browser sends only these words to DuckDuckGo. Remove anything personal first. Results can be wrong, so check who wrote them.',
        )}
      </p>
      {failed ? <p role="alert">{t('The browser could not be opened.')}</p> : null}
    </form>
  );
}
