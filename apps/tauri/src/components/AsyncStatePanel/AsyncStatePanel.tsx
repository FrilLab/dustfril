import { useTranslate } from '../../i18n/language';
import { translateMessage } from '../../i18n/messages';
import type { AsyncOperationStatus } from '../../model/async';
import { Badge, type BadgeTone } from '../ui/Badge';
import { Button } from '../ui/Button';

/** Before the first run there is no state to report. `ScanHeader` says what to do. */
type ReportedStatus = Exclude<AsyncOperationStatus, 'idle'>;

type AsyncStatePanelProps = {
  status: ReportedStatus;
  /** The title and the description are dictionary keys. */
  title: string;
  description: string;
  warnings?: string[];
  error?: string;
  actionLabel?: string;
  onAction?: () => void;
};

/** Left out where the title says the same. */
const statusLabels: Partial<Record<ReportedStatus, string>> = {
  loading: 'Loading',
  success: 'Complete',
  partial: 'Partial',
  unsupported: 'Planned',
  error: 'Error',
};

const statusTones: Record<ReportedStatus, BadgeTone> = {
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
  const label = statusLabels[props.status];
  const message = props.error ? translateMessage(t, props.error) : t(props.description);

  return (
    <section className={`async-state-panel async-state-${props.status}`} role="status">
      <div className="async-state-header">
        {label ? <Badge tone={statusTones[props.status]}>{t(label)}</Badge> : null}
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
