import { useState } from 'react';
import { useTranslate } from '../i18n/language';
import { revealInFileManager } from '../lib/tauri';
import { Button } from './ui/Button';

type PathActionsProps = {
  path: string;
  /** Opens the review of related files for the item. */
  onReviewRelated?: (path: string) => void;
  disabled?: boolean;
};

/** Reveals an item, copies its path, or opens its review. None changes it. */
export function PathActions({ path, onReviewRelated, disabled }: PathActionsProps) {
  const t = useTranslate();
  const [status, setStatus] = useState<string | null>(null);

  async function run(action: () => Promise<void>, done: string | null) {
    try {
      await action();
      setStatus(done);
    } catch {
      setStatus(t('Failed'));
    }
  }

  return (
    <span className="path-actions">
      {onReviewRelated ? (
        <Button
          variant="ghost"
          size="xs"
          disabled={disabled}
          aria-label={`${t('Review related files')} ${path}`}
          onClick={() => onReviewRelated(path)}
        >
          {t('Review related files')}
        </Button>
      ) : null}
      <Button
        variant="ghost"
        size="xs"
        aria-label={`${t('Reveal')} ${path}`}
        onClick={() => void run(() => revealInFileManager(path), null)}
      >
        {t('Reveal')}
      </Button>
      <Button
        variant="ghost"
        size="xs"
        aria-label={`${t('Copy path')} ${path}`}
        onClick={() => void run(() => navigator.clipboard.writeText(path), t('Copied'))}
      >
        {t('Copy path')}
      </Button>
      <span className="scope-meta" role="status">
        {status}
      </span>
    </span>
  );
}
