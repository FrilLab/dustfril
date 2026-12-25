import { useEffect, useRef, useState } from 'react';
import { summarizeCleanup } from '../../../lib/tauri';
import type { CleanupCheck } from '../../../model/cleanupOverview';
import type { CleanupSummary } from '../../../types/review';

export type CleanupOverviewState = {
  checks: CleanupCheck[];
  summary: CleanupSummary | null;
  /** Why the results could not be brought together. */
  error: string | null;
  running: boolean;
  stopping: boolean;
  /** The last run was stopped, so not every check is up to date. */
  stopped: boolean;
  start: () => void;
  stop: () => void;
};

/**
 * Runs the checks one after another on request, and brings together whatever
 * results exist. `changes` are values that change when items were removed.
 */
export function useCleanupOverview(
  checks: CleanupCheck[],
  steps: Array<{ run: () => Promise<unknown>; stop: () => void }>,
  changes: unknown[],
): CleanupOverviewState {
  const [summary, setSummary] = useState<CleanupSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [stopped, setStopped] = useState(false);
  const stopRef = useRef(false);
  // The functions of the latest render know what is running now.
  const stepsRef = useRef(steps);
  stepsRef.current = steps;

  const reviewIds = checks.flatMap(({ reviewId }) => reviewId ?? []);

  useEffect(() => {
    if (!reviewIds.length) {
      setSummary(null);
      setError(null);
      return;
    }
    let current = true;
    summarizeCleanup(reviewIds)
      .then((result) => {
        if (current) {
          setSummary(result);
          setError(null);
        }
      })
      .catch((invokeError) => {
        if (current) {
          setSummary(null);
          setError(String(invokeError));
        }
      });
    return () => {
      current = false;
    };
  }, [reviewIds.join('\n'), ...changes]);

  async function run() {
    stopRef.current = false;
    setRunning(true);
    setStopping(false);
    setStopped(false);
    try {
      for (let index = 0; index < stepsRef.current.length && !stopRef.current; index += 1) {
        // A failed check says so itself. The others still run.
        await stepsRef.current[index].run().catch(() => undefined);
      }
    } finally {
      setStopped(stopRef.current);
      setRunning(false);
    }
  }

  function stop() {
    stopRef.current = true;
    setStopping(true);
    stepsRef.current.forEach((step) => step.stop());
  }

  return {
    checks: checks.map((check) =>
      check.reviewId && summary?.expired?.includes(check.reviewId)
        ? { id: check.id, state: 'idle' as const }
        : check,
    ),
    summary,
    error,
    running,
    stopping,
    stopped,
    start: () => void run(),
    stop,
  };
}
