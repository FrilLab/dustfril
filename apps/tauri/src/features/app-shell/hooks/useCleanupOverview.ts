import { useEffect, useState } from 'react';
import { summarizeCleanup } from '../../../lib/tauri';
import type { CleanupCheck } from '../../../model/cleanupOverview';
import type { CleanupSummary } from '../../../types/review';
import { useSequence, type Sequence, type SequenceStep } from './useSequence';

export type CleanupOverviewState = Sequence & {
  checks: CleanupCheck[];
  summary: CleanupSummary | null;
  /** Why the results could not be brought together. */
  error: string | null;
};

/**
 * Runs the checks one after another on request, and brings together whatever
 * results exist. `changes` are values that change when items were removed.
 */
export function useCleanupOverview(
  checks: CleanupCheck[],
  steps: SequenceStep[],
  changes: unknown[],
): CleanupOverviewState {
  const [summary, setSummary] = useState<CleanupSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sequence = useSequence(steps);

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

  return {
    checks: checks.map((check) =>
      check.reviewId && summary?.expired?.includes(check.reviewId)
        ? { id: check.id, state: 'idle' as const }
        : check,
    ),
    summary,
    error,
    ...sequence,
  };
}
