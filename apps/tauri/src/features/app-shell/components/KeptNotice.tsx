import { ManualAction } from '../../../components/CommandLine';
import { CloseIcon } from '../../../components/icons';
import { IconButton } from '../../../components/ui/IconButton';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import type { ReviewCandidate } from '../../../types/review';

/** Why DustFril leaves an item where it is, and what removes it safely. */
export function KeptNotice({
  name,
  candidate: { impact, manualAction },
  onClose,
}: {
  name: string;
  candidate: ReviewCandidate;
  onClose: () => void;
}) {
  const t = useTranslate();

  return (
    <StatusBanner tone="neutral" className="kept-notice">
      <div>
        <strong>{t('{name} was not moved', { name })}</strong>
        <p>{translateMessage(t, impact)}</p>
        {manualAction ? <ManualAction action={manualAction} /> : null}
      </div>
      <IconButton label={t('Close')} icon={<CloseIcon />} onClick={onClose} />
    </StatusBanner>
  );
}
