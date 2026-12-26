import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { ReviewList } from '../../../components/ReviewList/ReviewList';
import type { ListState } from '../../../components/ReviewList/useListState';
import { ScanError, UpdateNotice } from '../../../components/OperationNotice';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatCount, formatDate } from '../../../lib/format';
import type { CacheProvider, CacheScanRequest } from '../../../types/review';
import type { CleanupResultResponse } from '../../../types/workflow';
import type { CleanableScan } from '../hooks/useReviewScan';

type DeveloperCacheViewProps = {
  scan: CleanableScan<CacheScanRequest>;
  /** Folders whose projects are checked for their own caches. */
  workspaces: string[];
  busy: boolean;
  onRunningChange: (running: boolean) => void;
  /** Follows what the cleanup changed, on every page. */
  onCleanupFinished: (result: CleanupResultResponse | null) => unknown;
  list?: ListState;
};

const stateLabels: Record<CacheProvider['state'], string> = {
  found: 'Found',
  notFound: 'Not found',
  unsupported: 'Not supported',
};

export function DeveloperCacheView(props: DeveloperCacheViewProps) {
  const t = useTranslate();
  const { scan } = props;
  const { review } = scan;
  const start = () => scan.scan({ workspaces: props.workspaces });
  const absent = review?.providers?.filter((provider) => provider.state !== 'found') ?? [];

  return (
    <section className="view-scroll" aria-labelledby="developer-cache-title">
      <header className="view-header">
        <div className="view-header-copy">
          <h1 id="developer-cache-title">{t('Developer caches')}</h1>
          <p className="view-subtitle">
            {t(
              'Caches and stores of package managers and build tools such as Cargo, npm, Gradle, Xcode, Go, and CocoaPods, and caches inside the projects of your workspaces.',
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
            variant={review ? 'secondary' : 'primary'}
            size="sm"
            onClick={() => void start()}
            disabled={props.busy}
          >
            {t(review ? 'Scan again' : 'Scan Caches')}
          </Button>
        )}
      </header>

      <ScanError error={scan.error} />
      <UpdateNotice error={scan.updateError} onRetry={scan.update} />
      {scan.running ? (
        <StatusBanner tone="neutral" role="status">
          {scan.progress?.total
            ? t('Measured {measured} of {total} caches…', {
                measured: formatCount(scan.progress.measured),
                total: formatCount(scan.progress.total),
              })
            : t('Looking for caches…')}
        </StatusBanner>
      ) : null}
      {review?.warnings.map((warning) => (
        <StatusBanner tone="warning" role="status" key={warning}>
          {translateMessage(t, warning)}
        </StatusBanner>
      ))}

      {!review && !scan.running ? (
        <AsyncStatePanel
          status="empty"
          title="Caches are measured only when you ask"
          description="Scanning reads folder sizes. Nothing is changed or sent anywhere."
        />
      ) : null}

      {/* Stays mounted when a cleanup empties the list, so its result can be read. */}
      {review ? (
        <ReviewList
          label={t('Developer caches')}
          review={review}
          busy={props.busy || scan.running}
          onRunningChange={props.onRunningChange}
          list={props.list}
          onFinished={props.onCleanupFinished}
        />
      ) : null}
      {review && !review.candidates.length ? (
        <AsyncStatePanel
          status="empty"
          title={scan.cleaned ? 'Nothing is left in this list' : 'No caches were found'}
          description="The list below shows what was checked."
        />
      ) : null}

      {absent.length ? (
        <section className="view-section" aria-labelledby="cache-providers-heading">
          <div className="view-section-header">
            <h2 id="cache-providers-heading">{t('Not measured')}</h2>
          </div>
          <ul className="scope-list" aria-label={t('Tools without a measured cache')}>
            {absent.map((provider) => (
              <li key={provider.tool}>
                <span className="scope-open">
                  <strong>{provider.tool}</strong>
                  <small title={provider.detail}>{translateMessage(t, provider.detail)}</small>
                </span>
                <span className="scope-meta">{t(stateLabels[provider.state])}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}
