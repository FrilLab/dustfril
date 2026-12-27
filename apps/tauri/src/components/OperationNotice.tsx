import type { ReactNode } from 'react';
import { useTranslate } from '../i18n/language';
import { translateMessage } from '../i18n/messages';
import {
  OPERATION_CANCELLED,
  STOPPED_WITH_PART,
  STOPPED_WITHOUT_RESULT,
  wasStopped,
} from '../model/async';
import { AsyncStatePanel } from './AsyncStatePanel/AsyncStatePanel';
import { Button } from './ui/Button';
import { Explained } from './ui/IconButton';
import { StatusBanner } from './ui/StatusBanner';

/** Says why a scan failed. Stopping it is not a failure: a toast and `ScanMark` tell. */
export function ScanError({ error }: { error: string | null }) {
  const t = useTranslate();
  return error === null || error === OPERATION_CANCELLED ? null : (
    <StatusBanner tone="danger" role="alert">
      {translateMessage(t, error)}
    </StatusBanner>
  );
}

const marks = {
  part: { label: 'Partial result', detail: STOPPED_WITH_PART },
  earlier: {
    label: 'Earlier result',
    detail: 'The latest check was stopped. The result below is from the check before it.',
  },
  stopped: { label: 'Stopped', detail: STOPPED_WITHOUT_RESULT },
  outdated: {
    label: 'Changed since',
    detail: 'Something shown here was removed after this scan. Scan again for current sizes.',
  },
};

/** The limits of a result in a word or two, for as long as it is shown. */
export function ScanMark({
  scan,
  outdated,
}: {
  scan: { review: unknown; running: boolean; error?: string | null };
  /** Something in the result was removed after the scan. */
  outdated?: boolean;
}) {
  const t = useTranslate();
  if (scan.running) {
    return null;
  }
  const shown = [
    wasStopped(scan.review) && marks.part,
    scan.error === OPERATION_CANCELLED && (scan.review ? marks.earlier : marks.stopped),
    outdated && marks.outdated,
  ].filter((mark) => mark !== false && mark !== undefined);
  return shown.map(({ label, detail }) => (
    <Explained key={label} className="scan-mark" text={t(detail)}>
      {t(label)}
    </Explained>
  ));
}

/** Says that a scan will start on its own. */
export function WaitingNotice() {
  const t = useTranslate();
  return (
    <StatusBanner tone="neutral" role="status">
      {t('This starts when the running work is finished.')}
    </StatusBanner>
  );
}

/** Stands where the result would be, so that nothing looks checked. */
export function StoppedNotice() {
  return (
    <AsyncStatePanel
      status="stopped"
      title="The check was stopped"
      description="It did not finish, so there is no result. This does not mean that nothing was found."
    />
  );
}

/** Says that a list could not be checked after a cleanup. It stays usable. */
export function UpdateNotice({ error, onRetry }: { error: string | null; onRetry: () => unknown }) {
  const t = useTranslate();
  return error === null ? null : (
    <StatusBanner tone="warning" role="status">
      <p>
        {t(
          'What was removed is gone from the list, but the other sizes could not be checked again: {reason}',
          { reason: translateMessage(t, error) },
        )}
      </p>
      <Button variant="secondary" size="xs" onClick={() => void onRetry()}>
        {t('Check again')}
      </Button>
    </StatusBanner>
  );
}

/** Says what a result leaves out. Several reasons fold, so that they do not hide the result. */
export function PartialNotice({
  title,
  description,
  reasons,
}: {
  title: string;
  description?: string;
  /** Already translated. */
  reasons: ReactNode[];
}) {
  const t = useTranslate();
  const list = (
    <ul className="async-state-warnings">
      {reasons.map((reason, index) => (
        <li key={index}>{reason}</li>
      ))}
    </ul>
  );
  return (
    <StatusBanner tone="warning" role="status">
      {reasons.length > 1 ? (
        <details>
          <summary>{title}</summary>
          {description ? <p>{t(description)}</p> : null}
          {list}
        </details>
      ) : (
        <>
          <strong>{title}</strong>
          {description ? <p>{t(description)}</p> : null}
          {list}
        </>
      )}
    </StatusBanner>
  );
}
