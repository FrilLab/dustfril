import { useCallback, useEffect, useMemo, useState } from 'react';
import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { formatBytes } from '../../../lib/format';
import {
  discoverDeveloperCaches,
  executeDeveloperCacheCleanup,
} from '../../../lib/tauri';
import type {
  DeleteMode,
  DeveloperCache,
  DeveloperCacheSelection,
  DeveloperCacheDiscovery,
  CleanupResultResponse,
} from '../../../types/workflow';

type DeveloperCacheViewProps = {
  busy: boolean;
  onHistoryRefresh: () => void | Promise<void>;
};

export function DeveloperCacheView(props: DeveloperCacheViewProps) {
  const [discovery, setDiscovery] = useState<DeveloperCacheDiscovery | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<DeleteMode>('Trash');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [result, setResult] = useState<CleanupResultResponse | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setDiscovery(await discoverDeveloperCaches());
    } catch (invokeError) {
      setError(String(invokeError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const caches = discovery?.caches ?? [];
  const selectedCaches = useMemo(
    () => caches.filter((cache) => selectedIds.includes(cacheId(cache))),
    [caches, selectedIds],
  );
  const selectedBytes = selectedCaches.reduce((total, cache) => total + cache.sizeBytes, 0);
  const disabled = props.busy || executing;

  function toggleCache(cache: DeveloperCache) {
    const id = cacheId(cache);
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((selected) => selected !== id) : [...current, id],
    );
  }

  async function executeCleanup() {
    if (selectedCaches.length === 0 || disabled) {
      return;
    }

    const selections: DeveloperCacheSelection[] = selectedCaches.map(({ kind, path }) => ({
      kind,
      path,
    }));
    setExecuting(true);
    setError(null);
    setResult(null);
    try {
      const cleanupResult = await executeDeveloperCacheCleanup(selections, mode);
      setResult(cleanupResult);
      setConfirmOpen(false);
      setSelectedIds([]);
      await Promise.all([refresh(), props.onHistoryRefresh()]);
    } catch (invokeError) {
      setError(String(invokeError));
    } finally {
      setExecuting(false);
    }
  }

  return (
    <section className="workspace-view" aria-labelledby="developer-cache-title">
      <div className="view-scroll">
        <header className="view-header">
          <div className="view-header-copy">
            <h1 id="developer-cache-title">Developer caches</h1>
            <p className="view-subtitle">
              Global Cargo caches resolved from <code>CARGO_HOME</code> or Cargo&apos;s default home.
              Unresolved package-manager caches are omitted.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void refresh()}
            disabled={loading || disabled}
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </Button>
        </header>

        {error ? (
          <StatusBanner tone="danger" role="alert">
            {error}
          </StatusBanner>
        ) : null}
        {discovery?.warnings.map((warning) => (
          <StatusBanner tone="warning" role="status" key={warning}>
            {warning}
          </StatusBanner>
        ))}
        {result ? <CleanupOutcome result={result} mode={mode} /> : null}

        {loading && !discovery ? (
          <AsyncStatePanel
            status="loading"
            title="Resolving supported cache roots"
            description="Measuring supported global developer cache directories."
          />
        ) : null}

        {!loading && caches.length === 0 ? (
          <AsyncStatePanel
            status="empty"
            title="No supported Cargo cache roots were found"
            description="Missing cache directories are a normal empty state. Other package managers are not currently resolved."
          />
        ) : null}

        {caches.length ? (
          <div className="cache-list" aria-label="Supported developer caches">
            {caches.map((cache) => (
              <CacheRow
                key={cacheId(cache)}
                cache={cache}
                selected={selectedIds.includes(cacheId(cache))}
                disabled={disabled}
                onToggle={() => toggleCache(cache)}
              />
            ))}
          </div>
        ) : null}
      </div>

      <div className="workspace-controls">
        <div className="cleanup-mode-control">
          <span className="control-label">Mode</span>
          <div className="mode-toggle" role="group" aria-label="Cache cleanup mode">
            {(['Trash', 'Permanent'] as const).map((deleteMode) => {
              const active = mode === deleteMode;
              const activeClass = active
                ? deleteMode === 'Permanent'
                  ? 'mode-active mode-active-danger'
                  : 'mode-active'
                : '';
              return (
                <button
                  key={deleteMode}
                  type="button"
                  className={activeClass}
                  aria-pressed={active}
                  disabled={disabled}
                  onClick={() => setMode(deleteMode)}
                >
                  {deleteMode === 'Trash' ? 'Move to Trash' : 'Delete permanently'}
                </button>
              );
            })}
          </div>
        </div>
        <div className="cleanup-selection-summary">
          <span>
            {selectedCaches.length} selected · {formatBytes(selectedBytes)}
          </span>
          <Button
            variant={mode === 'Permanent' ? 'danger' : 'primary'}
            size="sm"
            disabled={selectedCaches.length === 0 || disabled}
            onClick={() => setConfirmOpen(true)}
          >
            Review cleanup
          </Button>
        </div>
      </div>

      {confirmOpen ? (
        <CacheCleanupConfirmation
          caches={selectedCaches}
          mode={mode}
          busy={executing}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => void executeCleanup()}
        />
      ) : null}
    </section>
  );
}

function CacheRow({
  cache,
  selected,
  disabled,
  onToggle,
}: {
  cache: DeveloperCache;
  selected: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <article className="cache-row">
      <label className="cache-row-head">
        <input
          type="checkbox"
          checked={selected}
          disabled={disabled}
          onChange={onToggle}
          aria-label={`Select ${cache.tool} ${cache.name}`}
        />
        <span className="cache-row-title">
          <strong>
            {cache.tool} · {cache.name}
          </strong>
          <small>{cache.scope} cache · Supported</small>
        </span>
        <strong className="cache-row-size">{formatBytes(cache.sizeBytes)}</strong>
      </label>

      <dl className="kv-grid">
        <div className="kv-item">
          <dt>Path</dt>
          <dd className="mono" title={cache.path}>
            {cache.path}
          </dd>
        </div>
        <div className="kv-item">
          <dt>Resolved by</dt>
          <dd>{cache.evidence}</dd>
        </div>
        <div className="kv-item">
          <dt>Impact</dt>
          <dd>{cache.cleanupImpact}</dd>
        </div>
      </dl>

      {cache.measurementFailures ? (
        <StatusBanner tone="warning" role="status">
          Could not read {cache.measurementFailures} entries while measuring this cache.
          {cache.failureSamples.length ? (
            <span> Examples: {cache.failureSamples.join(', ')}</span>
          ) : null}
        </StatusBanner>
      ) : null}
    </article>
  );
}

function CacheCleanupConfirmation({
  caches,
  mode,
  busy,
  onCancel,
  onConfirm,
}: {
  caches: DeveloperCache[];
  mode: DeleteMode;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const trash = mode === 'Trash';
  const totalBytes = caches.reduce((total, cache) => total + cache.sizeBytes, 0);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busy) {
        onCancel();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onCancel]);

  return (
    <div className="dialog-backdrop">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cache-cleanup-title"
        className={`cleanup-dialog${trash ? '' : ' cleanup-dialog-danger'}`}
      >
        <div className="dialog-header">
          <h2 id="cache-cleanup-title">{trash ? 'Move to Trash?' : 'Delete permanently?'}</h2>
          <Badge tone={trash ? 'info' : 'danger'}>
            {trash ? 'Recoverable' : 'Irreversible'}
          </Badge>
        </div>
        <p className="dialog-copy">
          {trash
            ? 'The selected global caches will move to the system Trash. Cargo may download or rebuild their contents again.'
            : 'This permanently deletes the selected global caches. Cargo may download or rebuild their contents again, and offline use may be affected.'}
        </p>
        <div className="dialog-summary">
          <span>{caches.length} selected</span>
          <strong>{formatBytes(totalBytes)}</strong>
        </div>
        <ul className="developer-cache-confirm-list">
          {caches.map((cache) => (
            <li key={cacheId(cache)}>
              <strong>
                {cache.tool} · {cache.name}
              </strong>
              <code>{cache.path}</code>
              <small>{cache.cleanupImpact}</small>
            </li>
          ))}
        </ul>
        <div className="dialog-actions">
          <Button variant="secondary" size="sm" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant={trash ? 'primary' : 'danger'}
            size="sm"
            onClick={onConfirm}
            disabled={busy}
            className="button-confirm"
          >
            {busy ? 'Cleaning…' : trash ? 'Move to Trash' : 'Delete permanently'}
          </Button>
        </div>
      </div>
    </div>
  );
}

function CleanupOutcome({ result, mode }: { result: CleanupResultResponse; mode: DeleteMode }) {
  return (
    <StatusBanner tone={result.failedPaths.length ? 'danger' : 'info'} role="status">
      <strong>
        {result.deletedPaths.length
          ? `${mode === 'Trash' ? 'Moved' : 'Deleted'} ${result.deletedPaths.length} cache root${result.deletedPaths.length === 1 ? '' : 's'} · ${formatBytes(mode === 'Trash' ? (result.trashedSizeBytes ?? 0) : result.freedSizeBytes)}`
          : 'No cache roots were cleaned'}
      </strong>
      {mode === 'Trash' && result.deletedPaths.length ? (
        <div>Disk space is released only after the Trash is emptied in Finder.</div>
      ) : null}
      {result.failedPaths.map((failure) => (
        <div key={`${failure.path}-${failure.reason}`}>
          {failure.path}: {failure.reason}
        </div>
      ))}
      {result.historyWarning ? <div>{result.historyWarning}</div> : null}
    </StatusBanner>
  );
}

function cacheId(cache: Pick<DeveloperCache, 'kind' | 'path'>) {
  return `${cache.kind}:${cache.path}`;
}
