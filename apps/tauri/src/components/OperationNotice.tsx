import { useTranslate } from '../i18n/language';
import { translateMessage } from '../i18n/messages';
import { OPERATION_CANCELLED } from '../model/async';
import { AsyncStatePanel } from './AsyncStatePanel/AsyncStatePanel';
import { Button } from './ui/Button';
import { StatusBanner } from './ui/StatusBanner';

/** Says why a scan gave no new result. Stopping it is not a failure. */
export function ScanError({ error }: { error: string | null }) {
  const t = useTranslate();
  if (error === null) {
    return null;
  }
  return error === OPERATION_CANCELLED ? (
    <StatusBanner tone="neutral" role="status">
      {t('Stopped before it finished. No new result was produced.')}
    </StatusBanner>
  ) : (
    <StatusBanner tone="danger" role="alert">
      {translateMessage(t, error)}
    </StatusBanner>
  );
}

/** Says that a check was stopped, so that nothing looks checked. */
export function StoppedNotice({ hasPrevious }: { hasPrevious: boolean }) {
  const t = useTranslate();
  return hasPrevious ? (
    <StatusBanner tone="neutral" role="status">
      {t('The latest check was stopped. The result below is from the check before it.')}
    </StatusBanner>
  ) : (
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

/** Says that a result lists something that is gone. A new scan is the user's choice. */
export function OutdatedNotice({ outdated }: { outdated: boolean }) {
  const t = useTranslate();
  return outdated ? (
    <div className="workspace-banner-wrap">
      <StatusBanner tone="neutral" role="status">
        {t('Something shown here was removed after this scan. Scan again for current sizes.')}
      </StatusBanner>
    </div>
  ) : null;
}
