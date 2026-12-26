import { describe, expect, it } from 'vitest';
import {
  recommendedPaths,
  selectionState,
  selectionTotals,
  selectMany,
  selectRange,
  withoutPaths,
  type SelectionItem,
} from './selection';

function item(path: string, changes: Partial<SelectionItem> = {}): SelectionItem {
  return {
    path,
    selectable: true,
    individualOnly: false,
    recommended: false,
    bytes: 10,
    reclaimableBytes: 10,
    partial: false,
    ...changes,
  };
}

const list = [
  item('/a', { recommended: true }),
  item('/protected', { selectable: false, recommended: true }),
  item('/risky', { individualOnly: true }),
  item('/b'),
];

describe('selecting many items', () => {
  it('never adds what is protected or needs its own decision', () => {
    expect([...selectMany(new Set(), list, true)]).toEqual(['/a', '/b']);
    expect(recommendedPaths(list)).toEqual(['/a']);
  });

  it('can be repeated and undone, and keeps what is outside', () => {
    const chosen = new Set(['/risky', '/elsewhere']);
    const all = selectMany(selectMany(chosen, list, true), list, true);
    expect([...all].sort()).toEqual(['/a', '/b', '/elsewhere', '/risky']);
    expect([...selectMany(all, list, false)]).toEqual(['/elsewhere']);
  });

  it('tells none, some, and all apart', () => {
    expect(selectionState(list, new Set())).toBe('none');
    expect(selectionState(list, new Set(['/risky']))).toBe('some');
    expect(selectionState(list, new Set(['/a']))).toBe('some');
    expect(selectionState(list, new Set(['/a', '/b']))).toBe('all');
    expect(selectionState([list[1]], new Set())).toBe('none');
  });

  it('selects a range in either direction without risky items between', () => {
    const range = (from: string | null, to: string) => [...selectRange(new Set(), list, from, to, true)];
    expect(range('/a', '/b')).toEqual(['/a', '/b']);
    expect(range('/b', '/a')).toEqual(['/a', '/b']);
    // The clicked row itself is the user's own decision.
    expect(range('/a', '/risky')).toEqual(['/a', '/risky']);
    // The start of the range is gone or hidden.
    expect(range('/gone', '/b')).toEqual(['/b']);
    expect(range(null, '/b')).toEqual(['/b']);
  });
});

describe('totals of a selection', () => {
  it('count a folder and what is inside it once', () => {
    const nested = [item('/p', { bytes: 100 }), item('/p/target'), item('/p-other'), item('/p/a/b')];
    const all = new Set(nested.map(({ path }) => path));
    expect(selectionTotals(nested, all)).toMatchObject({ count: 4, bytes: 110 });
    expect(selectionTotals(nested, new Set(['/p/target', '/p/a/b'])).bytes).toBe(20);
  });

  it('never show an unknown estimate as zero', () => {
    const items = [item('/a'), item('/b', { reclaimableBytes: null, partial: true })];
    expect(selectionTotals(items, new Set(['/a', '/b']))).toMatchObject({
      reclaimableBytes: 10,
      withoutEstimate: 1,
      incomplete: 1,
    });
  });
});

it('takes out what is gone with everything inside it', () => {
  const paths = ['/p', '/p/target', '/p-other', 'C:\\p\\x'].map((path) => ({ path }));
  expect(withoutPaths(paths, ['/p', 'C:\\p']).map(({ path }) => path)).toEqual(['/p-other']);
});
