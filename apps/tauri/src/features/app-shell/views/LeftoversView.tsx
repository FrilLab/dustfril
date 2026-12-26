import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { ReviewList } from '../../../components/ReviewList/ReviewList';
import type { ListState } from '../../../components/ReviewList/useListState';
import { ScanError, UpdateNotice } from '../../../components/OperationNotice';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatCount, formatDate } from '../../../lib/format';
import type { LeftoverReview } from '../../../types/review';
import type { CleanupResultResponse } from '../../../types/workflow';
import type { CleanableScan } from '../hooks/useReviewScan';

type LeftoversViewProps = {
  scan: CleanableScan<void, LeftoverReview>;
  busy: boolean;
  onRunningChange: (running: boolean) => void;
  /** Follows what the cleanup changed, on every page. */
  onCleanupFinished: (result: CleanupResultResponse | null) => unknown;
  list?: ListState;
};

/** What removed applications left behind, grouped by whether it can go. */
export function LeftoversView(props: LeftoversViewProps) {
  const t = useTranslate();
  const { scan } = props;
  const result = scan.review;
  const start = () => scan.scan();

  return (
    <section className="view-scroll" aria-labelledby="leftovers-title">
      <header className="view-header">
        <div className="view-header-copy">
          <h1 id="leftovers-title">{t('Leftovers of removed applications')}</h1>
          <p className="view-subtitle">
            {t(
              'DustFril looks for files that no installed application claims and decides which of them can go.',
            )}
            {scan.scannedAt
              ? ` ${t('Scanned {date}.', { date: formatDate(scan.scannedAt, t) })}`
              : ''}
          </p>
        </div>
        {scan.running ? (
          <Button variant="secondary" size="sm" onClick={scan.stop} disabled={scan.stopping}>
            {t(scan.stopping ? 'Stopping…' : 'Stop')}
          </Button>
        ) : (
          <Button
            variant={result ? 'secondary' : 'primary'}
            size="sm"
            onClick={() => void start()}
            disabled={props.busy}
          >
            {t(result ? 'Scan again' : 'Look for leftovers')}
          </Button>
        )}
      </header>

      <ScanError error={scan.error} />
      <UpdateNotice error={scan.updateError} onRetry={scan.update} />
      {scan.running ? (
        <StatusBanner tone="neutral" role="status">
          {scan.progress?.total
            ? t('Checked {checked} of {total} items…', {
                checked: formatCount(scan.progress.measured),
                total: formatCount(scan.progress.total),
              })
            : t('Looking for leftovers…')}
        </StatusBanner>
      ) : null}
      {result?.review.warnings.map((warning) => (
        <StatusBanner tone="warning" role="status" key={warning}>
          {translateMessage(t, warning)}
        </StatusBanner>
      ))}

      {!result && !scan.running ? (
        <AsyncStatePanel
          status="empty"
          title={t('Nothing was looked for yet')}
          description={t('Only file names and records on this Mac are read. Nothing is changed or sent anywhere.')}
        />
      ) : null}

      {/* Stays mounted when a cleanup empties the list, so its result can be read. */}
      {result?.supported ? (
        <ReviewList
          label={t('Leftovers of removed applications')}
          review={result.review}
          busy={props.busy || scan.running}
          onRunningChange={props.onRunningChange}
          list={props.list}
          onFinished={props.onCleanupFinished}
        />
      ) : null}
      {result && !result.review.candidates.length ? (
        <AsyncStatePanel
          status="empty"
          title={t(
            scan.cleaned
              ? 'Nothing is left in this list'
              : result.supported
                ? 'No leftovers were found'
                : 'Not supported',
          )}
          description={t(
            result.supported
              ? 'Every item in the checked folders belongs to something that is installed.'
              : 'Leftovers can only be looked for on macOS.',
          )}
        />
      ) : null}

      {result?.unreadable.length ? (
        <section className="view-section" aria-labelledby="leftovers-unreadable-title">
          <div className="view-section-header">
            <h2 id="leftovers-unreadable-title">{t('Not checked')}</h2>
          </div>
          <p className="muted-copy">
            {t('macOS did not let DustFril read these folders, so they may hold more.')}
          </p>
          <ul className="scope-list" aria-label={t('Not checked')}>
            {result.unreadable.map((path) => (
              <li key={path}>
                <span className="mono">{path}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}
