import { useState } from 'react';
import { formatBytes, formatDate } from '../../lib/format';
import { categoryLabel, isSelectable, reclaimLabel } from '../../model/review';
import type { CleanupRequest, Review, ReviewCandidate } from '../../types/review';
import type { DeleteMode } from '../../types/workflow';
import { ReviewCleanupDialog } from '../ReviewCleanupDialog/ReviewCleanupDialog';
import { PathActions } from '../PathActions';
import { Button } from '../ui/Button';
import { StatusBanner } from '../ui/StatusBanner';

type ReviewListProps = {
  label: string;
  review: Review;
  busy: boolean;
  onRunningChange: (running: boolean) => void;
  onFinished: () => void | Promise<void>;
};

/** Selectable review candidates with the shared cleanup review. */
export function ReviewList({ label, review, busy, onRunningChange, onFinished }: ReviewListProps) {
  const [mode, setMode] = useState<DeleteMode>('Trash');
  const [selectedIds, setSelectedIds] = useState(() => recommendedIds(review));
  const [selectionReview, setSelectionReview] = useState(review);
  const [request, setRequest] = useState<CleanupRequest | null>(null);

  // Identities are meaningless outside their review. An effect would run after
  // the new review is on screen, with the old identities still selected.
  if (selectionReview !== review) {
    setSelectionReview(review);
    setSelectedIds(recommendedIds(review));
  }

  const candidates = [...review.candidates].sort(
    (left, right) => right.footprint.logicalBytes - left.footprint.logicalBytes,
  );
  const selected = candidates.filter((candidate) => selectedIds.includes(candidate.id));
  const selectedBytes = selected.reduce(
    (total, candidate) => total + candidate.footprint.logicalBytes,
    0,
  );

  return (
    <>
      {candidates.length ? (
        <>
          <div className="cache-list" aria-label={label} role="group">
            {candidates.map((candidate) => (
              <CandidateRow
                key={candidate.id}
                candidate={candidate}
                selected={selectedIds.includes(candidate.id)}
                disabled={busy}
                onToggle={() =>
                  setSelectedIds((current) =>
                    current.includes(candidate.id)
                      ? current.filter((id) => id !== candidate.id)
                      : [...current, candidate.id],
                  )
                }
              />
            ))}
          </div>

          <div className="workspace-controls review-list-controls">
            <div className="cleanup-mode-control">
              <span className="control-label">Mode</span>
              <div className="mode-toggle" role="group" aria-label="Cleanup mode">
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
                      disabled={busy}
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
                {selected.length} selected · {formatBytes(selectedBytes)}
              </span>
              <Button
                variant={mode === 'Permanent' ? 'danger' : 'primary'}
                size="sm"
                disabled={selected.length === 0 || busy}
                onClick={() =>
                  setRequest({
                    reviewId: review.id,
                    candidateIds: selected.map((candidate) => candidate.id),
                    mode,
                  })
                }
              >
                Review cleanup
              </Button>
            </div>
          </div>
        </>
      ) : null}

      {request ? (
        <ReviewCleanupDialog
          request={request}
          onClose={() => setRequest(null)}
          onRunningChange={onRunningChange}
          onFinished={onFinished}
        />
      ) : null}
    </>
  );
}

function recommendedIds(review: Review) {
  return review.candidates
    .filter((candidate) => candidate.selectedByDefault && isSelectable(candidate))
    .map((candidate) => candidate.id);
}

function CandidateRow({
  candidate,
  selected,
  disabled,
  onToggle,
}: {
  candidate: ReviewCandidate;
  selected: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const reviewOnly = candidate.action === 'reviewOnly';

  return (
    <article className="cache-row">
      <label className="cache-row-head">
        <input
          type="checkbox"
          checked={selected}
          disabled={disabled || !isSelectable(candidate)}
          onChange={onToggle}
          aria-label={`Select ${candidate.owner} ${candidate.name}`}
        />
        <span className="cache-row-title">
          <strong>
            {candidate.owner} · {candidate.name}
          </strong>
          <small>
            {categoryLabel(candidate.category)} ·{' '}
            {candidate.shared ? 'Shared by every project' : 'Single project'}
            {reviewOnly ? ' · Review only' : ''}
          </small>
        </span>
        <strong className="cache-row-size">
          {formatBytes(candidate.footprint.logicalBytes)}
          {candidate.footprint.partial ? ' or more' : ''}
        </strong>
      </label>

      <details className="cache-row-details">
        <summary>Details</summary>
        <dl className="kv-grid">
          <Detail label="Path" value={candidate.path} mono />
          <Detail
            label="Found by"
            value={candidate.evidence.map((item) => item.detail).join('. ')}
          />
          <Detail label="Expected to free" value={reclaimLabel(candidate.reclaimableBytes)} />
          <Detail label="Last changed" value={formatDate(candidate.lastModifiedMs)} />
        </dl>
        <PathActions path={candidate.path} />
      </details>
      <p className="muted-copy">{candidate.impact}</p>
      {candidate.manualAction ? (
        <p className="muted-copy">
          DustFril does not remove this. Use: <code>{candidate.manualAction}</code>
        </p>
      ) : null}
      {candidate.blocked && !reviewOnly ? (
        <StatusBanner>Protected: {candidate.blocked}</StatusBanner>
      ) : null}
    </article>
  );
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="kv-item">
      <dt>{label}</dt>
      <dd className={mono ? 'mono' : undefined} title={value}>
        {value}
      </dd>
    </div>
  );
}
