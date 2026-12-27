import { useEffect, useRef, useState } from 'react';
import { listFolder, measureFolder } from '../../../lib/tauri';
import { isBelow, type FolderSizes, type Gone } from '../../../model/folder';
import type { FolderListing, FolderTotal } from '../../../types/folder';
import type { StorageFootprint } from '../../../types/workflow';
import { cancelRunning } from './cancelRunning';

const FLUSH_INTERVAL_MS = 100;

const noSizes: FolderSizes = new Map();

/**
 * Lists a folder, or the saved workspaces for `null`, and then measures its
 * folders. The measurement ends when the folder changes or the page closes.
 * Nothing is read while the list is not `shown`, and a finished one is kept.
 */
export function useFolderBrowser(path: string | null, shown = true) {
  const [listing, setListing] = useState<FolderListing | null>(null);
  const [sizes, setSizes] = useState<FolderSizes>(noSizes);
  const [total, setTotal] = useState<(FolderTotal & { folder: string | null }) | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const measuredRef = useRef(new Map<string, StorageFootprint>());
  const stopRef = useRef<() => void>(() => undefined);
  /** The reading that these results belong to. */
  const readingRef = useRef<{ path: string | null; revision: number; finished: boolean }>(null);

  useEffect(() => {
    const last = readingRef.current;
    const continues = last !== null && last.path === path && last.revision === revision;
    if (!shown || (continues && last.finished)) {
      return;
    }
    const reading = { path, revision, finished: false };
    readingRef.current = reading;
    const operationId = crypto.randomUUID();
    const measured = continues ? measuredRef.current : new Map<string, StorageFootprint>();
    measuredRef.current = measured;
    let current = true;
    let running = false;
    let timer: number | undefined;

    function flush() {
      window.clearTimeout(timer);
      timer = undefined;
      if (current) {
        setSizes(new Map(measured));
      }
    }

    const cancel = () => void cancelRunning(operationId, () => running);

    async function load() {
      try {
        const listed = await listFolder(path);
        if (!current) {
          return;
        }
        setListing(listed);
        running = true;
        setMeasuring(true);
        const result = await measureFolder(path, operationId, ({ path: folder, footprint }) => {
          measured.set(folder, footprint);
          if (current) {
            timer ??= window.setTimeout(flush, FLUSH_INTERVAL_MS);
          }
        });
        if (current) {
          setTotal({ ...result, folder: path });
          reading.finished = true;
        }
      } catch (invokeError) {
        if (current) {
          setError(String(invokeError));
        }
      } finally {
        running = false;
        flush();
        if (current) {
          setMeasuring(false);
        }
      }
    }

    // What was interrupted stays on screen while it is read again.
    if (!continues) {
      setListing(null);
      setSizes(noSizes);
      setTotal(null);
    }
    setMeasuring(false);
    setError(null);
    stopRef.current = cancel;
    void load();

    return () => {
      current = false;
      window.clearTimeout(timer);
      cancel();
    };
  }, [path, revision, shown]);

  /** Takes a removed item out of the list, without measuring the rest again. */
  function drop({ path: gone, bytes, allocatedBytes, files }: Gone) {
    const smaller = (footprint: StorageFootprint) => ({
      ...footprint,
      logicalBytes: Math.max(0, footprint.logicalBytes - bytes),
      allocatedBytes:
        footprint.allocatedBytes === null || allocatedBytes === null
          ? null
          : Math.max(0, footprint.allocatedBytes - allocatedBytes),
      files: Math.max(0, footprint.files - files),
    });
    const measured = measuredRef.current;
    measured.delete(gone);
    for (const [folder, footprint] of measured) {
      if (isBelow(gone, folder)) {
        measured.set(folder, smaller(footprint));
      }
    }
    setSizes(new Map(measured));
    setListing(
      (current) =>
        current && { ...current, entries: current.entries.filter((entry) => entry.path !== gone) },
    );
    setTotal((current) => current && { ...current, footprint: smaller(current.footprint) });
  }

  return {
    drop,
    listing,
    sizes,
    total,
    measuring,
    error,
    stop: () => stopRef.current(),
    refresh: () => setRevision((value) => value + 1),
  };
}
