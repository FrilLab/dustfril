import { useEffect, useRef, useState } from 'react';
import { cancelOperation, listFolder, measureFolder } from '../../../lib/tauri';
import type { FolderSizes } from '../../../model/folder';
import type { FolderListing, FolderTotal } from '../../../types/folder';
import type { StorageFootprint } from '../../../types/workflow';

const FLUSH_INTERVAL_MS = 100;
const RETRY_INTERVAL_MS = 100;

const noSizes: FolderSizes = new Map();

/**
 * Lists a folder, or the saved workspaces for `null`, and then measures its
 * folders. The measurement ends when the folder changes or the page closes.
 */
export function useFolderBrowser(path: string | null) {
  const [listing, setListing] = useState<FolderListing | null>(null);
  const [sizes, setSizes] = useState<FolderSizes>(noSizes);
  const [total, setTotal] = useState<FolderTotal | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const stopRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    const operationId = crypto.randomUUID();
    const measured = new Map<string, StorageFootprint>();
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

    // A request can arrive before the operation is registered, so it is
    // repeated until the operation has seen it or has ended.
    async function cancel() {
      while (running) {
        if (await cancelOperation(operationId).catch(() => false)) {
          return;
        }
        await new Promise((resolve) => window.setTimeout(resolve, RETRY_INTERVAL_MS));
      }
    }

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
          setTotal(result);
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

    setListing(null);
    setSizes(noSizes);
    setTotal(null);
    setMeasuring(false);
    setError(null);
    stopRef.current = () => void cancel();
    void load();

    return () => {
      current = false;
      window.clearTimeout(timer);
      void cancel();
    };
  }, [path, revision]);

  return {
    listing,
    sizes,
    total,
    measuring,
    error,
    stop: () => stopRef.current(),
    refresh: () => setRevision((value) => value + 1),
  };
}
