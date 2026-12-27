import type { ReactNode } from 'react';
import { ChevronDownIcon } from './icons';

type ItemRowProps = {
  title: ReactNode;
  /** A few words beside the name, in small type. */
  facts?: ReactNode[];
  /** Only what the user should notice on the closed row. */
  badges?: ReactNode;
  /** One line that decides most. It is cut off until the row is open. */
  note?: ReactNode;
  /** The size, the risk, or the state, at the end of the row. */
  meta?: ReactNode;
  /** Shown while the row is in use. */
  actions?: ReactNode;
  /** A checkbox, or what stands in its place. */
  leading?: ReactNode;
  tooltip?: string;
  /** Always shown below the row. */
  footer?: ReactNode;
  /** Starts open, for a row that is the whole result. */
  open?: boolean;
  /** The rest, behind a press on the row. */
  children?: ReactNode;
};

/** One item of a list: its name, one line below it, and what it comes to. */
export function ItemRow(props: ItemRowProps) {
  const text = (
    <>
      <span className="review-row-title">
        {props.children ? <ChevronDownIcon /> : null}
        {props.title}
        {props.facts?.map((fact, index) => (fact ? <small key={index}>{fact}</small> : null))}
        {props.badges}
      </span>
      {props.note ? <span className="review-row-note">{props.note}</span> : null}
    </>
  );
  return (
    <article className={`review-row${props.leading ? ' review-row-selectable' : ''}`}>
      {props.leading}
      {props.children ? (
        <details className="review-row-main" open={props.open}>
          <summary title={props.tooltip}>{text}</summary>
          <div className="review-row-details">{props.children}</div>
        </details>
      ) : (
        <div className="review-row-main review-row-plain" title={props.tooltip}>
          {text}
        </div>
      )}
      {props.actions ? <span className="review-row-actions">{props.actions}</span> : null}
      {props.meta ? <span className="review-row-meta">{props.meta}</span> : null}
      {props.footer ? <div className="review-row-footer">{props.footer}</div> : null}
    </article>
  );
}
