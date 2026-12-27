import { useEffect, useState } from 'react';
import { measureFolder } from '../../../lib/tauri';
import { diskBytes } from '../../../lib/format';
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

const bytesOf = (footprint: StorageFootprint) => diskBytes(footprint.logicalBytes, footprint);

/**
 * What one folder takes on the disk, or all saved ones for `null`. It outlives a
 * page change, and other pages that measured the folder hand their result over.
 */
export function useFolderSize(folder: string | null, { active, automatic, explored }: Options) {
  const [measured, setMeasured] = useState<{ folder: string | null; total: FolderTotal } | null>(
    null,
  );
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
    measureFolder(folder, operationId, () => undefined)
      .then(
        (result) => {
          if (current && !result.cancelled) {
            setMeasured({ folder, total: result });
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
    size = { state: 'known', bytes: bytesOf(total.footprint), atLeast: total.footprint.partial };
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

  return {
    size,
    /** A total that another page measured. */
    keep: (of: string | null, result: FolderTotal) => setMeasured({ folder: of, total: result }),
    /** Something on the disk changed. */
    clear: () => {
      setMeasured(null);
      setRevision((value) => value + 1);
    },
  };
}
