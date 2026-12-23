import { useEffect, useState } from 'react';
import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { PathActions } from '../../../components/PathActions';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { formatBytes, formatCount, formatDate } from '../../../lib/format';
import { explorerLabels, gapNotice, trail } from '../../../model/explorer';
import { leafName } from '../../../model/presentation';
import type { ExplorerEntry, ExplorerFilter } from '../../../types/explorer';
import type { Explorer } from '../hooks/useExplorer';

const MIB = 1024 ** 2;

const filters: Array<{ id: ExplorerFilter | 'browse'; label: string }> = [
  { id: 'browse', label: 'Folders' },
  { id: 'all', label: 'Files and folders' },
  { id: 'files', label: 'Largest files' },
  { id: 'installers', label: 'Installers and archives' },
  { id: 'artifacts', label: 'Project artifacts' },
];

type ExplorerViewProps = {
  explorer: Explorer;
  /** Folders offered as a starting point. */
  folders: string[];
  busy: boolean;
};

export function ExplorerView({ explorer, folders, busy }: ExplorerViewProps) {
  const [filter, setFilter] = useState<ExplorerFilter | 'browse'>(
    explorer.initialSearch ? 'all' : 'browse',
  );
  const [text, setText] = useState(explorer.initialSearch);
  const [minimumMib, setMinimumMib] = useState(0);
  const [unchangedForDays, setUnchangedForDays] = useState(0);
  const { exploration, listing } = explorer;
  const explorationId = exploration?.id;

  useEffect(() => {
    explorer.setInitialSearch('');
    // Runs once: the name is part of this page's own state from here on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!explorationId) {
      return;
    }
    if (filter === 'browse' && !text.trim()) {
      explorer.browse();
      return;
    }
    const timer = window.setTimeout(() => {
      void explorer.search({
        filter: filter === 'browse' ? 'folders' : filter,
        text,
        minimumBytes: minimumMib * MIB,
        unchangedForDays: unchangedForDays || null,
      });
    }, 150);
    return () => window.clearTimeout(timer);
    // `explorer` changes on every render; its identity is the exploration.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [explorationId, filter, text, minimumMib, unchangedForDays]);

  const browsing = explorer.results === null;
  const entries = explorer.results ?? listing?.entries ?? [];
  const notice = exploration ? gapNotice(exploration) : null;

  return (
    <section className="view-scroll" aria-labelledby="explorer-title">
      <header className="view-header">
        <div className="view-header-copy">
          <h1 id="explorer-title">Storage explorer</h1>
          <p className="view-subtitle">
            Shows what takes up space in a folder you choose. It never selects or removes anything.
          </p>
        </div>
        <div className="view-header-actions">
          {explorer.running ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={explorer.stop}
              disabled={explorer.stopping}
            >
              {explorer.stopping ? 'Stopping…' : 'Stop'}
            </Button>
          ) : (
            <>
              {exploration ? (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => void explorer.explore(exploration.root.path)}
                >
                  Scan again
                </Button>
              ) : null}
              <Button
                variant={exploration ? 'secondary' : 'primary'}
                size="sm"
                disabled={busy}
                onClick={() => void explorer.chooseAndExplore()}
              >
                Choose Folder
              </Button>
            </>
          )}
        </div>
      </header>

      {explorer.error ? (
        <StatusBanner tone="danger" role="alert">
          {explorer.error}
        </StatusBanner>
      ) : null}
      {explorer.running ? (
        <StatusBanner tone="neutral" role="status">
          {explorer.progress
            ? `${formatCount(explorer.progress.files)} files · ${formatBytes(explorer.progress.logicalBytes)}${explorer.progress.current ? ` · reading ${explorer.progress.current}` : ''}`
            : 'Reading the folder…'}
        </StatusBanner>
      ) : null}

      {!exploration && !explorer.running ? (
        <>
          <AsyncStatePanel
            status="empty"
            title="Choose a folder to explore"
            description={`${text ? `Then its contents are searched for “${text}”. ` : ''}Only file names and sizes are read. macOS may ask for access to protected folders.`}
          />
          {folders.length ? (
            <ul className="scope-list" aria-label="Saved folders">
              {folders.map((path) => (
                <li key={path}>
                  <button
                    type="button"
                    className="scope-open"
                    disabled={busy}
                    onClick={() => void explorer.explore(path)}
                  >
                    <strong>{leafName(path)}</strong>
                    <small>{path}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}

      {exploration && listing ? (
        <>
          {notice ? (
            <StatusBanner tone="warning" role="status">
              {notice}
            </StatusBanner>
          ) : null}
          <div className="explorer-toolbar">
            <div className="workspace-filters" role="group" aria-label="Show">
              {filters.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={`filter-pill${filter === option.id ? ' filter-pill-active' : ''}`}
                  aria-pressed={filter === option.id}
                  onClick={() => setFilter(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <label className="workspace-search">
              <input
                value={text}
                onChange={(event) => setText(event.currentTarget.value)}
                placeholder="Search names"
                aria-label="Search names"
                spellCheck={false}
              />
            </label>
            <label className="cleanup-age-control">
              <span>Size</span>
              <select
                aria-label="Minimum size"
                value={minimumMib}
                disabled={browsing}
                onChange={(event) => setMinimumMib(Number(event.currentTarget.value))}
              >
                <option value={0}>Any</option>
                <option value={100}>100 MB or more</option>
                <option value={1024}>1 GB or more</option>
              </select>
            </label>
            <label className="cleanup-age-control">
              <span>Unchanged</span>
              <select
                aria-label="Unchanged for"
                value={unchangedForDays}
                disabled={browsing}
                onChange={(event) => setUnchangedForDays(Number(event.currentTarget.value))}
              >
                <option value={0}>Any time</option>
                <option value={90}>90 days</option>
                <option value={365}>1 year</option>
              </select>
            </label>
          </div>

          {browsing ? (
            <nav className="explorer-trail" aria-label="Folder">
              {trail(exploration.root.path, listing.folder.path).map((path, index, steps) => (
                <span key={path}>
                  {index ? <span className="breadcrumb-separator">/</span> : null}
                  <button
                    type="button"
                    aria-current={index === steps.length - 1 ? 'location' : undefined}
                    onClick={() => void explorer.open(path)}
                  >
                    {leafName(path)}
                  </button>
                </span>
              ))}
              <span className="scope-meta">
                {formatBytes(listing.folder.logicalBytes)} in {formatCount(listing.folder.files)}{' '}
                files
              </span>
            </nav>
          ) : (
            <p className="muted-copy">
              Up to {200} of the largest matches. Age and size are hints for your review, not
              reasons to delete.
            </p>
          )}

          <ul className="explorer-list" aria-label={browsing ? 'Folder contents' : 'Matches'}>
            {entries.map((entry) => (
              <EntryRow
                key={entry.path}
                entry={entry}
                total={browsing ? listing.folder.logicalBytes : entries[0].logicalBytes}
                showLocation={!browsing}
                onOpen={() => {
                  setFilter('browse');
                  setText('');
                  void explorer.open(entry.path);
                }}
              />
            ))}
          </ul>
          {!entries.length ? <p className="muted-copy">Nothing to show.</p> : null}
          {browsing && listing.omitted ? (
            <p className="muted-copy">
              {formatCount(listing.omitted)} smaller items take up{' '}
              {formatBytes(listing.omittedBytes)}.
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function EntryRow({
  entry,
  total,
  showLocation,
  onOpen,
}: {
  entry: ExplorerEntry;
  total: number;
  showLocation: boolean;
  onOpen: () => void;
}) {
  const share = total ? Math.min(100, (entry.logicalBytes / total) * 100) : 0;
  const name = (
    <>
      <strong>{entry.name}</strong>
      <small title={entry.path}>
        {showLocation ? `${entry.path} · ` : ''}
        {entry.kind === 'file' ? '' : `${formatCount(entry.files)} files · `}
        changed {formatDate(entry.modifiedMs)}
      </small>
    </>
  );

  return (
    <li className="explorer-row">
      <span className="explorer-share" aria-hidden="true">
        <span style={{ width: `${share}%` }} />
      </span>
      {entry.canOpen ? (
        <button
          type="button"
          className="scope-open"
          aria-label={`Open ${entry.name}`}
          onClick={onOpen}
        >
          {name}
        </button>
      ) : (
        <span className="scope-open">{name}</span>
      )}
      {entry.label ? <Badge tone="neutral">{explorerLabels[entry.label]}</Badge> : null}
      <PathActions path={entry.path} />
      <strong className="cache-row-size">{formatBytes(entry.logicalBytes)}</strong>
    </li>
  );
}
