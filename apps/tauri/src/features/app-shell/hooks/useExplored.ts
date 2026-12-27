import { useEffect, useMemo, useRef, useState } from 'react';
import { listExploredFolder, searchExplored } from '../../../lib/tauri';
import { foundEntry, rebase, withoutGone, type Gone } from '../../../model/folder';
import type { ExplorerQuery } from '../../../types/explorer';
import type { FoundEntry } from '../../../types/folder';
import type { Explored } from './useExplorations';

const TYPING_MS = 150;
const nothingGone: Gone[] = [];

/** Answers queries about a folder that was read. Null entries are not known yet. */
export function useExploredSearch(explored: Explored | null, query: ExplorerQuery | null) {
  const [entries, setEntries] = useState<FoundEntry[] | null>(null);
  const gone = explored?.gone ?? nothingGone;
  const left = useMemo(() => entries && withoutGone(entries, gone), [entries, gone]);
  const [error, setError] = useState<string | null>(null);
  const lastText = useRef('');
  const exploration = explored?.exploration;
  const folder = explored?.folder;
  const wanted = query && JSON.stringify(query);

  useEffect(() => {
    setEntries(null);
    setError(null);
  }, [exploration]);

  useEffect(() => {
    if (!exploration || folder === undefined || !wanted) {
      return;
    }
    const request = JSON.parse(wanted) as ExplorerQuery;
    let current = true;
    const timer = window.setTimeout(
      async () => {
        lastText.current = request.text;
        try {
          const found = await search(exploration.id, request);
          if (current) {
            setError(null);
            setEntries(found.map((entry) => foundEntry(entry, exploration.root.path, folder)));
          }
        } catch (invokeError) {
          if (current) {
            setError(String(invokeError));
          }
        }
      },
      request.text === lastText.current ? 0 : TYPING_MS,
    );
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [exploration, folder, wanted]);

  return { entries: left, error };
}

/** Finder stores Hangul decomposed, while keyboards enter it composed. */
async function search(id: string, query: ExplorerQuery) {
  const forms = [...new Set([query.text.normalize('NFC'), query.text.normalize('NFD')])];
  const found = await Promise.all(forms.map((text) => searchExplored(id, { ...query, text })));
  return [...new Map(found.flat().map((entry) => [entry.path, entry])).values()];
}

/**
 * What is already known about the contents of a folder, by path. It fills the
 * folder view at once, while the sizes are still measured again.
 */
export function useKnownEntries(path: string | null, explored: Explored | null) {
  const [known, setKnown] = useState<FoundEntry[]>([]);
  const gone = explored?.gone ?? nothingGone;
  const exploration = explored?.exploration;
  const folder = explored?.folder;

  useEffect(() => {
    setKnown([]);
    if (path === null || !exploration || folder === undefined) {
      return;
    }
    let current = true;
    const root = exploration.root.path;
    listExploredFolder(exploration.id, rebase(path, folder, root)).then(
      ({ entries }) => {
        if (current) {
          setKnown(entries.map((entry) => foundEntry(entry, root, folder)));
        }
      },
      // Core leaves small folders out. They are measured like any other.
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [path, exploration, folder]);

  return useMemo<ReadonlyMap<string, FoundEntry>>(
    () => new Map(withoutGone(known, gone).map((entry) => [entry.path, entry])),
    [known, gone],
  );
}
