import { useTranslate } from '../i18n/language';
import { translateMessage } from '../i18n/messages';
import { OPERATION_CANCELLED } from '../model/async';
import { AsyncStatePanel } from './AsyncStatePanel/AsyncStatePanel';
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
