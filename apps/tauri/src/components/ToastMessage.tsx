import { useEffect, useState } from 'react';
import { useTranslate } from '../i18n/language';
import { hideToast, useToast } from '../model/toast';
import { CloseIcon } from './icons';
import { IconButton } from './ui/IconButton';

const SHOWN_MS = 4_500;

/** The latest message about something that just happened. It lies over the page,
 * so that nothing moves when it goes, and it waits while it is pointed at. */
export function ToastMessage() {
  const t = useTranslate();
  const toast = useToast();
  const [held, setHeld] = useState(false);
  const id = toast?.id;

  useEffect(() => {
    if (id === undefined || held) {
      return;
    }
    const timer = window.setTimeout(hideToast, SHOWN_MS);
    return () => window.clearTimeout(timer);
  }, [id, held]);

  function close() {
    setHeld(false);
    hideToast();
  }

  // The region is always there, since screen readers only follow a known one.
  return (
    <div className="toast-region" role="status">
      {toast ? (
        <div
          key={toast.id}
          className="toast"
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
        >
          <span>{t(toast.text)}</span>
          <IconButton label={t('Close')} icon={<CloseIcon />} onClick={close} />
        </div>
      ) : null}
    </div>
  );
}
