import { useEffect, useRef, useState } from 'react';
import {
  cancelOperation,
  listInstalledApplications,
  measureInstalledApplications,
} from '../../../lib/tauri';
import type { ApplicationSize, InstalledApplications } from '../../../types/applications';

export type InstalledApplicationList = ReturnType<typeof useInstalledApplications>;

export type ApplicationSort = 'size' | 'recent' | 'oldest' | 'name';

/** Lists applications from their metadata at once. Their sizes follow one by one. */
export function useInstalledApplications() {
  const [list, setList] = useState<InstalledApplications | null>(null);
  const [sizes, setSizes] = useState<Record<string, ApplicationSize>>({});
  const [measuring, setMeasuring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<ApplicationSort>('size');
  const operationRef = useRef<string | null>(null);
  const requestRef = useRef(0);

  async function refresh() {
    const request = ++requestRef.current;
    try {
      const found = await listInstalledApplications();
      if (request === requestRef.current) {
        setList(found);
        setError(null);
      }
    } catch (invokeError) {
      if (request === requestRef.current) {
        setError(String(invokeError));
      }
    }
  }

  async function measure() {
    const operationId = crypto.randomUUID();
    operationRef.current = operationId;
    const isCurrent = () => operationRef.current === operationId;
    setMeasuring(true);
    setError(null);
    try {
      await measureInstalledApplications(operationId, (size) => {
        if (isCurrent()) {
          setSizes((current) => ({ ...current, [size.path]: size }));
        }
      });
    } catch (invokeError) {
      if (isCurrent()) {
        setError(String(invokeError));
      }
    } finally {
      if (isCurrent()) {
        operationRef.current = null;
        setMeasuring(false);
      }
    }
  }

  function stop() {
    if (operationRef.current) {
      void cancelOperation(operationRef.current).catch(() => undefined);
    }
  }

  useEffect(() => {
    void refresh();
    void measure();
    return () => {
      requestRef.current += 1;
      stop();
      operationRef.current = null;
    };
    // Runs once. Only refs and setters are used.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { list, sizes, measuring, error, refresh, sort, setSort };
}
