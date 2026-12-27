import type { ReactNode } from 'react';
import { useTranslate } from '../i18n/language';
import { formatDate } from '../lib/format';
import { RefreshIcon, PlayIcon } from './icons';
import { ScanMark } from './OperationNotice';
import { Hint, IconButton, StopButton } from './ui/IconButton';

export type ScanHeaderProps = {
  titleId: string;
  title: string;
  /** What the page is about, behind the question mark. */
  hint: string;
  /** Names what starts the first scan. */
  action: string;
  scan: {
    review: unknown;
    scannedAt?: number | null;
    running: boolean;
    error?: string | null;
    stopping?: boolean;
    /** Left out when the scan is stopped in the top bar. */
    stop?: () => void;
  };
  disabled: boolean;
  onScan: () => void;
  extraAction?: ReactNode;
  /** What to do while nothing was scanned yet. */
  idle?: string;
  /** The few numbers of the result. */
  summary?: ReactNode;
  /** Something in the result was removed after the scan. */
  outdated?: boolean;
};

/** Title of a page that shows the result of one scan, and its controls. */
export function ScanHeader(props: ScanHeaderProps) {
  return (
    <header className="view-header scan-header">
      <ScanAbout {...props} />
      <ScanActions {...props} />
    </header>
  );
}

/** What the page is about, and how old its result is. */
export function ScanAbout(props: Pick<ScanHeaderProps, 'titleId' | 'title' | 'hint' | 'scan' | 'idle' | 'summary' | 'outdated'>) {
  const t = useTranslate();
  const { scannedAt } = props.scan;
  return (
    <div className="title-with-hint">
      <h1 id={props.titleId}>{t(props.title)}</h1>
      <Hint text={t(props.hint)} />
      {scannedAt ? (
        <span className="view-section-meta">
          {t('Scanned {date}.', { date: formatDate(scannedAt, t) })}
        </span>
      ) : null}
      {props.idle && !props.scan.review && !props.scan.running ? (
        <span className="muted-copy">{t(props.idle)}</span>
      ) : null}
      {props.summary}
      <ScanMark scan={props.scan} outdated={props.outdated} />
    </div>
  );
}

/** Starts, repeats, or stops the scan. */
export function ScanActions(
  props: Pick<ScanHeaderProps, 'action' | 'scan' | 'disabled' | 'onScan' | 'extraAction'>,
) {
  const t = useTranslate();
  const { scan } = props;
  return (
    <div className="view-header-actions">
      {scan.running && scan.stop ? (
        <StopButton stopping={scan.stopping} onStop={scan.stop} />
      ) : (
        <>
          {props.extraAction}
          {scan.review ? (
            <IconButton
              label={t('Scan again')}
              icon={<RefreshIcon />}
              disabled={props.disabled}
              onClick={props.onScan}
            />
          ) : (
            <IconButton
              variant="primary"
              label={t(props.action)}
              icon={<PlayIcon />}
              disabled={props.disabled}
              onClick={props.onScan}
            />
          )}
        </>
      )}
    </div>
  );
}
