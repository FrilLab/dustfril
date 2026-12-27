import { useEffect, useRef, useState } from 'react';
import { useTranslate } from '../../../i18n/language';
import { onFileDrag } from '../../../lib/tauri';

export type FileDragEvent = Parameters<Parameters<typeof onFileDrag>[0]>[0];

/** Listens to files dragged onto the window while the component is mounted. */
export function useFileDrag(handler: (event: FileDragEvent) => void) {
  const latest = useRef(handler);
  latest.current = handler;

  useEffect(() => {
    let stop: (() => void) | null = null;
    let mounted = true;
    // Outside the desktop window there is nothing to listen to. The buttons
    // still work.
    void Promise.resolve()
      .then(() => onFileDrag((event) => mounted && latest.current(event)))
      .then((unlisten) => {
        if (mounted) {
          stop = unlisten;
        } else {
          unlisten();
        }
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
      stop?.();
    };
  }, []);
}

/** Opens a folder that is dropped anywhere on the window. */
export function useFolderDrop({
  enabled,
  busy,
  onOpen,
}: {
  /** Off where a drop already means something else. */
  enabled: boolean;
  busy: boolean;
  /** Rejects when the path is not a folder that can be opened. */
  onOpen: (path: string) => Promise<void>;
}) {
  const t = useTranslate();
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      setDragging(false);
      setError(null);
    }
  }, [enabled]);

  useFileDrag((event) => {
    // A dialog asks about what is on screen, so that must not change under it.
    if (event.type === 'leave' || !enabled || document.querySelector('[aria-modal="true"]')) {
      setDragging(false);
    } else if (event.type === 'enter') {
      setError(null);
      setDragging(!busy && event.paths.length > 0);
    } else if (event.type === 'drop') {
      setDragging(false);
      if (event.paths.length > 1) {
        setError(t('Drop one item at a time.'));
      } else if (event.paths.length === 1 && busy) {
        setError(t('Another folder can be opened when the running work is finished.'));
      } else if (event.paths.length === 1) {
        onOpen(event.paths[0]).catch((reason) => setError(String(reason)));
      }
    }
  });

  return { dragging, error, clearError: () => setError(null) };
}
