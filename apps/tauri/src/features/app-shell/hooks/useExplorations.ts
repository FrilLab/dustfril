import { useRef, useState } from 'react';
import { exploreFolder } from '../../../lib/tauri';
import { isBelow, type Gone } from '../../../model/folder';
import type { Exploration, ExplorerProgress } from '../../../types/explorer';
import { cancelRunning } from './cancelRunning';
import { STOPPED_WITH_PART } from '../../../model/async';
import { showToast } from '../../../model/toast';

/** Core forgets older ones, in the order in which they ended. */
const KEPT = 2;

/** One folder that was read with everything inside. */
export type Explored = {
  folder: string;
  exploration: Exploration;
  /** What was removed since then. */
  gone: Gone[];
};
type Kept = Omit<Explored, 'folder'> & { folder: string | null };
type Reading = { folder: string; progress: ExplorerProgress | null; stopping: boolean };

export type Explorations = ReturnType<typeof useExplorations>;

/**
 * Folders that were read with everything inside. They outlive a page change, so
 * that coming back does not read the disk again. The size trees stay in Core.
 */
export function useExplorations() {
  const [kept, setKept] = useState<Kept[]>([]);
  const [reading, setReading] = useState<Reading | null>(null);
  const [failure, setFailure] = useState<{ folder: string; message: string } | null>(null);
  const operation = useRef<{ folder: string; cancel: () => void } | null>(null);

  function abandon() {
    operation.current?.cancel();
    operation.current = null;
    setReading(null);
  }

  function start(folder: string) {
    if (operation.current?.folder === folder) {
      return;
    }
    abandon();
    const operationId = crypto.randomUUID();
    let running = true;
    const mine = { folder, cancel: () => void cancelRunning(operationId, () => running) };
    const isCurrent = () => operation.current === mine;
    operation.current = mine;
    setFailure(null);
    setReading({ folder, progress: null, stopping: false });
    setKept((known) => known.map((item) => (item.folder === folder ? { ...item, folder: null } : item)));
    exploreFolder(folder, operationId, (progress) => {
      if (isCurrent()) {
        setReading((state) => state && { ...state, progress });
      }
    })
      .then(
        (exploration) => {
          // An abandoned one also takes a place in Core.
          const item = { folder: isCurrent() ? folder : null, exploration, gone: [] };
          setKept((known) => [...known, item].slice(-KEPT));
          if (item.folder !== null && exploration.cancelled) {
            showToast(STOPPED_WITH_PART);
          }
        },
        (error) => {
          if (isCurrent()) {
            setFailure({ folder, message: String(error) });
          }
        },
      )
      .finally(() => {
        running = false;
        if (isCurrent()) {
          operation.current = null;
          setReading(null);
        }
      });
  }

  const usable = kept.filter((item): item is Explored => item.folder !== null).reverse();

  return {
    reading,
    failure,
    start,
    /** What was read of exactly this folder. */
    of: (folder: string | null) => usable.find((item) => item.folder === folder) ?? null,
    /** A finished one that includes this folder. */
    covering: (folder: string | null) =>
      usable.find(
        (item) =>
          folder !== null &&
          !item.exploration.cancelled &&
          (item.folder === folder || isBelow(folder, item.folder)),
      ) ?? null,
    /** Ends the reading and keeps what is there so far. */
    stop: () => {
      setReading((state) => state && { ...state, stopping: true });
      operation.current?.cancel();
    },
    /** Ends the reading of any folder but this one. */
    leave: (folder: string | null) => {
      if (operation.current && operation.current.folder !== folder) {
        abandon();
      }
    },
    /** One item was removed. Everything else that was read still holds. */
    drop: (gone: Gone) => {
      if (operation.current && isBelow(gone.path, operation.current.folder)) {
        // It is not known whether the item was counted already.
        abandon();
      }
      setKept((known) =>
        known.map((item) =>
          item.folder !== null && isBelow(gone.path, item.folder)
            ? { ...item, gone: [...item.gone, gone] }
            : item,
        ),
      );
    },
    /** Something on the disk changed. */
    clear: () => {
      abandon();
      setFailure(null);
      setKept((known) => known.map((item) => ({ ...item, folder: null })));
    },
  };
}
