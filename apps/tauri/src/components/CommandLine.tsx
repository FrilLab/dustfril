import { useEffect, useRef, useState } from 'react';
import { useTranslate } from '../i18n/language';
import { translateMessage } from '../i18n/messages';
import { typeInTerminal } from '../lib/tauri';
import { isCommand } from '../model/command';
import { showToast } from '../model/toast';
import { CheckIcon, CopyIcon, TerminalIcon } from './icons';
import { IconButton } from './ui/IconButton';

const STATUS_MS = 2000;

/**
 * A command to run in a terminal. DustFril copies it, or opens a terminal and
 * types it there. It does not run it.
 */
export function CommandLine({
  command,
  directory = null,
}: {
  command: string;
  /** Where the command has to run. Left out when that does not matter. */
  directory?: string | null;
}) {
  const t = useTranslate();
  const [status, setStatus] = useState<'Copied' | 'Failed' | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function show(next: 'Copied' | 'Failed') {
    window.clearTimeout(timer.current);
    setStatus(next);
    timer.current = window.setTimeout(() => setStatus(null), STATUS_MS);
  }

  async function openTerminal() {
    try {
      if ((await typeInTerminal(command, directory)) === 'opened') {
        const copied = await navigator.clipboard.writeText(command).then(
          () => true,
          () => false,
        );
        showToast(
          t(
            copied
              ? 'The terminal is open. The command is copied, so paste it there.'
              : 'The terminal is open. Copy the command and paste it there.',
          ),
        );
      }
    } catch {
      show('Failed');
    }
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
      <IconButton
        label={t('Type in a terminal')}
        detail={t('Nothing runs until you press Enter there.')}
        about={command}
        icon={<TerminalIcon />}
        onClick={(event) => {
          // A double click opens one terminal.
          if (event.detail < 2) {
            void openTerminal();
          }
        }}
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
