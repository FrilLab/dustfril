import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { ReviewList } from '../../../components/ReviewList/ReviewList';
import type { ListState } from '../../../components/ReviewList/useListState';
import { ScanError, UpdateNotice, WaitingNotice } from '../../../components/OperationNotice';
import { ScanAbout, ScanActions, ScanHeader } from '../../../components/ScanHeader';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatCount } from '../../../lib/format';
import type { LeftoverReview } from '../../../types/review';
import type { CleanupResultResponse } from '../../../types/workflow';
import type { CleanableScan } from '../hooks/useReviewScan';

type LeftoversViewProps = {
  scan: CleanableScan<void, LeftoverReview>;
  /** The scan starts on its own once other work is finished. */
  waiting?: boolean;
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
  const header = {
    titleId: 'leftovers-title',
    title: 'Leftovers of removed applications',
    hint: 'DustFril looks for files that no installed application claims and decides which of them can go. Only file names and records on this Mac are read.',
    action: 'Look for leftovers',
    scan,
    disabled: props.busy,
    onScan: () => void scan.scan(),
  };

  return (
    <section className="view-scroll" aria-labelledby="leftovers-title">
      {result?.supported && result.review.candidates.length ? null : <ScanHeader {...header} />}

      <ScanError error={scan.error} />
      <UpdateNotice error={scan.updateError} onRetry={scan.update} />
      {props.waiting ? <WaitingNotice /> : null}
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

      {/* Stays mounted when a cleanup empties the list, so its result can be read. */}
      {result?.supported ? (
        <ReviewList
          label={t('Leftovers of removed applications')}
          about={<ScanAbout {...header} />}
          actions={<ScanActions {...header} />}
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
