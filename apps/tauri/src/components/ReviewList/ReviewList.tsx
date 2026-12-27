import { memo, useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { countLabel, useTranslate, type Translate } from '../../i18n/language';
import { translateMessage } from '../../i18n/messages';
import { differentDiskSize, diskBytes, formatBytes, formatDate } from '../../lib/format';
import { cleanupModePreference } from '../../model/cleanupMode';
import { topicOf } from '../../model/documentation';
import {
  candidateTitle,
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
import { leafName, parentPath } from '../../model/presentation';
import {
  bulkItems,
  needsOwnChoice,
  recommendedPaths,
  reviewSelectionItem,
} from '../../model/selection';
import type {
  CleanupRequest,
  RelatedTarget,
  Review,
  ReviewCandidate,
} from '../../types/review';
import type { CleanupResultResponse, DeleteMode } from '../../types/workflow';
import { ReviewCleanupDialog } from '../ReviewCleanupDialog/ReviewCleanupDialog';
import { ManualAction } from '../CommandLine';
import { ItemRow } from '../ItemRow';
import { ItemExplanation } from '../ItemExplanation/ItemExplanation';
import { LockIcon, SearchIcon } from '../icons';
import {
  SelectAll,
  SelectionBar,
  SelectRow,
  useRowSelection,
  type ToggleRow,
} from '../Selection';
import { WebSearchButton } from '../WebSearch/WebSearch';
import { PathActions } from '../PathActions';
import { Badge } from '../ui/Badge';
import { Hint } from '../ui/IconButton';
import { StatusBanner } from '../ui/StatusBanner';
import { useListState, type ListState, type ReviewSort } from './useListState';

type ReviewListProps = {
  label: string;
  review: Review;
  busy: boolean;
  /** What the list is, beside the checkbox for all of it. */
  about?: ReactNode;
  /** Actions for the whole list, at the end of its first line. */
  actions?: ReactNode;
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
  const [mode, setMode] = useState<DeleteMode>(cleanupModePreference.get);
  const [request, setRequest] = useState<CleanupRequest | null>(null);
  const query = useDeferredValue(search);

  const targetId = review.target?.candidateId;
  const groups = useMemo(
    () => groupCandidates(sortCandidates(search ? filterCandidates(review.candidates, query, t) : review.candidates, sort), targetId),
    [review.candidates, query, search, sort, targetId, t],
  );
  const kind = review.target?.kind;
  const toItems = (candidates: ReviewCandidate[]) =>
    candidates.map((candidate) => reviewSelectionItem(candidate, kind));
  const items = useMemo(() => toItems(review.candidates), [review.candidates, kind]);
  const shown = toItems(groups.flatMap((group) => group.candidates));
  const rows = useRowSelection(shown, selected, setSelected);
  const isFiltered = shown.length < items.length;
  /** In a list where everything is shared, saying it on each row sets nothing apart. */
  const allShared = !review.target && review.candidates.every(({ shared }) => shared);
  const repeated = useMemo(() => repeatedTitles(review.candidates, t), [review.candidates, t]);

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
            {/* Where each item needs its own choice, a checkbox for all would never work. */}
            {bulkItems(shown).length ? (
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
            ) : null}
            {props.about}
            <span className="review-list-tools">
              {items.length > LONG_LIST || search ? (
                <>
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
                </>
              ) : null}
              {props.actions}
            </span>
          </div>
          {shown.length ? null : (
            <p className="muted-copy">{t('Nothing in this list matches the filter.')}</p>
          )}
          {shown.length ? (
            <div className="review-table">
              {groups.map((group) => (
                <div key={group.title ?? label}>
                  {group.title ? (
                    <div className="review-group">
                      {groups.length > 1 && bulkItems(toItems(group.candidates)).length ? (
                        <SelectAll
                          items={toItems(group.candidates)}
                          selected={selected}
                          disabled={busy}
                          label={t('Select all in {group}', { group: t(group.title) })}
                          onSelect={setSelected}
                        />
                      ) : null}
                      <h2>{t(group.title)}</h2>
                      {group.detail ? <Hint text={t(group.detail)} /> : null}
                      {group.candidates.length > 1 ? (
                        <span className="review-group-total">{groupTotal(group.candidates, t)}</span>
                      ) : null}
                    </div>
                  ) : null}
                  <div aria-label={group.title ? t(group.title) : label} role="group">
                    {group.candidates.map((candidate) => (
                      <CandidateRow
                        key={`${candidate.provider}:${candidate.path}`}
                        candidate={candidate}
                        target={review.target?.kind}
                        showKind={
                          review.target
                            ? kindLabel(candidate, review.target.kind) !== group.title
                            : Boolean(candidate.judgement) ||
                              (candidate.category !== 'cache' &&
                                new Set(group.candidates.map((item) => kindLabel(item))).size > 1)
                        }
                        showShared={candidate.shared && !allShared}
                        showFolder={repeated.has(candidateTitle(candidate, t))}
                        selected={selected.has(candidate.path)}
                        disabled={busy}
                        onToggle={rows.toggle}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {/* Without a choice there is nothing to do with it. Who picked an item came to remove
              something, so there the way to do it is always in view. */}
          {review.target || selected.size || recommendedPaths(shown).length ? (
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
          ) : null}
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

/** Names that more than one item has, which only their folders tell apart. */
function repeatedTitles(candidates: ReviewCandidate[], t: Translate) {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const candidate of candidates) {
    const title = candidateTitle(candidate, t);
    (seen.has(title) ? repeated : seen).add(title);
  }
  return repeated;
}

function groupTotal(candidates: ReviewCandidate[], t: Translate) {
  const size = formatBytes(
    candidates.reduce((total, { footprint }) => total + footprint.logicalBytes, 0),
  );
  const partial = candidates.some(({ footprint }) => footprint.partial);
  return `${partial ? t('{size} or more', { size }) : size} · ${countLabel(t, candidates.length, '{count} item', '{count} items')}`;
}

/** The one line under a name: what decides whether the item can go. */
function rowNote(candidate: ReviewCandidate, t: Translate) {
  if (candidate.blocked && candidate.action !== 'reviewOnly') {
    return t('Protected: {reason}', { reason: translateMessage(t, candidate.blocked) });
  }
  if (!candidate.judgement) {
    return translateMessage(t, candidate.impact);
  }
  const known = candidate.explanations?.find(({ nameOnly }) => !nameOnly);
  return known
    ? `${known.name}: ${t(known.what)}`
    : translateMessage(t, candidate.judgement.reason);
}

const CandidateRow = memo(function CandidateRow({
  candidate,
  target,
  showKind,
  showShared,
  showFolder,
  selected,
  disabled,
  onToggle,
}: {
  candidate: ReviewCandidate;
  target?: RelatedTarget['kind'];
  /** The kind says something that the group does not. */
  showKind: boolean;
  showShared: boolean;
  /** Another item has the same name. */
  showFolder: boolean;
  selected: boolean;
  disabled: boolean;
  onToggle: ToggleRow;
}) {
  const t = useTranslate();
  const { judgement, footprint } = candidate;
  const selectable = isSelectable(candidate);
  const consequences = candidate.consequences ?? [];
  const note = rowNote(candidate, t);
  const impact = translateMessage(t, candidate.impact);
  const reason = judgement ? translateMessage(t, judgement.reason) : null;
  const diskSize = footprint.partial ? null : differentDiskSize(footprint.logicalBytes, footprint);
  const folder = showFolder ? parentPath(candidate.path) : null;
  /** Its tool cleans it, or macOS keeps it. The reason is in the details. */
  const lock =
    candidate.action === 'reviewOnly' && candidate.provider === 'developerCaches'
      ? 'Review only'
      : 'Protected area';

  return (
    <ItemRow
      tooltip={candidate.path}
      leading={
        <label className="review-row-check">
          <SelectRow
            path={candidate.path}
            selected={selected}
            disabled={disabled || !selectable}
            label={`${t('Select')} ${candidate.owner} ${candidate.name}`}
            onToggle={onToggle}
          />
          {selectable ? null : <LockIcon />}
        </label>
      }
      title={<strong>{candidateTitle(candidate, t)}</strong>}
      facts={[
        showKind && t(kindLabel(candidate, target)),
        folder && leafName(folder),
        !selectable && t(lock),
      ]}
      badges={
        <>
          {/* In a list without a target every item is found by its known place. */}
          {showShared ? (
            <Badge tone="warning">{t('Shared by every project')}</Badge>
          ) : judgement || (!target && candidate.confidence === 'high') ? null : (
            <Badge tone={confidenceTones[candidate.confidence]}>
              {t(confidenceLabel(candidate))}
            </Badge>
          )}
          {consequences.map((consequence) => (
            <Badge key={consequence} tone="warning">
              {t(consequenceTexts[consequence].label)}
            </Badge>
          ))}
        </>
      }
      note={note}
      meta={<strong>{sizeLabel(candidate, t)}</strong>}
      actions={
        candidate.category === 'dustFrilState' ? null : (
          <PathActions path={candidate.path}>
            <WebSearchButton topic={webTopic(candidate, t)} />
          </PathActions>
        )
      }
      footer={
        selected && consequences.length ? (
          <StatusBanner tone="warning">
            {consequences.map((consequence) => (
              <p key={consequence}>{t(consequenceTexts[consequence].detail)}</p>
            ))}
          </StatusBanner>
        ) : null
      }
    >
      {reason && reason !== note ? <p>{reason}</p> : null}
      {candidate.explanations?.map((explanation) => (
        <ItemExplanation key={explanation.name} explanation={explanation} />
      ))}
      {judgement?.verdict === 'unknown' && !candidate.explanations?.length ? (
        <p className="muted-copy">{t('DustFril has no explanation for this item.')}</p>
      ) : null}
      {needsOwnChoice(candidate, target) && selectable ? (
        <p className="muted-copy">{t('Choose this one on its own')}</p>
      ) : null}
      {candidate.manualAction ? (
        judgement ? (
          <p>{t(candidate.manualAction)}</p>
        ) : (
          <ManualAction action={candidate.manualAction} />
        )
      ) : null}
      <dl className="kv-grid">
        {impact === note ? null : (
          <Detail label={t('What happens afterwards')} value={impact} />
        )}
        <Detail label={t('Path')} value={candidate.path} mono />
        <div className="kv-item">
          <dt>
            {t('Evidence')}
            {judgement ? null : ` (${t(confidenceLabels[candidate.confidence]).toLowerCase()})`}
          </dt>
          {candidate.evidence.map((item) => (
            <dd key={item.detail}>{translateMessage(t, item.detail)}</dd>
          ))}
        </div>
        {diskSize ? <Detail label={t('Size on disk')} value={diskSize} /> : null}
        <Detail
          label={t('Expected to free')}
          value={reclaimLabel(candidate.reclaimableBytes, t)}
        />
        <Detail label={t('Last changed')} value={formatDate(candidate.lastModifiedMs, t)} />
      </dl>
    </ItemRow>
  );
});

function webTopic(candidate: ReviewCandidate, t: Translate) {
  const { url, subject } = topicOf(candidate);
  return {
    name: candidateTitle(candidate, t),
    subject,
    pages: url ? [{ label: 'Official documentation', url }] : [],
  };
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
