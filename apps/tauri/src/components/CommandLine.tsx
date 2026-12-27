import { useEffect, useRef, useState } from 'react';
import { useTranslate } from '../i18n/language';
import { translateMessage } from '../i18n/messages';
import { isCommand } from '../model/command';
import { CheckIcon, CopyIcon } from './icons';
import { IconButton } from './ui/IconButton';

const STATUS_MS = 2000;

/** A command to run in a terminal, with a button that copies it. DustFril does not run it. */
export function CommandLine({ command }: { command: string }) {
  const t = useTranslate();
  const [status, setStatus] = useState<'Copied' | 'Failed' | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function show(next: 'Copied' | 'Failed') {
    window.clearTimeout(timer.current);
    setStatus(next);
    timer.current = window.setTimeout(() => setStatus(null), STATUS_MS);
  }

  return (
    <div className="command-line">
      <code>{command}</code>
      <span className="command-line-status" role="status">
        {status ? t(status) : null}
      </span>
      <IconButton
        label={t('Copy command')}
        about={command}
        icon={status === 'Copied' ? <CheckIcon /> : <CopyIcon />}
        onClick={() =>
          void navigator.clipboard.writeText(command).then(
            () => show('Copied'),
            () => show('Failed'),
          )
        }
      />
    </div>
  );
}

/** What removes an item that DustFril leaves alone: a command, or a place to do it. */
export function ManualAction({ action }: { action: string }) {
  const t = useTranslate();
  const label = t('DustFril does not remove this. Use:');
  return isCommand(action) ? (
    <div className="manual-action">
      <p>{label}</p>
      <CommandLine command={action} />
    </div>
  ) : (
    <p>
      {label} {translateMessage(t, action)}
    </p>
  );
}
