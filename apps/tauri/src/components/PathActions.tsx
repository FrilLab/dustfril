import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslate } from '../i18n/language';
import { revealInFileManager } from '../lib/tauri';
import { revealLabel } from '../lib/platform';
import { CopyIcon, FilesIcon, RevealIcon } from './icons';
import { IconButton } from './ui/IconButton';

const STATUS_MS = 2000;

type PathActionsProps = {
  path: string;
  /** Opens the review of related files for the item. */
  onReviewRelated?: (path: string) => void;
  disabled?: boolean;
  children?: ReactNode;
};

/** Reveals an item, copies its path, or opens its review. None changes it. */
export function PathActions({ path, onReviewRelated, disabled, children }: PathActionsProps) {
  const t = useTranslate();
  const [status, setStatus] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function run(action: () => Promise<void>, done: string | null) {
    window.clearTimeout(timer.current);
    try {
      await action();
      setStatus(done);
      timer.current = window.setTimeout(() => setStatus(null), STATUS_MS);
    } catch {
      setStatus(t('Failed'));
    }
  }

  return (
    <span className="path-actions">
      <span className="scope-meta" role="status">
        {status}
      </span>
      {onReviewRelated ? (
        <IconButton
          label={t('Review related files')}
          about={path}
          icon={<FilesIcon />}
          disabled={disabled}
          onClick={() => onReviewRelated(path)}
        />
      ) : null}
      <IconButton
        label={t(revealLabel())}
        about={path}
        icon={<RevealIcon />}
        onClick={() => void run(() => revealInFileManager(path), null)}
      />
      <IconButton
        label={t('Copy path')}
        about={path}
        icon={<CopyIcon />}
        onClick={() => void run(() => navigator.clipboard.writeText(path), t('Copied'))}
      />
      {children}
    </span>
  );
}
