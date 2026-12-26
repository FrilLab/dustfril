import { useState } from 'react';
import { useTranslate } from '../i18n/language';
import { translateMessage } from '../i18n/messages';
import { openTrash } from '../lib/tauri';
import { Button } from './ui/Button';

/** Shows the Trash of the system. Emptying it stays with the user. */
export function OpenTrashButton() {
  const t = useTranslate();
  const [error, setError] = useState<string | null>(null);

  function open() {
    setError(null);
    openTrash().catch((invokeError) => setError(String(invokeError)));
  }

  return (
    <>
      {error ? (
        <small className="put-back-error" role="alert">
          {translateMessage(t, error)}
        </small>
      ) : null}
      <Button variant="secondary" size="sm" onClick={open}>
        {t('Open Trash')}
      </Button>
    </>
  );
}
