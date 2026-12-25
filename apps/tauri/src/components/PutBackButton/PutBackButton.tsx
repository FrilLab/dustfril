import { useState } from 'react';
import { useTranslate } from '../../i18n/language';
import { translateMessage } from '../../i18n/messages';
import { putBackFromTrash } from '../../lib/tauri';
import { Button } from '../ui/Button';

type PutBackButtonProps = {
  recordId: string;
  /** Position of the item in the record. */
  item: number;
  path: string;
  onPutBack?: () => void;
};

/** Returns one item from the Trash to its old place, or says why it cannot. */
export function PutBackButton({ recordId, item, path, onPutBack }: PutBackButtonProps) {
  const t = useTranslate();
  const [state, setState] = useState<'idle' | 'running' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setState('running');
    setError(null);
    try {
      await putBackFromTrash(recordId, item);
      setState('done');
      onPutBack?.();
    } catch (invokeError) {
      setError(String(invokeError));
      setState('idle');
    }
  }

  return (
    <div className="put-back" aria-live="polite">
      {state === 'done' ? (
        <small>{t('Back at its old place')}</small>
      ) : (
        <Button
          variant="secondary"
          size="xs"
          onClick={() => void run()}
          disabled={state === 'running'}
          aria-label={t('Put back {path}', { path })}
        >
          {t(state === 'running' ? 'Putting back…' : 'Put back')}
        </Button>
      )}
      {error ? <small className="put-back-error">{translateMessage(t, error)}</small> : null}
    </div>
  );
}
