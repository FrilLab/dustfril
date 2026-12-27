import { useId, useState, type FormEvent } from 'react';
import { useTranslate } from '../../i18n/language';
import { openWebPage } from '../../lib/tauri';
import {
  intentLabels,
  looksPrivate,
  searchEnginePreference,
  searchEngines,
  searchUrl,
  suggestedQuery,
  type SearchEngine,
  type SearchIntent,
  type SearchSubject,
} from '../../model/webSearch';
import { BookIcon, GlobeIcon } from '../icons';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { IconButton } from '../ui/IconButton';
import { StatusBanner } from '../ui/StatusBanner';

const cleanupIntents: SearchIntent[] = ['whatIsIt', 'safeToRemove', 'howToClean', 'afterRemoval'];

export type WebPage = {
  label: string;
  url: string;
  /** For a page outside the sites that Core knows. */
  open?: () => Promise<void>;
};

export type WebSearchTopic = {
  /** Item the search is about. It is only shown, never sent. */
  name: string;
  subject: SearchSubject | null;
  intents?: SearchIntent[];
  /** Official pages, which come before any search. */
  pages?: WebPage[];
};

/** One small button for everything that leads to the web. */
export function WebSearchButton({ topic }: { topic: WebSearchTopic }) {
  const t = useTranslate();
  const [open, setOpen] = useState(false);

  return (
    <>
      <IconButton
        label={t('Look it up on the web…')}
        about={topic.name}
        icon={<GlobeIcon />}
        onClick={() => setOpen(true)}
      />
      {open ? <WebSearchDialog topic={topic} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/** Shows exactly what a search sends. Nothing is sent before the last click. */
export function WebSearchDialog({
  topic,
  onClose,
}: {
  topic: WebSearchTopic;
  onClose: () => void;
}) {
  const t = useTranslate();
  const id = useId();
  const intents = topic.intents ?? cleanupIntents;
  const engine = searchEnginePreference.use();
  const [intent, setIntent] = useState(intents[0]);
  /** What the user typed. It stays when the language changes. */
  const [edited, setEdited] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const query = edited ?? suggestedQuery(topic.subject, intent, t.language);
  const trimmed = query.trim();
  const url = searchUrl(trimmed, engine, t.language);

  async function open(address: string, opener = () => openWebPage(address)) {
    try {
      setFailed(false);
      await opener();
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  }

  async function search(event: FormEvent) {
    event.preventDefault();
    if (trimmed && (await open(url))) {
      onClose();
    }
  }

  return (
    <Dialog labelledBy={`${id}-title`} className="web-search" onClose={onClose}>
      <div className="dialog-header">
        <h2 id={`${id}-title`}>{t('Look up {name}', { name: topic.name })}</h2>
      </div>
      {topic.pages?.length ? (
        <div className="web-search-pages">
          {topic.pages.map((page) => (
            <Button
              key={page.url}
              variant="secondary"
              size="sm"
              title={page.url}
              onClick={() => void open(page.url, page.open)}
            >
              <BookIcon />
              {t(page.label)}{' '}
              {page.open ? <span className="mono">{new URL(page.url).host}</span> : null}
            </Button>
          ))}
        </div>
      ) : null}
      <form onSubmit={(event) => void search(event)}>
        {topic.subject && intents.length > 1 ? (
          <div className="web-search-intents" role="group" aria-label={t('What to search for')}>
            {intents.map((option) => (
              <button
                key={option}
                type="button"
                className={`filter-pill${option === intent && edited === null ? ' filter-pill-active' : ''}`}
                aria-pressed={option === intent && edited === null}
                onClick={() => {
                  setIntent(option);
                  setEdited(null);
                }}
              >
                {t(intentLabels[option])}
              </button>
            ))}
          </div>
        ) : null}
        {topic.subject ? null : (
          <p className="muted-copy">
            {t(
              'DustFril cannot tell whether this name is public, so it filled in nothing. Type only what others may see.',
            )}
          </p>
        )}
        <div className="web-search-row">
          <label htmlFor={`${id}-query`}>{t('Search words')}</label>
          <input
            id={`${id}-query`}
            data-autofocus
            value={query}
            spellCheck={false}
            autoComplete="off"
            maxLength={200}
            aria-describedby={`${id}-note`}
            onChange={(event) => setEdited(event.currentTarget.value)}
          />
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
        </div>
        {looksPrivate(trimmed) ? (
          <StatusBanner tone="warning">
            {t('This looks like a path, an address, or a key. Remove it before you search.')}
          </StatusBanner>
        ) : null}
        <p className="muted-copy" id={`${id}-note`}>
          {t(
            'Your browser sends exactly these words to {engine}, and nothing else about the item. Results can be wrong, so check who wrote them.',
            { engine: searchEngines[engine].name },
          )}
        </p>
        {trimmed ? <p className="web-search-address mono">{url}</p> : null}
        {failed ? (
          <StatusBanner tone="danger" role="alert">
            {t('The browser could not be opened.')}
          </StatusBanner>
        ) : null}
        <div className="dialog-actions">
          <Button variant="secondary" size="sm" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={!trimmed}>
            {t('Search in the browser')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
