import { useEffect, useMemo, useRef, useState } from 'react';
import { searchFolder } from '../../../lib/tauri';
import { isBelow, matchedEntry } from '../../../model/folder';
import type { FolderSearch, FolderSearchTarget } from '../../../types/folder';
import { cancelRunning } from './cancelRunning';

const TYPING_MS = 300;

/**
 * Looks through everything below a folder while a text is given. Typing on or
 * leaving ends the search before it.
 */
export function useFolderSearch(
  path: string | null,
  target: FolderSearchTarget | null,
  text: string,
) {
  const wanted = path !== null && target !== null ? text.trim() : '';
  const [result, setResult] = useState<FolderSearch | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState<string[]>([]);
  const [revision, setRevision] = useState(0);
  const stopRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    setResult(null);
    setError(null);
    setGone([]);
    setRunning(wanted !== '');
    if (path === null || target === null || !wanted) {
      return;
    }
    const operationId = crypto.randomUUID();
    let current = true;
    let sent = false;
    // Already while it waits for more typing, so that Stop is not lost.
    let pending = true;
    const cancel = () => void cancelRunning(operationId, () => pending);
    const timer = window.setTimeout(async () => {
      sent = true;
      try {
        // Finder stores Hangul decomposed, while keyboards enter it composed.
        const texts = [...new Set([wanted.normalize('NFC'), wanted.normalize('NFD')])];
        const found = await searchFolder(path, { target, texts }, operationId);
        if (current) {
          setResult(found);
        }
      } catch (invokeError) {
        if (current) {
          setError(String(invokeError));
        }
      } finally {
        pending = false;
        if (current) {
          setRunning(false);
        }
      }
    }, TYPING_MS);
    stopRef.current = cancel;
    return () => {
      current = false;
      window.clearTimeout(timer);
      if (sent) {
        cancel();
      } else {
        pending = false;
      }
    };
  }, [path, target, wanted, revision]);

  const entries = useMemo(
    () =>
      result &&
      result.matches
        .map((match) => matchedEntry(match, result.path))
        .filter((entry) => !gone.some((item) => item === entry.path || isBelow(entry.path, item))),
    [result, gone],
  );

  return {
    result,
    entries,
    running,
    error,
    stop: () => stopRef.current(),
    again: () => setRevision((value) => value + 1),
    /** Takes a removed item out of the list. */
    drop: (item: string) => setGone((known) => [...known, item]),
  };
}
