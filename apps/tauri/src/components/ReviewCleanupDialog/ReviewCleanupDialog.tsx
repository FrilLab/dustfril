import { useEffect, useRef, useState } from 'react';
import { formatBytes } from '../../lib/format';
import { cancelOperation, executeCleanup, prepareCleanup } from '../../lib/tauri';
import {
  categoryLabel,
  observedChangeLabel,
  outcomeLabel,
  reclaimLabel,
} from '../../model/review';
import type { CleanupProgress, CleanupRequest, PlanItem, ReviewPlan } from '../../types/review';
import type { CleanupResultResponse, DeleteMode } from '../../types/workflow';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { StatusBanner } from '../ui/StatusBanner';

type ReviewCleanupDialogProps = {
  request: CleanupRequest;
  onClose: () => void;
  onRunningChange?: (running: boolean) => void;
  onFinished: (result: CleanupResultResponse) => void | Promise<void>;
};

/**
 * The only place a cleanup is confirmed. It shows the exact plan Core built
 * and can execute nothing except that plan, once.
 */
export function ReviewCleanupDialog(props: ReviewCleanupDialogProps) {
  const { request, onClose } = props;
  const [plan, setPlan] = useState<ReviewPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [progress, setProgress] = useState<CleanupProgress | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [result, setResult] = useState<CleanupResultResponse | null>(null);
  const operationId = useRef<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const running = progress !== null && result === null && error === null;

  useEffect(() => {
    let current = true;
    setPlan(null);
    setError(null);
    prepareCleanup(request)
      .then((prepared) => current && setPlan(prepared))
      .catch((invokeError) => current && setError(String(invokeError)));
    return () => {
      current = false;
    };
  }, [request]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    return () => previous?.focus?.();
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !running) {
        event.stopPropagation();
        onClose();
      } else if (event.key === 'Tab') {
        keepFocusInside(event, dialogRef.current);
      }
    }
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose, running]);

  async function confirm() {
    if (!plan || running) {
      return;
    }
    const id = crypto.randomUUID();
    operationId.current = id;
    setProgress({ completed: 0, total: plan.items.length });
    props.onRunningChange?.(true);
    try {
      const response = await executeCleanup(plan.token, acknowledged, id, setProgress);
      setResult(response);
      await props.onFinished(response);
    } catch (invokeError) {
      setError(String(invokeError));
    } finally {
      props.onRunningChange?.(false);
    }
  }

  function cancelRunning() {
    if (operationId.current) {
      setCancelling(true);
      void cancelOperation(operationId.current);
    }
  }

  const permanent = request.mode === 'Permanent';
  const actionLabel = permanent ? 'Delete permanently' : 'Move to Trash';
  const actionable = plan?.items.filter((item) => !item.refused && !item.coveredBy) ?? [];
  const refused = plan?.items.filter((item) => item.refused) ?? [];
  const covered = plan?.items.filter((item) => item.coveredBy && !item.refused) ?? [];
  const needsAcknowledgement = Boolean(plan?.acknowledge.length);

  return (
    <div className="dialog-backdrop">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cleanup-dialog-title"
        tabIndex={-1}
        className={`cleanup-dialog${permanent ? ' cleanup-dialog-danger' : ''}`}
      >
        <div className="dialog-header">
          <h2 id="cleanup-dialog-title">
            {result ? (result.cancelled ? 'Cleanup cancelled' : 'Cleanup finished') : `${actionLabel}?`}
          </h2>
          <Badge tone={permanent ? 'danger' : 'info'}>
            {permanent ? 'Irreversible' : 'Recoverable'}
          </Badge>
        </div>

        {error ? (
          <StatusBanner tone="danger" role="alert">
            {error}
          </StatusBanner>
        ) : null}

        {result ? (
          <CleanupOutcome result={result} mode={request.mode} />
        ) : plan ? (
          <>
            <p className="dialog-copy">
              {permanent
                ? 'This permanently deletes the selected items. This action cannot be undone.'
                : 'The selected items will be moved to the system Trash, where they can still be recovered. Disk space is released only after you empty the Trash.'}
            </p>
            <div className="dialog-summary">
              <span>
                {actionable.length} selected · {formatBytes(plan.selectedBytes)}
              </span>
              <span>
                Expected to free{permanent ? '' : ' after emptying the Trash'}:{' '}
                <strong>{reclaimLabel(plan.reclaimableBytes)}</strong>
              </span>
            </div>
            {plan.warnings.map((warning) => (
              <StatusBanner tone="warning" key={warning}>
                {warning}
              </StatusBanner>
            ))}
            <div className="dialog-paths">
              <PlanGroup title="Will be processed" items={actionable} />
              <PlanGroup title="Included in a selected parent" items={covered} />
              <PlanGroup title="Will be skipped" items={refused} />
            </div>
            {needsAcknowledgement ? (
              <label className="dialog-acknowledge">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  disabled={running}
                  onChange={(event) => setAcknowledged(event.currentTarget.checked)}
                />
                <span>
                  I reviewed the items that DustFril cannot recreate (
                  {plan.acknowledge.map(categoryLabel).join(', ')}).
                </span>
              </label>
            ) : null}
          </>
        ) : error ? null : (
          <p className="dialog-copy" role="status">
            Checking the selected items…
          </p>
        )}

        {running && progress ? (
          <p className="dialog-copy" role="status">
            {cancelling
              ? 'Stopping after the current item…'
              : `Processed ${progress.completed} of ${progress.total}`}
          </p>
        ) : null}

        <div className="dialog-actions">
          {running ? (
            <Button variant="secondary" size="sm" onClick={cancelRunning} disabled={cancelling}>
              Stop
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={onClose}>
              {result || error ? 'Close' : 'Cancel'}
            </Button>
          )}
          {result || error ? null : (
            <Button
              variant={permanent ? 'danger' : 'primary'}
              size="sm"
              onClick={() => void confirm()}
              disabled={
                running || !actionable.length || (needsAcknowledgement && !acknowledged)
              }
              className={`button-confirm${permanent ? ' button-confirm-danger' : ''}`}
            >
              {running ? 'Cleaning…' : actionLabel}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function PlanGroup({ title, items }: { title: string; items: PlanItem[] }) {
  if (!items.length) {
    return null;
  }
  return (
    <div className="dialog-review-group">
      <span className="control-label">
        {title} ({items.length})
      </span>
      <ul>
        {items.map(({ candidate, refused, useState: use }) => (
          <li key={candidate.id}>
            <span title={candidate.path}>{candidate.path}</span>
            <small>
              {categoryLabel(candidate.category)} · {formatBytes(candidate.footprint.logicalBytes)}
              {refused ? ` · Skipped: ${refused}` : ` · ${candidate.impact}`}
              {!refused && use.state === 'unknown' ? ' · Use could not be checked' : ''}
            </small>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CleanupOutcome({ result, mode }: { result: CleanupResultResponse; mode: DeleteMode }) {
  const items = result.items ?? [];
  const observed = mode === 'Permanent' ? observedChangeLabel(result) : null;
  return (
    <>
      <p className="dialog-copy" role="status">
        {mode === 'Trash'
          ? `Moved ${formatBytes(result.trashedSizeBytes ?? 0)} to the Trash. To release the space, open the Trash in Finder, check its contents, and empty it.`
          : `Deleted ${formatBytes(result.freedSizeBytes)}.`}
        {observed ? ` ${observed}` : ''}
      </p>
      {result.historyWarning ? <StatusBanner>{result.historyWarning}</StatusBanner> : null}
      <div className="dialog-paths">
        <div className="dialog-review-group">
          <ul aria-label="Cleanup outcome">
            {items.map((item) => (
              <li key={item.path}>
                <span title={item.path}>{item.path}</span>
                <small>
                  {outcomeLabel(item.status)}
                  {item.reason ? `: ${item.reason}` : ''}
                </small>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}

function keepFocusInside(event: KeyboardEvent, dialog: HTMLElement | null) {
  const focusable = dialog?.querySelectorAll<HTMLElement>(
    'button:not(:disabled), input:not(:disabled), a[href]',
  );
  if (!focusable?.length) {
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  if (event.shiftKey && (active === first || active === dialog)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}
