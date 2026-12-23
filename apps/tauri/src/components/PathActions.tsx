import { useState } from 'react';
import { revealInFileManager } from '../lib/tauri';
import { Button } from './ui/Button';

/** Reveals an item in Finder or copies its path. Neither changes the item. */
export function PathActions({ path }: { path: string }) {
  const [status, setStatus] = useState<string | null>(null);

  async function run(action: () => Promise<void>, done: string | null) {
    try {
      await action();
      setStatus(done);
    } catch {
      setStatus('Failed');
    }
  }

  return (
    <span className="path-actions">
      <Button
        variant="ghost"
        size="xs"
        aria-label={`Reveal ${path}`}
        onClick={() => void run(() => revealInFileManager(path), null)}
      >
        Reveal
      </Button>
      <Button
        variant="ghost"
        size="xs"
        aria-label={`Copy path ${path}`}
        onClick={() => void run(() => navigator.clipboard.writeText(path), 'Copied')}
      >
        Copy path
      </Button>
      <span className="scope-meta" role="status">
        {status}
      </span>
    </span>
  );
}
