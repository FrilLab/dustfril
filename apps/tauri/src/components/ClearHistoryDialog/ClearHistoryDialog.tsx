import { useTranslate } from '../../i18n/language';
import { translateMessage } from '../../i18n/messages';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';

type ClearHistoryDialogProps = {
  open: boolean;
  busy: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
};

export function ClearHistoryDialog(props: ClearHistoryDialogProps) {
  const t = useTranslate();

  if (!props.open) {
    return null;
  }

  return (
    <Dialog
      labelledBy="clear-history-dialog-title"
      alert
      danger
      className="clear-history-dialog"
      locked={props.busy}
      onClose={props.onCancel}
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
        <Button
          variant="secondary"
          size="sm"
          data-autofocus
          onClick={props.onCancel}
          disabled={props.busy}
        >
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
    </Dialog>
  );
}
