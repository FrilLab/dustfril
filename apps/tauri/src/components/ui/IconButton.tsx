import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { QuestionIcon } from '../icons';
import { Button, type ButtonProps } from './Button';

const DELAY_MS = 350;
const GAP = 6;

type IconButtonProps = Omit<ButtonProps, 'aria-label' | 'children' | 'title'> & {
  /** Says what the button does. Shown on hover and on keyboard focus. */
  label: string;
  /** Added for screen readers, which meet many buttons with the same label. */
  about?: string;
  icon: ReactNode;
};

/** A secondary action that repeats on many rows. Main actions keep their text. */
export function IconButton({ label, about, icon, className, ...props }: IconButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const tooltip = useTooltip(ref);

  return (
    <>
      <Button
        ref={ref}
        variant="ghost"
        {...props}
        size="icon"
        className={['icon-button', className].filter(Boolean).join(' ')}
        aria-label={about ? `${label} ${about}` : label}
        onPointerEnter={tooltip.showLater}
        onPointerLeave={tooltip.hide}
        onPointerDown={tooltip.hide}
        onFocus={(event) => {
          if (event.currentTarget.matches(':focus-visible')) {
            tooltip.show();
          }
        }}
        onBlur={tooltip.hide}
      >
        {icon}
      </Button>
      {tooltip.open ? <Tooltip trigger={ref} label={label} /> : null}
    </>
  );
}

/** An explanation beside a title. Never the only place of a warning. */
export function Hint({ text }: { text: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const tooltip = useTooltip(ref);

  return (
    <>
      <button
        ref={ref}
        type="button"
        className="hint"
        aria-label={text}
        onPointerEnter={tooltip.show}
        onPointerLeave={tooltip.hide}
        onClick={tooltip.show}
        onFocus={tooltip.show}
        onBlur={tooltip.hide}
      >
        <QuestionIcon />
      </button>
      {tooltip.open ? <Tooltip trigger={ref} label={text} /> : null}
    </>
  );
}

/** Text that explains itself further on hover, click, and keyboard focus. */
export function Explained({
  text,
  className,
  children,
}: {
  text: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const tooltip = useTooltip(ref);

  return (
    <>
      <button
        ref={ref}
        type="button"
        className={['explained', className].filter(Boolean).join(' ')}
        aria-description={text}
        onPointerEnter={tooltip.showLater}
        onPointerLeave={tooltip.hide}
        onClick={tooltip.show}
        onFocus={(event) => event.currentTarget.matches(':focus-visible') && tooltip.show()}
        onBlur={tooltip.hide}
      >
        {children}
      </button>
      {tooltip.open ? <Tooltip trigger={ref} label={text} /> : null}
    </>
  );
}

export function useTooltip(trigger: React.RefObject<HTMLElement | null>) {
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const hide = () => {
    window.clearTimeout(timer.current);
    setOpen(false);
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) {
      return;
    }
    // A tooltip must never stay behind when its button moves away.
    const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && hide();
    window.addEventListener('scroll', hide, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, trigger]);

  return {
    open,
    hide,
    show: () => setOpen(true),
    showLater: () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setOpen(true), DELAY_MS);
    },
  };
}

export function Tooltip({
  trigger,
  label,
  x,
}: {
  trigger: React.RefObject<HTMLElement | null>;
  label: ReactNode;
  /** Where on a wide trigger it points. Its middle by default. */
  x?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const tooltip = ref.current;
    const button = trigger.current?.getBoundingClientRect();
    if (!tooltip || !button) {
      return;
    }
    const { width, height } = tooltip.getBoundingClientRect();
    const left = (x ?? button.left + button.width / 2) - width / 2;
    const above = button.top - height - GAP;
    tooltip.style.left = `${Math.max(GAP, Math.min(left, window.innerWidth - width - GAP))}px`;
    tooltip.style.top = `${above >= GAP ? above : button.bottom + GAP}px`;
  }, [trigger, label, x]);

  // The button has the same text as its name, so it is not read twice.
  return createPortal(
    <span ref={ref} className="tooltip" aria-hidden="true">
      {label}
    </span>,
    document.body,
  );
}
