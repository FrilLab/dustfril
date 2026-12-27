import { useCallback, useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslate } from '../i18n/language';
import { formatBytes, formatCount } from '../lib/format';
import {
  bulkItems,
  recommendedPaths,
  selectionState,
  selectionTotals,
  selectMany,
  selectRange,
  type SelectionItem,
  type SelectionState,
} from '../model/selection';
import type { DeleteMode } from '../types/workflow';
import { Button } from './ui/Button';

type Select = (selected: ReadonlySet<string>) => void;

/** Marks the checkbox of a row, so that the keyboard can move between rows. */
const ROW = 'data-selection-row';

function CheckAll(props: {
  state: SelectionState;
  label: string;
  disabled: boolean;
  onChange: (on: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = props.state === 'some';
    }
  }, [props.state]);
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={props.state === 'all'}
      disabled={props.disabled}
      aria-label={props.label}
      onChange={() => props.onChange(props.state !== 'all')}
    />
  );
}

/** The checkbox above a list or a group. It never adds an item on its own risk. */
export function SelectAll(props: {
  /** What the checkbox stands for: the shown rows, or one group of them. */
  items: SelectionItem[];
  selected: ReadonlySet<string>;
  label: string;
  disabled: boolean;
  onSelect: Select;
}) {
  const state = selectionState(props.items, props.selected);
  return (
    <CheckAll
      state={state}
      label={props.label}
      disabled={props.disabled || (state === 'none' && !bulkItems(props.items).length)}
      onChange={(on) => props.onSelect(selectMany(props.selected, props.items, on))}
    />
  );
}

/**
 * Click, Shift-click, and keyboard for the rows of one list. `shown` holds the
 * rows in the order they are on screen.
 */
export function useRowSelection(
  shown: SelectionItem[],
  selected: ReadonlySet<string>,
  onSelect: Select,
) {
  const lastRef = useRef<string | null>(null);

  const latestRef = useRef({ shown, selected, onSelect });
  latestRef.current = { shown, selected, onSelect };

  // Stays the same, so that only rows whose selection changes are drawn again.
  const toggle = useCallback((path: string, extend: boolean) => {
    const latest = latestRef.current;
    const from = extend ? lastRef.current : null;
    const on = !latest.selected.has(path);
    latest.onSelect(selectRange(latest.selected, latest.shown, from, path, on));
    lastRef.current = path;
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const target = event.target as HTMLElement;
    const isText = target.matches('textarea, select, input:not([type="checkbox"])');
    if (isText || event.altKey) {
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      onSelect(selectMany(selected, shown, true));
      return;
    }
    if ((event.key !== 'ArrowDown' && event.key !== 'ArrowUp') || !target.hasAttribute(ROW)) {
      return;
    }
    const rows = [
      ...event.currentTarget.querySelectorAll<HTMLInputElement>(`[${ROW}]:not(:disabled)`),
    ];
    const next =
      rows[rows.indexOf(target as HTMLInputElement) + (event.key === 'ArrowDown' ? 1 : -1)];
    event.preventDefault();
    if (!next) {
      return;
    }
    next.focus();
    const from = target.getAttribute(ROW);
    const to = next.getAttribute(ROW);
    if (event.shiftKey && from && to) {
      onSelect(selectRange(selected, shown, from, to, true));
      lastRef.current = to;
    }
  }

  return { onKeyDown, toggle };
}

export type ToggleRow = (path: string, extend: boolean) => void;

/** The checkbox of one row. Shift extends the selection from the last one. */
export function SelectRow(props: {
  path: string;
  label: string;
  selected: boolean;
  disabled: boolean;
  title?: string;
  onToggle: ToggleRow;
}) {
  return (
    <input
      {...{ [ROW]: props.path }}
      type="checkbox"
      checked={props.selected}
      disabled={props.disabled}
      title={props.title}
      aria-label={props.label}
      // A checkbox changes on click, which also says whether Shift is held.
      onChange={(event) =>
        props.onToggle(props.path, (event.nativeEvent as MouseEvent).shiftKey === true)
      }
      onClick={(event) => event.stopPropagation()}
    />
  );
}

type SelectionBarProps = {
  /** Everything in the list, also what a filter hides. */
  items: SelectionItem[];
  /** What the filter leaves. */
  shown: SelectionItem[];
  selected: ReadonlySet<string>;
  onSelect: Select;
  mode: DeleteMode;
  onModeChange: (mode: DeleteMode) => void;
  busy: boolean;
  /** Another way to select items, beside the others. */
  goal?: ReactNode;
  /** Receives the selected paths that are shown, and no others. */
  onReview: (paths: string[]) => void;
};

/** What is selected, what removing it brings, and the way to the review. */
export function SelectionBar(props: SelectionBarProps) {
  const t = useTranslate();
  const { items, shown, selected } = props;
  const isFiltered = shown.length < items.length;
  const totals = selectionTotals(shown, selected);
  const hidden = isFiltered ? selectionTotals(items, selected).count - totals.count : 0;
  const recommended = recommendedPaths(shown);
  const all = bulkItems(items);
  const isAnySelected = totals.count + hidden > 0;

  return (
    <div className="workspace-controls selection-bar">
      <div className="selection-tools">
        {recommended.length ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={props.busy}
            onClick={() => props.onSelect(new Set(recommended))}
          >
            {t('Select recommended')}
          </Button>
        ) : null}
        {isFiltered ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={props.busy || !all.length}
            title={t('Also selects items that the filter hides')}
            onClick={() => props.onSelect(selectMany(selected, items, true))}
          >
            {t('Select all {count} in the list', { count: formatCount(all.length) })}
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="sm"
          disabled={props.busy || !isAnySelected}
          onClick={() => props.onSelect(new Set())}
        >
          {t('Clear selection')}
        </Button>
        {props.goal}
      </div>

      <div className="cleanup-selection-summary">
        <span className="selection-totals" aria-live="polite">
          <span>
            {t('{count} selected', { count: formatCount(totals.count) })} · {formatBytes(totals.bytes)}
          </span>
          {totals.count ? (
            <small>
              {[
                totals.withoutEstimate < totals.count
                  ? t('About {size} can be freed', { size: formatBytes(totals.reclaimableBytes) })
                  : null,
                totals.withoutEstimate
                  ? t('{count} without an estimate', { count: totals.withoutEstimate })
                  : null,
                totals.incomplete
                  ? t('{count} not fully measured', { count: totals.incomplete })
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </small>
          ) : null}
          {hidden ? (
            <small className="selection-hidden">
              {t('{count} more selected items are hidden by the filter and stay untouched', {
                count: formatCount(hidden),
              })}
            </small>
          ) : null}
        </span>
        <div className="mode-toggle" role="group" aria-label={t('Cleanup mode')}>
          {(['Trash', 'Permanent'] as const).map((mode) => {
            const active = props.mode === mode;
            return (
              <button
                key={mode}
                type="button"
                className={
                  active
                    ? `mode-active${mode === 'Permanent' ? ' mode-active-danger' : ''}`
                    : undefined
                }
                aria-pressed={active}
                disabled={props.busy}
                onClick={() => props.onModeChange(mode)}
              >
                {t(mode === 'Trash' ? 'Move to Trash' : 'Delete permanently')}
              </button>
            );
          })}
        </div>
        <Button
          variant={props.mode === 'Permanent' ? 'danger' : 'primary'}
          size="sm"
          disabled={props.busy || !totals.count}
          onClick={() =>
            props.onReview(shown.filter(({ path }) => selected.has(path)).map(({ path }) => path))
          }
        >
          {t('Review cleanup')}
        </Button>
      </div>
    </div>
  );
}
