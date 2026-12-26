import { useEffect, useRef, useState } from 'react';
import { useTranslate, type Translate } from '../../i18n/language';
import { translateMessage } from '../../i18n/messages';
import { differentDiskSize, formatBytes } from '../../lib/format';
import { cancelOperation, executeCleanup, prepareCleanup } from '../../lib/tauri';
import {
  acknowledgedKinds,
  candidateTitle,
  consequenceTexts,
  kindLabel,
  observedChangeLabel,
  outcomeLabel,
  reclaimLabel,
} from '../../model/review';
import type { CleanupProgress, CleanupRequest, PlanItem, ReviewPlan } from '../../types/review';
import type { CleanupResultResponse, DeleteMode } from '../../types/workflow';
import { OpenTrashButton } from '../OpenTrashButton';
import { PutBackButton } from '../PutBackButton/PutBackButton';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { StatusBanner } from '../ui/StatusBanner';

type ReviewCleanupDialogProps = {
  request: CleanupRequest;
  onClose: () => void;
  /** Says when files start and stop being removed, and nothing else. */
  onRunningChange?: (running: boolean) => void;
  /**
   * Called once the cleanup is over, with `null` when its outcome is not known.
   * What the caller refreshes afterwards does not hold up this dialog.
   */
  onFinished: (result: CleanupResultResponse | null) => unknown;
  /** Reviews the items again that are still there. */
  onRetry?: (paths: string[]) => void;
};

type Phase = 'preparing' | 'confirming' | 'executing' | 'cancelling' | 'finished' | 'failed';

/** Without news for this long, the user is told that it is still going on. */
const QUIET_MS = 15_000;

/**
 * The only place a cleanup is confirmed. It shows the exact plan Core built
 * and can execute nothing except that plan, once.
 */
export function ReviewCleanupDialog(props: ReviewCleanupDialogProps) {
  const t = useTranslate();
  const { request, onClose } = props;
  const [phase, setPhase] = useState<Phase>('preparing');
  const [plan, setPlan] = useState<ReviewPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [progress, setProgress] = useState<CleanupProgress | null>(null);
  const [quiet, setQuiet] = useState(false);
  const [result, setResult] = useState<CleanupResultResponse | null>(null);
  const operationId = useRef<string | null>(null);
  const startedRef = useRef(false);
  const running = phase === 'executing' || phase === 'cancelling';

  useEffect(() => {
    let current = true;
    startedRef.current = false;
    setPhase('preparing');
    setPlan(null);
    setError(null);
    setResult(null);
    setProgress(null);
    setAcknowledged(false);
    prepareCleanup(request)
      .then((prepared) => {
        if (current) {
          setPlan(prepared);
          setPhase('confirming');
        }
      })
      .catch((invokeError) => {
        if (current) {
          setError(String(invokeError));
          setPhase('failed');
        }
      });
    return () => {
      current = false;
    };
  }, [request]);

  useEffect(() => {
    setQuiet(false);
    if (!running) {
      return;
    }
    const timer = window.setTimeout(() => setQuiet(true), QUIET_MS);
    return () => window.clearTimeout(timer);
  }, [running, progress]);

  async function confirm() {
    // Two clicks can arrive before the button is disabled.
    if (!plan || phase !== 'confirming' || startedRef.current) {
      return;
    }
    startedRef.current = true;
    const id = crypto.randomUUID();
    operationId.current = id;
    setProgress({ completed: 0, total: plan.items.length });
    setPhase('executing');
    props.onRunningChange?.(true);
    let response: CleanupResultResponse | null = null;
    try {
      response = await executeCleanup(plan.token, acknowledged, id, setProgress);
      setResult(response);
      setPhase('finished');
    } catch (invokeError) {
      setError(String(invokeError));
      setPhase('failed');
    } finally {
      operationId.current = null;
      // The files are done. Reading sizes again must not keep anything locked.
      props.onRunningChange?.(false);
    }
    props.onFinished(response);
  }

  function cancelRunning() {
    if (operationId.current) {
      setPhase('cancelling');
      cancelOperation(operationId.current).catch(() =>
        setPhase((current) => (current === 'cancelling' ? 'executing' : current)),
      );
    }
  }

  const permanent = request.mode === 'Permanent';
  const actionLabel = permanent ? 'Delete permanently' : 'Move to Trash';
  const actionable = plan?.items.filter((item) => !item.refused && !item.coveredBy) ?? [];
  const refused = plan?.items.filter((item) => item.refused) ?? [];
  const covered = plan?.items.filter((item) => item.coveredBy && !item.refused) ?? [];
  const consequences = plan?.consequences ?? [];
  const needsAcknowledgement = Boolean(plan?.acknowledge.length || consequences.length);
  const remaining = result ? remainingPaths(result) : [];

  return (
    <Dialog
      labelledBy="cleanup-dialog-title"
      alert={(permanent || needsAcknowledgement) && !result}
      danger={permanent}
      locked={running}
      onClose={onClose}
    >
      <div className="dialog-header">
        <h2 id="cleanup-dialog-title">
          {t(result ? outcomeTitle(result) : `${actionLabel}?`)}
        </h2>
        <Badge tone={permanent ? 'danger' : 'info'}>
          {t(permanent ? 'Irreversible' : 'Recoverable')}
        </Badge>
      </div>

      {error ? (
        <StatusBanner tone="danger" role="alert">
          {translateMessage(t, error)}
          {startedRef.current ? (
            <p>
              {t(
                'DustFril does not know how far the cleanup came. The list is being checked again, and nothing is removed twice.',
              )}
            </p>
          ) : null}
        </StatusBanner>
      ) : null}

      {result ? (
        <CleanupOutcome result={result} mode={request.mode} />
      ) : plan ? (
        <>
          <p className="dialog-copy">
            {t(
              permanent
                ? 'This permanently deletes the selected items. This action cannot be undone.'
                : 'The selected items will be moved to the system Trash, where they can still be recovered. Disk space is released only after you empty the Trash.',
            )}
          </p>
          <div className="dialog-summary">
            <span>
              {t('{count} selected', { count: actionable.length })} · {formatBytes(plan.selectedBytes)}
            </span>
            <span>
              {t(permanent ? 'Expected to free' : 'Expected to free after emptying the Trash')}:{' '}
              <strong>{reclaimLabel(plan.reclaimableBytes, t)}</strong>
            </span>
          </div>
          {plan.warnings.map((warning) => (
            <StatusBanner tone="warning" key={warning}>
              {translateMessage(t, warning)}
            </StatusBanner>
          ))}
          <div className="dialog-paths">
            <PlanGroup title="Will be processed" items={actionable} />
            <PlanGroup title="Included in a selected parent" items={covered} />
            <PlanGroup title="Will be skipped" items={refused} />
          </div>
          {consequences.length ? <Consequences plan={plan} /> : null}
          {needsAcknowledgement ? (
            <label className="dialog-acknowledge">
              <input
                type="checkbox"
                checked={acknowledged}
                disabled={running}
                onChange={(event) => setAcknowledged(event.currentTarget.checked)}
              />
              <span>
                {[
                  plan.acknowledge.length
                    ? t('I reviewed the items that DustFril cannot recreate ({items}).', {
                        items: acknowledgedKinds(plan).map((kind) => t(kind)).join(', '),
                      })
                    : null,
                  consequences.length
                    ? t('I understand what happens afterwards ({items}).', {
                        items: consequences
                          .map((consequence) => t(consequenceTexts[consequence].label))
                          .join(', '),
                      })
                    : null,
                ]
                  .filter(Boolean)
                  .join(' ')}
              </span>
            </label>
          ) : null}
        </>
      ) : error ? null : (
        <p className="dialog-copy" role="status">
          {t('Checking the selected items…')}
        </p>
      )}

      {running && progress ? (
        <p className="dialog-copy" role="status">
          {phase === 'cancelling'
            ? t('Stopping after the current item…')
            : t('Processed {completed} of {total}', progress)}
          {quiet
            ? ` ${t('The current item takes long. DustFril is waiting for the system and has not finished.')}`
            : ''}
        </p>
      ) : null}

      <div className="dialog-actions">
        {running ? (
          <Button variant="secondary" size="sm" onClick={cancelRunning} disabled={phase === 'cancelling'}>
            {t('Stop')}
          </Button>
        ) : (
          <Button variant="secondary" size="sm" onClick={onClose} data-autofocus={permanent || undefined}>
            {t(result || error ? 'Close' : 'Cancel')}
          </Button>
        )}
        {result && request.mode === 'Trash' && result.trashedSizeBytes ? <OpenTrashButton /> : null}
        {remaining.length && props.onRetry ? (
          <Button variant="primary" size="sm" onClick={() => props.onRetry?.(remaining)}>
            {t('Review the rest again')}
          </Button>
        ) : null}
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
            {t(running ? 'Cleaning…' : actionLabel)}
          </Button>
        )}
      </div>
    </Dialog>
  );
}

/** Items that the cleanup left where they were, wholly or in part. */
function remainingPaths(result: CleanupResultResponse) {
  return (result.items ?? [])
    .filter(({ status }) =>
      ['failed', 'blocked', 'changed', 'cancelled', 'partiallyRemoved'].includes(status),
    )
    .map(({ path }) => path);
}

function outcomeTitle(result: CleanupResultResponse) {
  if (result.cancelled) {
    return 'Cleanup cancelled';
  }
  if (!remainingPaths(result).length && !result.failedPaths.length) {
    return 'Cleanup finished';
  }
  return result.deletedPaths.length ? 'Cleanup partly finished' : 'Nothing was cleaned';
}

/** What the user will notice, with the selected items that cause it. */
function Consequences({ plan }: { plan: ReviewPlan }) {
  const t = useTranslate();
  return (
    <section className="dialog-consequences" aria-labelledby="cleanup-consequences-title">
      <span className="control-label" id="cleanup-consequences-title">
        {t('What happens afterwards')}
      </span>
      <ul>
        {plan.consequences?.map((consequence) => (
          <li key={consequence}>
            <strong>{t(consequenceTexts[consequence].label)}</strong>
            <span>{t(consequenceTexts[consequence].detail)}</span>
            <small>
              {plan.items
                .filter(
                  ({ candidate, refused }) =>
                    !refused && candidate.consequences?.includes(consequence),
                )
                .map(({ candidate }) => candidateTitle(candidate, t))
                .join(', ')}
            </small>
          </li>
        ))}
      </ul>
    </section>
  );
}

function diskNote({ footprint }: PlanItem['candidate'], t: Translate) {
  const size = differentDiskSize(footprint.logicalBytes, footprint);
  return size ? ` (${t('{size} on disk', { size })})` : '';
}

function PlanGroup({ title, items }: { title: string; items: PlanItem[] }) {
  const t = useTranslate();
  if (!items.length) {
    return null;
  }
  return (
    <div className="dialog-review-group">
      <span className="control-label">
        {t(title)} ({items.length})
      </span>
      <ul>
        {items.map(({ candidate, refused, useState: use }) => (
          <li key={candidate.id}>
            <span title={candidate.path}>{candidate.path}</span>
            <small>
              {t(kindLabel(candidate))} ·{' '}
              {formatBytes(candidate.footprint.logicalBytes)}
              {diskNote(candidate, t)}
              {` · ${refused ? t('Skipped: {reason}', { reason: translateMessage(t, refused) }) : translateMessage(t, candidate.impact)}`}
              {!refused && use.state === 'unknown' ? ` · ${t('Use could not be checked')}` : ''}
            </small>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CleanupOutcome({ result, mode }: { result: CleanupResultResponse; mode: DeleteMode }) {
  const t = useTranslate();
  const items = result.items ?? [];
  const observed = mode === 'Permanent' ? observedChangeLabel(result, t) : null;
  return (
    <>
      <p className="dialog-copy" role="status">
        {mode === 'Trash'
          ? t(
              'Moved {size} to the Trash. To release the space, open the Trash in Finder, check its contents, and empty it.',
              { size: formatBytes(result.trashedSizeBytes ?? 0) },
            )
          : t('Deleted files with {size} of content.', { size: formatBytes(result.freedSizeBytes) })}
        {observed ? ` ${observed}` : ''}
      </p>
      {result.historyWarning ? <StatusBanner>{translateMessage(t, result.historyWarning)}</StatusBanner> : null}
      <div className="dialog-paths">
        <div className="dialog-review-group">
          <ul aria-label={t('Cleanup outcome')}>
            {items.map((item, index) => (
              <li key={item.path}>
                <span title={item.path}>{item.path}</span>
                <small>
                  {t(outcomeLabel(item.status))}
                  {item.reason ? `: ${translateMessage(t, item.reason)}` : ''}
                </small>
                {item.canPutBack && result.historyId ? (
                  <PutBackButton recordId={result.historyId} item={index} path={item.path} />
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
