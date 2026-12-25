import { useState } from 'react';
import { ClearHistoryDialog } from '../../../components/ClearHistoryDialog/ClearHistoryDialog';
import { HistoryList } from '../../../components/HistoryList/HistoryList';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { countLabel, useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import type { ActivityRecord } from '../../../types/workflow';

type HistoryViewProps = {
  entries: ActivityRecord[];
  busy: boolean;
  error: string | null;
  /** Why the history file cannot be understood. */
  damage: string | null;
  /** Where a damaged history file was kept. */
  keptAs: string | null;
  onSetAside: () => void | Promise<void>;
  onPutBack?: () => void;
  onClearHistory: () => void | Promise<void>;
};

export function HistoryView(props: HistoryViewProps) {
  const t = useTranslate();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmSetAside, setConfirmSetAside] = useState(false);

  async function handleConfirmClear() {
    try {
      await props.onClearHistory();
      setConfirmOpen(false);
    } catch {
      // App state owns and displays the command error. Keep the dialog open
      // so a failed clear cannot look like a successful one.
    }
  }

  return (
    <div className="history-view">
      <div className="history-toolbar">
        <span className="history-toolbar-count" aria-live="polite">
          {countLabel(t, props.entries.length, '{count} activity', '{count} activities')}
        </span>
        <Button
          variant="secondary"
          size="xs"
          onClick={() => setConfirmOpen(true)}
          disabled={props.busy || props.entries.length === 0}
        >
          {t('Clear History')}
        </Button>
      </div>
      {props.error ? (
        <div className="workspace-banner-wrap">
          <StatusBanner tone="warning" role="status">
            {translateMessage(t, props.error)}
          </StatusBanner>
        </div>
      ) : null}
      {props.damage ? (
        <div className="workspace-banner-wrap">
          <StatusBanner tone="danger" role="alert">
            <p>{translateMessage(t, props.damage)}</p>
            <p>
              {t(
                'Until this is solved, no new activity is recorded. DustFril can keep the damaged file under another name and start a new history.',
              )}
            </p>
            {confirmSetAside ? (
              <p>{t('The earlier activity will no longer be shown here. Continue?')}</p>
            ) : null}
            <div className="banner-actions">
              {confirmSetAside ? (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setConfirmSetAside(false)}
                    disabled={props.busy}
                  >
                    {t('Cancel')}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void props.onSetAside()}
                    disabled={props.busy}
                  >
                    {t('Keep the file and start over')}
                  </Button>
                </>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmSetAside(true)}
                  disabled={props.busy}
                >
                  {t('Start a new history…')}
                </Button>
              )}
            </div>
          </StatusBanner>
        </div>
      ) : null}
      {props.keptAs ? (
        <div className="workspace-banner-wrap">
          <StatusBanner tone="info" role="status">
            {t('A new history was started. The damaged file was kept as {path}.', {
              path: props.keptAs,
            })}
          </StatusBanner>
        </div>
      ) : null}
      {props.damage ? null : <HistoryList entries={props.entries} onPutBack={props.onPutBack} />}
      <ClearHistoryDialog
        open={confirmOpen}
        busy={props.busy}
        error={props.error}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirmClear}
      />
    </div>
  );
}
