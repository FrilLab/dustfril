import { useState } from 'react';
import {
  recommendedPaths,
  reviewSelectionItem,
  type SelectionItem,
} from '../../model/selection';
import type { Review } from '../../types/review';

export type ReviewSort = 'size' | 'name' | 'modified';

/** What the user set up in a list. It outlives a cleanup and a page change. */
export type ListState = {
  selected: ReadonlySet<string>;
  setSelected: (selected: ReadonlySet<string>) => void;
  search: string;
  setSearch: (search: string) => void;
  sort: ReviewSort;
  setSort: (sort: ReviewSort) => void;
};

/**
 * Keeps the selection of a list by path. A new scan starts with what Core
 * recommends. A review that continues the last one keeps the choices of the
 * user and never adds any.
 */
export function useListState(review: Review | null): ListState {
  const [selection, setSelection] = useState(() => initial(review));
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<ReviewSort>('size');

  let current = selection;
  // An effect would run after the new review is on screen, still with the
  // selection of the previous one.
  if (selection.review !== review) {
    current = follow(selection, review);
    setSelection(current);
  }

  return {
    selected: current.selected,
    setSelected: (selected) => setSelection((known) => ({ ...known, selected })),
    search,
    setSearch,
    sort,
    setSort,
  };
}

type Selection = { review: Review | null; selected: ReadonlySet<string> };

function initial(review: Review | null): Selection {
  return { review, selected: new Set(recommendedPaths(itemsOf(review))) };
}

function follow(previous: Selection, review: Review | null): Selection {
  const known = previous.review?.id;
  if (!review || (review.id !== known && (!review.continues || review.continues !== known))) {
    return initial(review);
  }
  const available = new Set(
    itemsOf(review)
      .filter(({ selectable }) => selectable)
      .map(({ path }) => path),
  );
  return {
    review,
    selected: new Set([...previous.selected].filter((path) => available.has(path))),
  };
}

function itemsOf(review: Review | null): SelectionItem[] {
  return review?.candidates.map((candidate) => reviewSelectionItem(candidate)) ?? [];
}
