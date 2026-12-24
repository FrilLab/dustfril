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
  onClearHistory: () => void | Promise<void>;
};

export function HistoryView(props: HistoryViewProps) {
  const t = useTranslate();
  const [confirmOpen, setConfirmOpen] = useState(false);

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
      <HistoryList entries={props.entries} />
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
