import type { RelatedTarget, ReviewCandidate } from '../types/review';
import type { CleanupCandidate } from '../types/workflow';
import { isSelectable } from './review';

/**
 * One row that can be cleaned. Items are named by path, because the identity
 * of a candidate has no meaning outside its review.
 */
export type SelectionItem = {
  path: string;
  /** Policy allows removing it. */
  selectable: boolean;
  /** Selecting many items at once leaves it out. */
  individualOnly: boolean;
  recommended: boolean;
  bytes: number;
  /** Unknown is `null` and never zero. */
  reclaimableBytes: number | null;
  /** Something in it could not be measured. */
  partial: boolean;
};

export type SelectionState = 'none' | 'some' | 'all';

/**
 * Who picked an application came to remove it. So what provably belongs to it
 * can be selected at once there. The review still asks about each kind.
 */
export function needsOwnChoice(candidate: ReviewCandidate, target?: RelatedTarget['kind']) {
  return Boolean(
    candidate.individualOnly && !(target === 'application' && candidate.confidence === 'high'),
  );
}

export function reviewSelectionItem(
  candidate: ReviewCandidate,
  target?: RelatedTarget['kind'],
): SelectionItem {
  return {
    path: candidate.path,
    selectable: isSelectable(candidate),
    individualOnly: needsOwnChoice(candidate, target),
    recommended: candidate.selectedByDefault,
    bytes: candidate.footprint.logicalBytes,
    reclaimableBytes: candidate.reclaimableBytes,
    partial: candidate.footprint.partial,
  };
}

export function artifactSelectionItem(candidate: CleanupCandidate): SelectionItem {
  return {
    path: candidate.path,
    selectable: !candidate.blocked,
    individualOnly: candidate.individualOnly ?? false,
    recommended: candidate.selectedByDefault,
    bytes: candidate.sizeBytes,
    reclaimableBytes: candidate.reclaimableBytes ?? null,
    partial: candidate.partial ?? false,
  };
}

/** Items that selecting everything, a group, or a range may add. */
export function bulkItems(items: SelectionItem[]) {
  return items.filter((item) => item.selectable && !item.individualOnly);
}

export function recommendedPaths(items: SelectionItem[]) {
  return items.filter((item) => item.selectable && item.recommended).map(({ path }) => path);
}

/** What a checkbox above `items` shows. An item chosen on its own counts too. */
export function selectionState(
  items: SelectionItem[],
  selected: ReadonlySet<string>,
): SelectionState {
  const bulk = bulkItems(items);
  if (bulk.length && bulk.every(({ path }) => selected.has(path))) {
    return 'all';
  }
  return items.some(({ path }) => selected.has(path)) ? 'some' : 'none';
}

/** Adds what may be added at once, or takes every one of `items` out. */
export function selectMany(
  selected: ReadonlySet<string>,
  items: SelectionItem[],
  on: boolean,
): ReadonlySet<string> {
  const next = new Set(selected);
  if (on) {
    bulkItems(items).forEach(({ path }) => next.add(path));
  } else {
    items.forEach(({ path }) => next.delete(path));
  }
  return next;
}

/**
 * Selects from the last changed row to this one, in the shown order. The row
 * that was clicked follows the click even when it must be chosen on its own.
 */
export function selectRange(
  selected: ReadonlySet<string>,
  shown: SelectionItem[],
  from: string | null,
  to: string,
  on: boolean,
): ReadonlySet<string> {
  const start = shown.findIndex(({ path }) => path === from);
  const end = shown.findIndex(({ path }) => path === to);
  const next = new Set(
    start < 0 || end < 0
      ? selected
      : selectMany(selected, shown.slice(Math.min(start, end), Math.max(start, end) + 1), on),
  );
  if (on) {
    next.add(to);
  } else {
    next.delete(to);
  }
  return next;
}

/** Whether `path` is inside `folder`, on either kind of path separator. */
export function isInside(path: string, folder: string) {
  return path.startsWith(`${folder}/`) || path.startsWith(`${folder}\\`);
}

/** Totals of a selection. An item inside a selected folder counts once. */
export function selectionTotals(items: SelectionItem[], selected: ReadonlySet<string>) {
  const chosen = items.filter(({ path }) => selected.has(path));
  // A folder sorts directly before everything inside it.
  const sorted = [...chosen].sort((left, right) => (pathKey(left) < pathKey(right) ? -1 : 1));
  const outermost: SelectionItem[] = [];
  for (const item of sorted) {
    const last: SelectionItem | undefined = outermost[outermost.length - 1];
    if (!last || !isInside(item.path, last.path)) {
      outermost.push(item);
    }
  }
  return {
    count: chosen.length,
    bytes: outermost.reduce((total, item) => total + item.bytes, 0),
    reclaimableBytes: outermost.reduce((total, item) => total + (item.reclaimableBytes ?? 0), 0),
    /** Items whose freed space is not known, so the estimate leaves them out. */
    withoutEstimate: outermost.filter((item) => item.reclaimableBytes === null).length,
    incomplete: outermost.filter((item) => item.partial).length,
  };
}

/** A separator sorts before every other character, as if names ended there. */
function pathKey({ path }: SelectionItem) {
  return path.replace(/[/\\]/g, '\u0000');
}

/** Leaves out what is gone, with everything that was inside it. */
export function withoutPaths<T extends { path: string }>(items: T[], gone: string[]) {
  const removed = new Set(gone);
  return items.filter(
    ({ path }) => !removed.has(path) && !gone.some((folder) => isInside(path, folder)),
  );
}

/** Whether a result names `path` or something inside it anywhere. */
export function mentionsPath(result: unknown, path: string): boolean {
  if (typeof result === 'string') {
    return result === path || isInside(result, path);
  }
  return (
    typeof result === 'object' &&
    result !== null &&
    Object.values(result).some((value) => mentionsPath(value, path))
  );
}
