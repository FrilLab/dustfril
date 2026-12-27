import { useState } from 'react';
import { CheckIcon, CloseIcon, CopyIcon } from '../../../components/icons';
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
  const [copied, setCopied] = useState(false);
  // Some are a place in an app, such as `Android Studio > Device Manager`.
  const command = manualAction && !manualAction.includes(' > ') ? manualAction : null;

  return (
    <StatusBanner tone="neutral" className="kept-notice">
      <div>
        <strong>{t('{name} was not moved', { name })}</strong>
        <p>{translateMessage(t, impact)}</p>
        {manualAction ? (
          <p>
            {t('DustFril does not remove this. Use:')}{' '}
            <code>{translateMessage(t, manualAction)}</code>
            {command ? (
              <IconButton
                label={t(copied ? 'Copied' : 'Copy')}
                icon={copied ? <CheckIcon /> : <CopyIcon />}
                onClick={() =>
                  void navigator.clipboard.writeText(command).then(
                    () => setCopied(true),
                    () => undefined,
                  )
                }
              />
            ) : null}
          </p>
        ) : null}
      </div>
      <IconButton label={t('Close')} icon={<CloseIcon />} onClick={onClose} />
    </StatusBanner>
  );
}
