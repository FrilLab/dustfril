import { useEffect } from 'react';
import { useTranslate } from '../../i18n/language';
import { translateMessage } from '../../i18n/messages';
import { Button } from '../ui/Button';

type ClearHistoryDialogProps = {
  open: boolean;
  busy: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
};

export function ClearHistoryDialog(props: ClearHistoryDialogProps) {
  const t = useTranslate();

  useEffect(() => {
    if (!props.open) {
      return;
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !props.busy) {
        props.onCancel();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [props.busy, props.onCancel, props.open]);

  if (!props.open) {
    return null;
  }

  return (
    <div className="dialog-backdrop">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="clear-history-dialog-title"
        className="cleanup-dialog cleanup-dialog-danger clear-history-dialog"
      >
        <h2 id="clear-history-dialog-title">{t('Clear Activity History?')}</h2>
        <p className="dialog-copy">
          {t(
            "This removes DustFril's local scan, cleanup, and activity history. It does not delete project files or cleanup artifacts.",
          )}
        </p>
        {props.error ? (
          <p className="dialog-error" role="alert">
            {translateMessage(t, props.error)}
          </p>
        ) : null}

        <div className="dialog-actions">
          <Button variant="secondary" size="sm" onClick={props.onCancel} disabled={props.busy}>
            {t('Cancel')}
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => void props.onConfirm()}
            disabled={props.busy}
            className="button-confirm button-confirm-danger"
          >
            {t(props.busy ? 'Clearing…' : 'Clear History')}
          </Button>
        </div>
      </div>
    </div>
  );
}
