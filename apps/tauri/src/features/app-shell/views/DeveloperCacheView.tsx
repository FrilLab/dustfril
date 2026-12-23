import { useCallback, useEffect, useMemo, useState } from 'react';
import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { formatBytes } from '../../../lib/format';
import { reviewDeveloperCaches } from '../../../lib/tauri';
import { isSelectable, reclaimLabel } from '../../../model/review';
import type { CleanupRequest, Review, ReviewCandidate } from '../../../types/review';
import type { DeleteMode } from '../../../types/workflow';
import { ReviewCleanupDialog } from '../../../components/ReviewCleanupDialog/ReviewCleanupDialog';

type DeveloperCacheViewProps = {
  busy: boolean;
  onRunningChange: (running: boolean) => void;
  onCleanupFinished: () => unknown;
};

export function DeveloperCacheView(props: DeveloperCacheViewProps) {
  const [review, setReview] = useState<Review | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<DeleteMode>('Trash');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [request, setRequest] = useState<CleanupRequest | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setReview(await reviewDeveloperCaches());
      setSelectedIds([]);
    } catch (invokeError) {
      setError(String(invokeError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const caches = review?.candidates ?? [];
  const selectedCaches = useMemo(
    () => caches.filter((cache) => selectedIds.includes(cache.id)),
    [caches, selectedIds],
  );
  const selectedBytes = selectedCaches.reduce((total, cache) => total + cache.footprint.logicalBytes, 0);
  const disabled = props.busy;

  function toggleCache(id: string) {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((selected) => selected !== id) : [...current, id],
    );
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
        {review?.warnings.map((warning) => (
          <StatusBanner tone="warning" role="status" key={warning}>
            {warning}
          </StatusBanner>
        ))}

        {loading && !review ? (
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
                key={cache.id}
                cache={cache}
                selected={selectedIds.includes(cache.id)}
                disabled={disabled}
                onToggle={() => toggleCache(cache.id)}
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
            disabled={!review || selectedCaches.length === 0 || disabled}
            onClick={() =>
              review &&
              setRequest({
                reviewId: review.id,
                candidateIds: selectedCaches.map((cache) => cache.id),
                mode,
              })
            }
          >
            Review cleanup
          </Button>
        </div>
      </div>

      {request ? (
        <ReviewCleanupDialog
          request={request}
          onClose={() => setRequest(null)}
          onRunningChange={props.onRunningChange}
          onFinished={async () => {
            await Promise.all([refresh(), props.onCleanupFinished()]);
          }}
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
  cache: ReviewCandidate;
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
          disabled={disabled || !isSelectable(cache)}
          onChange={onToggle}
          aria-label={`Select ${cache.owner} ${cache.name}`}
        />
        <span className="cache-row-title">
          <strong>
            {cache.owner} · {cache.name}
          </strong>
          <small>{cache.shared ? 'Shared by every project' : 'Single project'}</small>
        </span>
        <strong className="cache-row-size">{formatBytes(cache.footprint.logicalBytes)}</strong>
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
          <dd>{cache.evidence.map((item) => item.detail).join(' ')}</dd>
        </div>
        <div className="kv-item">
          <dt>Expected to free</dt>
          <dd>{reclaimLabel(cache.reclaimableBytes)}</dd>
        </div>
        <div className="kv-item">
          <dt>Impact</dt>
          <dd>{cache.impact}</dd>
        </div>
      </dl>

      {cache.blocked ? <StatusBanner>Protected: {cache.blocked}</StatusBanner> : null}
      {cache.footprint.partial ? (
        <StatusBanner>Some content could not be measured, so the size is a minimum.</StatusBanner>
      ) : null}
    </article>
  );
}
