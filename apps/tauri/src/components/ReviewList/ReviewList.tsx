import { memo, useDeferredValue, useMemo, useState } from 'react';
import { useTranslate, type Translate } from '../../i18n/language';
import { translateMessage } from '../../i18n/messages';
import { diskBytes, formatDate } from '../../lib/format';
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
  sizeLabel,
  verdicts,
} from '../../model/review';
import { reviewSelectionItem } from '../../model/selection';
import type {
  CleanupRequest,
  RelatedTarget,
  Review,
  ReviewCandidate,
} from '../../types/review';
import type { CleanupResultResponse, DeleteMode } from '../../types/workflow';
import { ReviewCleanupDialog } from '../ReviewCleanupDialog/ReviewCleanupDialog';
import { ItemExplanation } from '../ItemExplanation/ItemExplanation';
import { SearchIcon } from '../icons';
import {
  SelectAll,
  SelectionBar,
  SelectRow,
  useRowSelection,
  type ToggleRow,
} from '../Selection';
import { WebLookup } from '../WebLookup/WebLookup';
import { DiskSize } from '../DiskSize';
import { PathActions } from '../PathActions';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { StatusBanner } from '../ui/StatusBanner';
import { useListState, type ListState, type ReviewSort } from './useListState';

type ReviewListProps = {
  label: string;
  review: Review;
  busy: boolean;
  /** Kept outside to outlive a page change. */
  list?: ListState;
  onRunningChange: (running: boolean) => void;
  onFinished: (result: CleanupResultResponse | null) => unknown;
  /** Called when the cleanup review opens. */
  onOpened?: () => void;
  /** Called when the cleanup review closes, finished or not. */
  onClosed?: () => void;
};

/** A search field and a sort order are only in the way of a short list. */
const LONG_LIST = 6;

const sorts: ReadonlyArray<{ id: ReviewSort; label: string }> = [
  { id: 'size', label: 'Largest first' },
  { id: 'name', label: 'By name' },
  { id: 'modified', label: 'Oldest first' },
];

/**
 * Selectable review candidates with the shared cleanup review. A review of
 * related files shows the inspected item first and groups the others.
 */
export function ReviewList(props: ReviewListProps) {
  const t = useTranslate();
  const { label, review, busy } = props;
  const own = useListState(review);
  const { selected, setSelected, search, setSearch, sort, setSort } = props.list ?? own;
  const [mode, setMode] = useState<DeleteMode>('Trash');
  const [request, setRequest] = useState<CleanupRequest | null>(null);
  const query = useDeferredValue(search);

  const targetId = review.target?.candidateId;
  const groups = useMemo(
    () => groupCandidates(sortCandidates(search ? filterCandidates(review.candidates, query, t) : review.candidates, sort), targetId),
    [review.candidates, query, search, sort, targetId, t],
  );
  const items = useMemo(() => review.candidates.map(reviewSelectionItem), [review.candidates]);
  const shown = groups.flatMap((group) => group.candidates.map(reviewSelectionItem));
  const rows = useRowSelection(shown, selected, setSelected);
  const isFiltered = shown.length < items.length;

  function openReview(paths: string[]) {
    const wanted = new Set(paths);
    const candidateIds = review.candidates
      .filter((candidate) => wanted.has(candidate.path) && isSelectable(candidate))
      .map(({ id }) => id);
    if (!candidateIds.length) {
      setRequest(null);
      return;
    }
    props.onOpened?.();
    setRequest({ reviewId: review.id, candidateIds, mode });
  }

  return (
    <>
      {items.length ? (
        <div className="review-list" onKeyDown={busy ? undefined : rows.onKeyDown}>
          <div className="review-list-head">
            <label className="select-all">
              <SelectAll
                items={shown}
                selected={selected}
                disabled={busy}
                label={t(isFiltered ? 'Select all shown' : 'Select all')}
                onSelect={setSelected}
              />
              <span aria-hidden="true">{t(isFiltered ? 'Select all shown' : 'Select all')}</span>
            </label>
            {items.length > LONG_LIST || search ? (
              <span className="review-list-tools">
                <label className="workspace-search">
                  <SearchIcon />
                  <input
                    value={search}
                    data-view-search
                    onChange={(event) => setSearch(event.currentTarget.value)}
                    placeholder={t('Filter by name or path')}
                    aria-label={t('Filter by name or path')}
                    spellCheck={false}
                  />
                </label>
                <select
                  value={sort}
                  aria-label={t('Sort order')}
                  onChange={(event) => setSort(event.currentTarget.value as ReviewSort)}
                >
                  {sorts.map(({ id, label: name }) => (
                    <option key={id} value={id}>
                      {t(name)}
                    </option>
                  ))}
                </select>
              </span>
            ) : null}
          </div>
          {shown.length ? null : (
            <p className="muted-copy">{t('Nothing in this list matches the filter.')}</p>
          )}
          {groups.map((group) => (
            <div key={group.title ?? label}>
              {group.title ? (
                <h2 className="review-group-title">
                  {groups.length > 1 ? (
                    <SelectAll
                      items={group.candidates.map(reviewSelectionItem)}
                      selected={selected}
                      disabled={busy}
                      label={t('Select all in {group}', { group: t(group.title) })}
                      onSelect={setSelected}
                    />
                  ) : null}
                  {t(group.title)}
                </h2>
              ) : null}
              {group.detail ? <p className="muted-copy">{t(group.detail)}</p> : null}
              <div
                className="cache-list"
                aria-label={group.title ? t(group.title) : label}
                role="group"
              >
                {group.candidates.map((candidate) => (
                  <CandidateRow
                    key={`${candidate.provider}:${candidate.path}`}
                    candidate={candidate}
                    target={review.target?.kind}
                    selected={selected.has(candidate.path)}
                    disabled={busy}
                    onToggle={rows.toggle}
                  />
                ))}
              </div>
            </div>
          ))}

          <SelectionBar
            items={items}
            shown={shown}
            selected={selected}
            onSelect={setSelected}
            mode={mode}
            onModeChange={setMode}
            busy={busy}
            onReview={openReview}
          />
        </div>
      ) : null}

      {request ? (
        <ReviewCleanupDialog
          request={request}
          onClose={() => {
            setRequest(null);
            props.onClosed?.();
          }}
          onRunningChange={props.onRunningChange}
          onFinished={props.onFinished}
          onRetry={openReview}
        />
      ) : null}
    </>
  );
}

function filterCandidates(candidates: ReviewCandidate[], query: string, t: Translate) {
  const wanted = query.trim().toLowerCase();
  return candidates.filter((candidate) =>
    [candidate.name, candidate.owner, candidate.path, candidateTitle(candidate, t)].some((text) =>
      text.toLowerCase().includes(wanted),
    ),
  );
}

function sortCandidates(candidates: ReviewCandidate[], sort: ReviewSort) {
  const size = ({ footprint }: ReviewCandidate) => diskBytes(footprint.logicalBytes, footprint);
  return [...candidates].sort((left, right) => {
    switch (sort) {
      case 'name':
        return (
          left.owner.localeCompare(right.owner) ||
          left.name.localeCompare(right.name) ||
          left.path.localeCompare(right.path)
        );
      case 'modified':
        // An unknown age is not an old one.
        return (left.lastModifiedMs ?? Infinity) - (right.lastModifiedMs ?? Infinity) || 0;
      default:
        return size(right) - size(left);
    }
  });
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

const CandidateRow = memo(function CandidateRow({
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
  onToggle: ToggleRow;
}) {
  const t = useTranslate();
  const reviewOnly = candidate.action === 'reviewOnly';
  const consequences = candidate.consequences ?? [];
  /** What the user can do in Finder, because DustFril does not remove the item. */
  const guidance = candidate.judgement ? candidate.manualAction : undefined;

  return (
    <article className="cache-row">
      <label className="cache-row-head">
        <SelectRow
          path={candidate.path}
          selected={selected}
          disabled={disabled || !isSelectable(candidate)}
          label={`${t('Select')} ${candidate.owner} ${candidate.name}`}
          onToggle={onToggle}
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
            {candidate.individualOnly && isSelectable(candidate) ? (
              <small>{t('Choose this one on its own')}</small>
            ) : null}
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
});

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
