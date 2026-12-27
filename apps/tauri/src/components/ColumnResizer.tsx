import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslate } from '../i18n/language';

const KEY_STEP = 16;
/** The first column takes what the others leave, but never less than this. */
const FIRST_COLUMN_MINIMUM = 150;

type ColumnResizerProps = {
  /** Name of the column to the right of the bar, as a dictionary key. */
  label: string;
  width: number;
  minimum: number;
  onChange: (width: number) => void;
  onReset: () => void;
};

/**
 * The bar at the left edge of a column. The first column of the table grows or
 * shrinks by the same amount, so the edge stays under the pointer.
 */
export function ColumnResizer({ label, width, minimum, onChange, onReset }: ColumnResizerProps) {
  const t = useTranslate();
  const column = t(label);
  const drag = useRef<{ x: number; width: number; maximum: number } | null>(null);

  function maximumFor(bar: HTMLElement) {
    const first = bar.closest('[role="row"]')?.firstElementChild;
    const spare = (first?.getBoundingClientRect().width ?? 0) - FIRST_COLUMN_MINIMUM;
    return width + Math.max(0, spare);
  }

  const change = (next: number, maximum: number) =>
    onChange(Math.round(Math.max(minimum, Math.min(next, maximum))));

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, width, maximum: maximumFor(event.currentTarget) };
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    if (drag.current) {
      change(drag.current.width - (event.clientX - drag.current.x), drag.current.maximum);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const step = { ArrowLeft: KEY_STEP, ArrowRight: -KEY_STEP }[event.key];
    if (step) {
      event.preventDefault();
      change(width + step, maximumFor(event.currentTarget));
    }
  }

  const stop = () => {
    drag.current = null;
  };

  return (
    <span
      className="column-resizer"
      role="separator"
      aria-orientation="vertical"
      aria-label={t('Resize {column}', { column })}
      aria-valuenow={width}
      aria-valuemin={minimum}
      title={t('Drag to change the width. Double-click to reset it.')}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
    />
  );
}
