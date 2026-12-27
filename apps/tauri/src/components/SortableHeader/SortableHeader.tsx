import type { ReactNode } from 'react';
import { useTranslate } from '../../i18n/language';
import type { SortDirection } from '../../model/sorting';

type SortableHeaderProps = {
  /** A dictionary key. */
  label: string;
  active: boolean;
  direction: SortDirection;
  align?: 'left' | 'right';
  onSort: () => void;
  /** The bar that changes the width of the column. */
  resizer?: ReactNode;
};

export function SortableHeader(props: SortableHeaderProps) {
  const t = useTranslate();
  const label = t(props.label);
  return (
    <div
      role="columnheader"
      aria-sort={props.active ? (props.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type="button"
        className={`sortable-header${props.align === 'right' ? ' sortable-header-right' : ''}`}
        aria-label={label}
        title={t('Sort by {column}', { column: label })}
        onClick={props.onSort}
      >
        <span>{label}</span>
        {props.active ? (
          <span className="sort-indicator" aria-hidden="true">
            {props.direction === 'asc' ? '↑' : '↓'}
          </span>
        ) : null}
      </button>
      {props.resizer}
    </div>
  );
}
