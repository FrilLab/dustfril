import { useRef, useState } from 'react';
import {
  cancelOperation,
  chooseWorkspaceFolder,
  exploreFolder,
  listExploredFolder,
  searchExplored,
} from '../../../lib/tauri';
import { useTranslate } from '../../../i18n/language';
import type {
  Exploration,
  ExplorerEntry,
  ExplorerListing,
  ExplorerProgress,
  ExplorerQuery,
} from '../../../types/explorer';

export type Explorer = ReturnType<typeof useExplorer>;

/** One explored folder. The size tree itself stays in Core. */
export function useExplorer() {
  const t = useTranslate();
  const [exploration, setExploration] = useState<Exploration | null>(null);
  const [exploredAt, setExploredAt] = useState<number | null>(null);
  const [listing, setListing] = useState<ExplorerListing | null>(null);
  const [results, setResults] = useState<ExplorerEntry[] | null>(null);
  const [progress, setProgress] = useState<ExplorerProgress | null>(null);
  const [running, setRunning] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Name another page asked to look for. The Explorer page takes it over. */
  const [initialSearch, setInitialSearch] = useState('');
  const operationRef = useRef<string | null>(null);
  const requestRef = useRef(0);
  const searchingRef = useRef(false);

  async function explore(path: string) {
    const operationId = crypto.randomUUID();
    operationRef.current = operationId;
    requestRef.current += 1;
    setRunning(true);
    setStopping(false);
    setProgress(null);
    setError(null);
    try {
      const result = await exploreFolder(path, operationId, (update) => {
        if (operationRef.current === operationId) {
          setProgress(update);
        }
      });
      const top = await listExploredFolder(result.id, result.root.path);
      if (operationRef.current === operationId) {
        setExploration(result);
        setExploredAt(Date.now());
        setListing(top);
        setResults(null);
      }
    } catch (invokeError) {
      if (operationRef.current === operationId) {
        setError(String(invokeError));
      }
    } finally {
      if (operationRef.current === operationId) {
        operationRef.current = null;
        setRunning(false);
      }
    }
  }

  async function chooseAndExplore() {
    try {
      const path = await chooseWorkspaceFolder(undefined, t('Choose a Folder to Explore'));
      if (path) {
        await explore(path);
      }
    } catch (invokeError) {
      setError(String(invokeError));
    }
  }

  /** Runs a query and ignores its answer once a newer one was started. */
  async function query<T>(
    searching: boolean,
    run: (id: string) => Promise<T>,
    apply: (value: T) => void,
  ) {
    if (!exploration) {
      return;
    }
    searchingRef.current = searching;
    const request = ++requestRef.current;
    try {
      const value = await run(exploration.id);
      if (request === requestRef.current) {
        setError(null);
        apply(value);
      }
    } catch (invokeError) {
      if (request === requestRef.current) {
        setError(String(invokeError));
      }
    }
  }

  return {
    exploration,
    exploredAt,
    listing,
    results,
    progress,
    running,
    stopping,
    error,
    initialSearch,
    setInitialSearch,
    explore,
    chooseAndExplore,
    open: (path: string) =>
      query(
        false,
        (id) => listExploredFolder(id, path),
        (value) => {
          setListing(value);
          setResults(null);
        },
      ),
    search: (request: ExplorerQuery) => query(true, (id) => searchExplored(id, request), setResults),
    /** Leaves the search. A folder that is being opened still opens. */
    browse: () => {
      if (searchingRef.current) {
        requestRef.current += 1;
      }
      setResults(null);
    },
    stop: () => {
      if (operationRef.current) {
        setStopping(true);
        void cancelOperation(operationRef.current).catch(() => setStopping(false));
      }
    },
  };
}
