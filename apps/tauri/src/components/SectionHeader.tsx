import { useState, type ReactNode } from 'react';
import { useTranslate } from '../i18n/language';
import { formatCount } from '../lib/format';
import { ChevronDownIcon } from './icons';
import { Badge, type BadgeTone } from './ui/Badge';
import { Hint } from './ui/IconButton';

/** Title of a part of a page, with its explanation behind the question mark. */
export function SectionHeader({
  id,
  title,
  hint,
  meta,
  children,
}: {
  id?: string;
  title: string;
  hint?: string;
  meta?: ReactNode;
  /** Actions for this part. */
  children?: ReactNode;
}) {
  const t = useTranslate();
  return (
    <div className="view-section-header">
      <div className="title-with-hint">
        <h2 id={id}>{t(title)}</h2>
        {hint ? <Hint text={t(hint)} /> : null}
        {children}
      </div>
      {meta ? <span className="view-section-meta">{meta}</span> : null}
    </div>
  );
}

/** A longer list would push everything below it out of view. */
const SHORT_LIST = 5;

/** How many rows there are of a kind, such as a risk. The label is a dictionary key. */
export type RowCount = { label: string; tone: BadgeTone; count: number };

/** Counts rows by kind, in the order of the kinds. Kinds without a row are left out. */
export function countRows<Kind extends string>(
  rows: Kind[],
  kinds: readonly Kind[],
  tone: (kind: Kind) => BadgeTone,
): RowCount[] {
  return kinds
    .map((kind) => ({
      label: kind,
      tone: tone(kind),
      count: rows.filter((row) => row === kind).length,
    }))
    .filter(({ count }) => count > 0);
}

/**
 * A list of a page with several lists. A long one starts closed, and its line
 * says how many rows there are of each risk.
 */
export function FoldSection({
  id,
  title,
  hint,
  rows,
  counts = [],
  meta,
  mark,
  notice,
  children,
}: {
  id: string;
  title: string;
  hint?: string;
  /** Without rows there is nothing to close, and the children say why. */
  rows: number;
  counts?: RowCount[];
  meta?: ReactNode;
  /** Shown beside the title. */
  mark?: ReactNode;
  /** What limits the list. It stays in view while the list is closed. */
  notice?: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslate();
  /** Null until the user decides. */
  const [choice, setChoice] = useState<boolean | null>(null);
  const open = rows === 0 || (choice ?? rows <= SHORT_LIST);
  return (
    <section className="view-section" aria-labelledby={id}>
      <div className={`view-section-header${rows ? ' fold-header' : ''}`}>
        <div className="title-with-hint">
          {rows ? (
            <>
              <h2 id={id}>
                <button type="button" aria-expanded={open} onClick={() => setChoice(!open)}>
                  <ChevronDownIcon />
                  {t(title)}
                </button>
              </h2>
              <span className="fold-count">{formatCount(rows)}</span>
            </>
          ) : (
            <h2 id={id}>{t(title)}</h2>
          )}
          {hint ? <Hint text={t(hint)} /> : null}
          {mark}
          {counts.map(({ label, tone, count }) => (
            <Badge key={label} tone={tone}>
              {t(label)} {formatCount(count)}
            </Badge>
          ))}
        </div>
        {meta ? <span className="view-section-meta">{meta}</span> : null}
      </div>
      {notice}
      {open ? children : null}
    </section>
  );
}

/** The few numbers of a result, in one line. */
export function SummaryLine({
  label,
  items,
}: {
  label: string;
  items: Array<{ label: string; value: ReactNode }>;
}) {
  const t = useTranslate();
  return (
    <section aria-label={t(label)}>
      <dl className="summary-line" aria-live="polite">
        {items.map((item) => (
          <div key={item.label}>
            <dt>{t(item.label)}</dt>
            <dd>{item.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
