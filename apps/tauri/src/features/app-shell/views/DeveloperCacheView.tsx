import type { ReactNode } from 'react';
import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { ReviewList } from '../../../components/ReviewList/ReviewList';
import type { ListState } from '../../../components/ReviewList/useListState';
import { ScanError, StoppedNotice, UpdateNotice, WaitingNotice } from '../../../components/OperationNotice';
import { ScanAbout, ScanActions, ScanHeader } from '../../../components/ScanHeader';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatCount } from '../../../lib/format';
import { isStopWarning, wasStopped } from '../../../model/async';
import type { CacheProvider, CacheScanRequest } from '../../../types/review';
import type { CleanupResultResponse } from '../../../types/workflow';
import type { CleanableScan } from '../hooks/useReviewScan';

type DeveloperCacheViewProps = {
  /** Caches of the tools, or those inside the projects of the open folder. */
  kind: 'shared' | 'projects';
  scan: CleanableScan<CacheScanRequest>;
  onScan: () => unknown;
  /** The scan starts on its own once other work is finished. */
  waiting?: boolean;
  busy: boolean;
  onRunningChange: (running: boolean) => void;
  /** Follows what the cleanup changed, on every page. */
  onCleanupFinished: (result: CleanupResultResponse | null) => unknown;
  list?: ListState;
  children?: ReactNode;
};

const texts = {
  shared: {
    title: 'Developer caches',
    hint: 'Caches and stores that package managers and build tools such as Cargo, npm, Gradle, Xcode, Go, and CocoaPods share between all projects. Scanning only reads folder sizes.',
    action: 'Scan Caches',
  },
  projects: {
    title: 'Project caches',
    hint: 'Caches that build tools keep inside the projects of the open folder, such as .next/cache and .gradle. Scanning only reads folder sizes.',
    action: 'Scan Project Caches',
  },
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
  const text = texts[props.kind];
  const absent = review?.providers?.filter((provider) => provider.state !== 'found') ?? [];
  const header = {
    titleId: 'developer-cache-title',
    title: text.title,
    hint: text.hint,
    action: text.action,
    idle:
      props.kind === 'projects'
        ? 'Scanning reads folder sizes. Nothing is changed or sent anywhere.'
        : undefined,
    scan,
    disabled: props.busy,
    onScan: () => void props.onScan(),
  };

  return (
    <section className="view-scroll" aria-labelledby="developer-cache-title">
      {review?.candidates.length ? null : <ScanHeader {...header} />}

      <ScanError error={scan.error} />
      <UpdateNotice error={scan.updateError} onRetry={scan.update} />
      {props.waiting ? <WaitingNotice /> : null}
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
      {review?.warnings.filter((warning) => !isStopWarning(warning)).map((warning) => (
        <StatusBanner tone="warning" role="status" key={warning}>
          {translateMessage(t, warning)}
        </StatusBanner>
      ))}

      {/* Stays mounted when a cleanup empties the list, so its result can be read. */}
      {review ? (
        <ReviewList
          label={t(text.title)}
          about={<ScanAbout {...header} />}
          actions={<ScanActions {...header} />}
          review={review}
          busy={props.busy || scan.running}
          onRunningChange={props.onRunningChange}
          list={props.list}
          onFinished={props.onCleanupFinished}
        />
      ) : null}
      {review && !review.candidates.length ? (
        wasStopped(review) && !scan.cleaned ? (
          <StoppedNotice />
        ) : (
          <AsyncStatePanel
            status="empty"
            title={scan.cleaned ? 'Nothing is left in this list' : 'No caches were found'}
            description={
              props.kind === 'shared'
                ? 'The list below shows what was checked.'
                : 'No project in the open folder has a cache that DustFril knows.'
            }
          />
        )
      ) : null}

      {props.children}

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
