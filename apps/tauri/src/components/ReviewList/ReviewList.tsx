import { useState } from 'react';
import { useTranslate } from '../../i18n/language';
import { translateMessage } from '../../i18n/messages';
import { diskBytes, formatBytes, formatDate } from '../../lib/format';
import { openWebPage } from '../../lib/tauri';
import { documentationFor, searchUrl } from '../../model/documentation';
import {
  candidateTitle,
  canLookUp,
  confidenceLabel,
  confidenceLabels,
  confidenceTones,
  consequenceTexts,
  isSelectable,
  kindLabel,
  reclaimLabel,
  selectedTotal,
  sizeLabel,
  verdicts,
} from '../../model/review';
import type {
  CleanupRequest,
  RelatedTarget,
  Review,
  ReviewCandidate,
} from '../../types/review';
import type { CleanupResultResponse, DeleteMode } from '../../types/workflow';
import { ReviewCleanupDialog } from '../ReviewCleanupDialog/ReviewCleanupDialog';
import { ItemExplanation } from '../ItemExplanation/ItemExplanation';
import { WebLookup } from '../WebLookup/WebLookup';
import { DiskSize } from '../DiskSize';
import { PathActions } from '../PathActions';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { StatusBanner } from '../ui/StatusBanner';

type ReviewListProps = {
  label: string;
  review: Review;
  busy: boolean;
  onRunningChange: (running: boolean) => void;
  onFinished: (result: CleanupResultResponse) => void | Promise<void>;
  /** Called when the cleanup review opens. */
  onOpened?: () => void;
  /** Called when the cleanup review closes, finished or not. */
  onClosed?: () => void;
};

/**
 * Selectable review candidates with the shared cleanup review. A review of
 * related files shows the inspected item first and groups the others.
 */
export function ReviewList({
  label,
  review,
  busy,
  onRunningChange,
  onFinished,
  onOpened,
  onClosed,
}: ReviewListProps) {
  const t = useTranslate();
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
    (left, right) =>
      diskBytes(right.footprint.logicalBytes, right.footprint) -
      diskBytes(left.footprint.logicalBytes, left.footprint),
  );
  const selected = candidates.filter((candidate) => selectedIds.includes(candidate.id));
  const total = selectedTotal(selected);
  const targetId = review.target?.candidateId;
  const groups = groupCandidates(candidates, targetId);

  return (
    <>
      {candidates.length ? (
        <>
          {groups.map((group) => (
            <div key={group.title ?? label}>
              {group.title ? <h2 className="review-group-title">{t(group.title)}</h2> : null}
              {group.detail ? <p className="muted-copy">{t(group.detail)}</p> : null}
              <div className="cache-list" aria-label={group.title ? t(group.title) : label} role="group">
                {group.candidates.map((candidate) => (
                  <CandidateRow
                    key={candidate.id}
                    candidate={candidate}
                    target={review.target?.kind}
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
            </div>
          ))}

          <div className="workspace-controls review-list-controls">
            <div className="cleanup-mode-control">
              <span className="control-label">{t('Mode')}</span>
              <div className="mode-toggle" role="group" aria-label={t('Cleanup mode')}>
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
                      {t(deleteMode === 'Trash' ? 'Move to Trash' : 'Delete permanently')}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="cleanup-selection-summary">
              <Button
                variant="ghost"
                size="sm"
                disabled={busy || !recommendedIds(review).length}
                onClick={() => setSelectedIds(recommendedIds(review))}
              >
                {t('Select recommended')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={busy || !selected.length}
                onClick={() => setSelectedIds([])}
              >
                {t('Clear selection')}
              </Button>
              <span>
                {t('{count} selected', { count: selected.length })} · {formatBytes(total.bytes)}
                {total.incomplete ? ` · ${t('{count} not fully measured', { count: total.incomplete })}` : ''}
              </span>
              <Button
                variant={mode === 'Permanent' ? 'danger' : 'primary'}
                size="sm"
                disabled={selected.length === 0 || busy}
                onClick={() => {
                  onOpened?.();
                  setRequest({
                    reviewId: review.id,
                    candidateIds: selected.map((candidate) => candidate.id),
                    mode,
                  });
                }}
              >
                {t('Review cleanup')}
              </Button>
            </div>
          </div>
        </>
      ) : null}

      {request ? (
        <ReviewCleanupDialog
          request={request}
          onClose={() => {
            setRequest(null);
            onClosed?.();
          }}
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

type Group = { title: string | null; detail?: string; candidates: ReviewCandidate[] };

function groupCandidates(candidates: ReviewCandidate[], targetId?: string): Group[] {
  if (targetId) {
    return groupByCategory(candidates, targetId);
  }
  if (!candidates.some(({ judgement }) => judgement)) {
    return [{ title: null, candidates }];
  }
  return verdicts
    .map(({ verdict, title, detail }) => ({
      title,
      detail,
      candidates: candidates.filter(({ judgement }) => judgement?.verdict === verdict),
    }))
    .filter((group) => group.candidates.length);
}

function groupByCategory(candidates: ReviewCandidate[], targetId: string) {
  const groups = new Map<string, ReviewCandidate[]>();
  for (const candidate of candidates) {
    const title =
      candidate.id === targetId ? 'Selected item' : kindLabel(candidate);
    groups.set(title, [...(groups.get(title) ?? []), candidate]);
  }
  return [...groups]
    .map(([title, members]) => ({ title, candidates: members }))
    .sort(
      (left, right) =>
        Number(right.title === 'Selected item') - Number(left.title === 'Selected item'),
    );
}

function CandidateRow({
  candidate,
  target,
  selected,
  disabled,
  onToggle,
}: {
  candidate: ReviewCandidate;
  target?: RelatedTarget['kind'];
  selected: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const t = useTranslate();
  const reviewOnly = candidate.action === 'reviewOnly';
  const consequences = candidate.consequences ?? [];
  /** What the user can do in Finder, because DustFril does not remove the item. */
  const guidance = candidate.judgement ? candidate.manualAction : undefined;

  return (
    <article className="cache-row">
      <label className="cache-row-head">
        <input
          type="checkbox"
          checked={selected}
          disabled={disabled || !isSelectable(candidate)}
          onChange={onToggle}
          aria-label={`${t('Select')} ${candidate.owner} ${candidate.name}`}
        />
        <span className="cache-row-title">
          <strong>{candidateTitle(candidate, t)}</strong>
          <span className="candidate-badges">
            <Badge tone="neutral">{t(kindLabel(candidate, target))}</Badge>
            {candidate.judgement ? null : (
              <Badge tone={candidate.shared ? 'warning' : confidenceTones[candidate.confidence]}>
                {t(candidate.shared ? 'Shared by every project' : confidenceLabel(candidate))}
              </Badge>
            )}
            {consequences.map((consequence) => (
              <Badge key={consequence} tone="warning">
                {t(consequenceTexts[consequence].label)}
              </Badge>
            ))}
            {reviewOnly || candidate.blocked ? (
              <Badge tone="warning">{t('Protected area')}</Badge>
            ) : null}
            {reviewOnly ? <small>{t('Review only')}</small> : null}
          </span>
        </span>
        <strong className="cache-row-size">
          {sizeLabel(candidate, t)}
          <DiskSize bytes={candidate.footprint.logicalBytes} footprint={candidate.footprint} />
        </strong>
      </label>

      <details className="cache-row-details">
        <summary>{t('Details')}</summary>
        <dl className="kv-grid">
          <Detail label={t('Path')} value={candidate.path} mono />
          <div className="kv-item">
            <dt>
              {t('Evidence')}
              {candidate.judgement
                ? null
                : ` (${t(confidenceLabels[candidate.confidence]).toLowerCase()})`}
            </dt>
            {candidate.evidence.map((item) => (
              <dd key={item.detail}>{translateMessage(t, item.detail)}</dd>
            ))}
          </div>
          <Detail label={t('Expected to free')} value={reclaimLabel(candidate.reclaimableBytes, t)} />
          <Detail label={t('Last changed')} value={formatDate(candidate.lastModifiedMs, t)} />
        </dl>
        {candidate.category === 'dustFrilState' || guidance ? null : (
          <PathActions path={candidate.path} />
        )}
        <DocumentationLinks candidate={candidate} />
      </details>
      {candidate.judgement ? <p>{translateMessage(t, candidate.judgement.reason)}</p> : null}
      <p className="muted-copy">{translateMessage(t, candidate.impact)}</p>
      {candidate.explanations?.map((explanation) => (
        <ItemExplanation key={explanation.name} explanation={explanation} />
      ))}
      {candidate.judgement?.verdict === 'unknown' && !candidate.explanations?.length ? (
        <p className="muted-copy">{t('DustFril has no explanation for this item.')}</p>
      ) : null}
      {canLookUp(candidate) ? (
        <WebLookup name={candidate.name} words={candidate.judgement?.searchWords ?? ''} />
      ) : null}
      {selected && consequences.length ? (
        <StatusBanner tone="warning">
          {consequences.map((consequence) => (
            <p key={consequence}>{t(consequenceTexts[consequence].detail)}</p>
          ))}
        </StatusBanner>
      ) : null}
      {guidance ? (
        <>
          <p className="muted-copy">{t(guidance)}</p>
          <PathActions path={candidate.path} />
        </>
      ) : candidate.manualAction ? (
        <p className="muted-copy">
          {t('DustFril does not remove this. Use:')}{' '}
          <code>{translateMessage(t, candidate.manualAction)}</code>
        </p>
      ) : null}
      {candidate.blocked && !reviewOnly ? (
        <StatusBanner>
          {t('Protected: {reason}', { reason: translateMessage(t, candidate.blocked) })}
        </StatusBanner>
      ) : null}
    </article>
  );
}

/** Links from a fixed list. Neither one contains anything about this item. */
function DocumentationLinks({ candidate }: { candidate: ReviewCandidate }) {
  const t = useTranslate();
  const documentation = documentationFor(candidate);
  if (!documentation) {
    return null;
  }
  return (
    <span className="path-actions">
      <Button
        variant="ghost"
        size="xs"
        title={documentation.url}
        onClick={() => void openWebPage(documentation.url)}
      >
        {t('Official documentation')}
      </Button>
      <Button
        variant="ghost"
        size="xs"
        title={t('Opens your browser and searches only for “{query}”', {
          query: documentation.query,
        })}
        onClick={() => void openWebPage(searchUrl(documentation))}
      >
        {t('Search online for “{query}”', { query: documentation.query })}
      </Button>
    </span>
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
