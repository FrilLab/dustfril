import { useState } from 'react';
import { useTranslate } from '../i18n/language';
import { translateMessage } from '../i18n/messages';
import { exportReport } from '../lib/tauri';
import { DownloadIcon } from './icons';
import { Button } from './ui/Button';
import { IconButton } from './ui/IconButton';

/** Saves a report as local JSON. Full paths are written only when asked for. */
export function ExportReport({
  fileName,
  report,
  plain = false,
}: {
  fileName: string;
  report: unknown;
  /** The report has no paths, so there is nothing to ask. */
  plain?: boolean;
}) {
  const t = useTranslate();
  const [open, setOpen] = useState(false);
  const [includePaths, setIncludePaths] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function save() {
    try {
      const saved = await exportReport(fileName, report, includePaths);
      setStatus(saved ? t('Saved') : null);
      setOpen(!saved && !plain);
    } catch (error) {
      setStatus(translateMessage(t, String(error)));
    }
  }

  return (
    <div className="path-actions">
      <IconButton
        label={t('Export JSON…')}
        icon={<DownloadIcon />}
        aria-expanded={plain ? undefined : open}
        onClick={() => {
          if (plain) {
            void save();
            return;
          }
          setOpen(!open);
          setIncludePaths(false);
          setStatus(null);
        }}
      />
      {open ? (
        <>
          <label className="scope-meta">
            <input
              type="checkbox"
              checked={includePaths}
              onChange={(event) => setIncludePaths(event.currentTarget.checked)}
            />{' '}
            {t('Include full paths')}
          </label>
          <Button variant="secondary" size="sm" onClick={() => void save()}>
            {t('Save')}
          </Button>
        </>
      ) : null}
      <span className="scope-meta" role="status">
        {status}
      </span>
    </div>
  );
}
