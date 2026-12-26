import { useLayoutEffect, useRef, type ReactNode } from 'react';

type DialogProps = {
  /** Id of the element that names the dialog. */
  labelledBy: string;
  /** Asks for a decision that can lose something or change what is sent. */
  alert?: boolean;
  danger?: boolean;
  className?: string;
  /** Nothing can be dismissed while the work of the dialog runs. */
  locked?: boolean;
  onClose: () => void;
  children: ReactNode;
};

/** Open dialogs, the topmost last. Only that one reacts to the keyboard. */
const openDialogs: HTMLElement[] = [];

/**
 * The frame of every dialog. It holds the focus, closes with Escape, and gives
 * the focus back. An element with `data-autofocus` gets the focus first, which
 * is the safe choice in a dialog about something that cannot be undone.
 */
export function Dialog(props: DialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;

  // Before the page is shown, so that no key can still reach what is behind it.
  useLayoutEffect(() => {
    if (!dialogRef.current) {
      return;
    }
    const dialog: HTMLElement = dialogRef.current;
    const previous = document.activeElement as HTMLElement | null;
    openDialogs.push(dialog);
    (dialog.querySelector<HTMLElement>('[data-autofocus]:not(:disabled)') ?? dialog).focus();

    function onKeyDown(event: KeyboardEvent) {
      if (openDialogs[openDialogs.length - 1] !== dialog) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (!latest.current.locked) {
          latest.current.onClose();
        }
      } else if (event.key === 'Tab') {
        keepFocusInside(event, dialog);
      }
    }
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      openDialogs.splice(openDialogs.indexOf(dialog), 1);
      previous?.focus?.();
    };
  }, []);

  return (
    <div className="dialog-backdrop">
      <div
        ref={dialogRef}
        role={props.alert ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={props.labelledBy}
        tabIndex={-1}
        className={['cleanup-dialog', props.danger ? 'cleanup-dialog-danger' : '', props.className]
          .filter(Boolean)
          .join(' ')}
      >
        {props.children}
      </div>
    </div>
  );
}

function keepFocusInside(event: KeyboardEvent, dialog: HTMLElement) {
  const focusable = dialog.querySelectorAll<HTMLElement>(
    'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], summary',
  );
  if (!focusable.length) {
    event.preventDefault();
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  if (!dialog.contains(active)) {
    event.preventDefault();
    first.focus();
  } else if (event.shiftKey && (active === first || active === dialog)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}
