import { createContext, useContext, useState } from 'react';
import { useTranslate } from '../../i18n/language';
import { translateMessage } from '../../i18n/messages';
import { putBackFromTrash } from '../../lib/tauri';
import type { PutBackChoice, PutBackOutcome } from '../../types/workflow';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';

/** Tells the pages that something is at its old place again. */
export const PutBackContext = createContext<() => void>(() => undefined);

type PutBackButtonProps = {
  recordId: string;
  /** Position of the item in the record. */
  item: number;
  path: string;
};

/**
 * Returns one item from the Trash to its old place. When that place is taken or
 * its folder is gone, the user decides. Nothing is ever replaced.
 */
export function PutBackButton({ recordId, item, path }: PutBackButtonProps) {
  const t = useTranslate();
  const onPutBack = useContext(PutBackContext);
  const [running, setRunning] = useState(false);
  const [place, setPlace] = useState<string | null>(null);
  const [conflict, setConflict] = useState<PutBackOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(choice?: PutBackChoice) {
    setConflict(null);
    setRunning(true);
    setError(null);
    try {
      const outcome = await putBackFromTrash(recordId, item, choice);
      if (outcome.status === 'restored') {
        setPlace(outcome.path);
        onPutBack();
      } else {
        setConflict(outcome);
      }
    } catch (invokeError) {
      setError(String(invokeError));
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="put-back" aria-live="polite">
      {place !== null ? (
        <small>
          {place === path
            ? t('Back at its old place')
            : t('Put back as {path}', { path: place })}
        </small>
      ) : (
        <Button
          variant="secondary"
          size="xs"
          onClick={() => void run()}
          disabled={running}
          aria-label={t('Put back {path}', { path })}
        >
          {t(running ? 'Putting back…' : 'Put back')}
        </Button>
      )}
      {error ? <small className="put-back-error">{translateMessage(t, error)}</small> : null}
      {conflict ? (
        <PutBackConflict
          conflict={conflict}
          onCancel={() => setConflict(null)}
          onChoose={(choice) => void run(choice)}
        />
      ) : null}
    </div>
  );
}

function PutBackConflict(props: {
  conflict: PutBackOutcome;
  onCancel: () => void;
  onChoose: (choice: PutBackChoice) => void;
}) {
  const t = useTranslate();
  const occupied = props.conflict.status === 'occupied';
  return (
    <Dialog alert labelledBy="put-back-title" onClose={props.onCancel}>
      <h2 id="put-back-title">
        {t(occupied ? 'Something else is there now' : 'The old folder is gone')}
      </h2>
      <p className="dialog-copy">
        {t(
          occupied
            ? 'Another item is at the old place. DustFril never replaces it. The item from the Trash can go beside it under another name.'
            : 'The folder that held this item does not exist anymore. DustFril can create it again and put the item there.',
        )}
      </p>
      <p className="dialog-copy mono" title={props.conflict.path}>
        {props.conflict.path}
      </p>
      <div className="dialog-actions">
        <Button variant="secondary" size="sm" onClick={props.onCancel} data-autofocus>
          {t('Leave in the Trash')}
        </Button>
        <Button
          variant="primary"
          size="sm"
          onClick={() => props.onChoose(occupied ? 'keepBoth' : 'createFolder')}
        >
          {t(occupied ? 'Keep both' : 'Create the folder')}
        </Button>
      </div>
    </Dialog>
  );
}
