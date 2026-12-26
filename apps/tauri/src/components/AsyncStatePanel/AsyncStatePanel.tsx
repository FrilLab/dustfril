import { useTranslate } from '../../i18n/language';
import { translateMessage } from '../../i18n/messages';
import type { AsyncOperationStatus } from '../../model/async';
import { Badge, type BadgeTone } from '../ui/Badge';
import { Button } from '../ui/Button';

type AsyncStatePanelProps = {
  status: AsyncOperationStatus;
  /** The title and the description are dictionary keys. */
  title: string;
  description: string;
  warnings?: string[];
  error?: string;
  actionLabel?: string;
  onAction?: () => void;
};

const statusLabels: Record<AsyncOperationStatus, string> = {
  idle: 'Ready',
  loading: 'Loading',
  success: 'Complete',
  partial: 'Partial',
  unsupported: 'Planned',
  empty: 'No results',
  stopped: 'Stopped',
  error: 'Error',
};

const statusTones: Record<AsyncOperationStatus, BadgeTone> = {
  idle: 'neutral',
  loading: 'info',
  success: 'success',
  partial: 'warning',
  unsupported: 'neutral',
  empty: 'neutral',
  stopped: 'neutral',
  error: 'danger',
};

export function AsyncStatePanel(props: AsyncStatePanelProps) {
  const t = useTranslate();
  const message = props.error ? translateMessage(t, props.error) : t(props.description);

  return (
    <section className={`async-state-panel async-state-${props.status}`} role="status">
      <div className="async-state-header">
        <Badge tone={statusTones[props.status]}>{t(statusLabels[props.status])}</Badge>
        <h2>{t(props.title)}</h2>
      </div>
      <p>{message}</p>
      {props.warnings?.length ? (
        <ul className="async-state-warnings">
          {props.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      ) : null}
      {props.actionLabel && props.onAction ? (
        <Button variant="secondary" size="sm" onClick={props.onAction}>
          {props.actionLabel}
        </Button>
      ) : null}
    </section>
  );
}
