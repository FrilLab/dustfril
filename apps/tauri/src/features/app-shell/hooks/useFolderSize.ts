import { useEffect, useState } from 'react';
import { measureFolder } from '../../../lib/tauri';
import { diskBytes } from '../../../lib/format';
import { isBelow } from '../../../model/folder';
import type { FolderTotal } from '../../../types/folder';
import type { StorageFootprint } from '../../../types/workflow';
import type { Explored } from './useExplorations';
import { cancelRunning } from './cancelRunning';

/** Space on the disk. `atLeast` when some of it could not be measured. */
export type FolderSize =
  | { state: 'unknown' | 'measuring' | 'failed' }
  | { state: 'known'; bytes: number; atLeast: boolean };

type Options = {
  /** The page that shows the size is open. */
  active: boolean;
  /** Otherwise it waits for a page that measures the folder anyway. */
  automatic: boolean;
  /** The same folder, if it was read with everything inside. */
  explored: Explored | null;
};

const known = (footprint: StorageFootprint): FolderSize => ({
  state: 'known',
  bytes: diskBytes(footprint.logicalBytes, footprint),
  atLeast: footprint.partial,
});

/**
 * What one folder takes on the disk, or all saved ones for `null`. It outlives a
 * page change, and other pages that measured the folder hand their result over.
 */
export function useFolderSize(folder: string | null, { active, automatic, explored }: Options) {
  const [measured, setMeasured] = useState<{ folder: string | null; total: FolderTotal } | null>(
    null,
  );
  /** Folders that were measured one by one. They outlive a change of the folder. */
  const [single, setSingle] = useState<ReadonlyMap<string, FolderSize>>(new Map());
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  const total = measured?.folder === folder ? measured.total : null;
  const read = explored && !explored.exploration.cancelled ? explored : null;
  const measuring = active && automatic && !total && !read && !failed;

  // Another folder, or a changed one.
  useEffect(() => setFailed(false), [folder, revision]);

  useEffect(() => {
    if (!measuring) {
      return;
    }
    const operationId = crypto.randomUUID();
    let current = true;
    let running = true;
    // For all saved folders, each one arrives on its own as well.
    measureFolder(folder, operationId, ({ path, footprint }) => {
      if (current && folder === null) {
        setSingle((sizes) => new Map(sizes).set(path, known(footprint)));
      }
    })
      .then(
        (result) => {
          if (current && !result.cancelled) {
            keep(folder, result);
          } else if (current) {
            setFailed(true);
          }
        },
        () => current && setFailed(true),
      )
      .finally(() => {
        running = false;
      });
    return () => {
      current = false;
      void cancelRunning(operationId, () => running);
    };
  }, [folder, measuring, revision]);

  let size: FolderSize = { state: 'unknown' };
  if (total) {
    size = known(total.footprint);
  } else if (read) {
    const { root, gaps } = read.exploration;
    const gone = read.gone.reduce((sum, item) => sum + (item.allocatedBytes ?? item.bytes), 0);
    size = {
      state: 'known',
      bytes: Math.max(0, (root.allocatedBytes ?? root.logicalBytes) - gone),
      atLeast: gaps.unreadable > 0,
    };
  } else if (measuring) {
    size = { state: 'measuring' };
  } else if (failed) {
    size = { state: 'failed' };
  }

  /** A total, also one that another page measured, with what it consists of. */
  function keep(
    of: string | null,
    result: FolderTotal,
    listed?: ReadonlyMap<string, StorageFootprint>,
  ) {
    setMeasured({ folder: of, total: result });
    setSingle((sizes) => {
      if (of === null) {
        const next = new Map(sizes);
        listed?.forEach((footprint, path) => next.set(path, known(footprint)));
        return next;
      }
      // An older size of a folder around or inside this one may not fit any more.
      const next = new Map([...sizes].filter(([path]) => !isBelow(path, of) && !isBelow(of, path)));
      return next.set(of, known(result.footprint));
    });
  }

  return {
    size,
    /** The size of one saved folder. Unknown until it was measured itself. */
    sizeOf: (path: string): FolderSize =>
      path === folder
        ? size
        : (single.get(path) ??
          (folder === null && measuring ? { state: 'measuring' } : { state: 'unknown' })),
    keep,
    /** Something on the disk changed. */
    clear: () => {
      setMeasured(null);
      setSingle(new Map());
      setRevision((value) => value + 1);
    },
  };
}
