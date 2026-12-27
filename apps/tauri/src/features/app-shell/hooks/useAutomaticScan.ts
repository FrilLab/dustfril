import { useEffect } from 'react';
import type { ReviewScan } from './useReviewScan';

type AutomaticScan = {
  /** The page of the scan is on screen. */
  shown: boolean;
  /** Something is running that the scan has to wait for. */
  blocked: boolean;
  scan: Pick<ReviewScan<never, unknown>, 'review' | 'running' | 'error'>;
  start: () => unknown;
  /** The result no longer matches the disk. It stays on screen meanwhile. */
  outdated?: boolean;
};

/**
 * Starts a scan that only reads when its page is first shown. A scan that was
 * stopped or failed is not repeated on its own. Returns whether it is waiting.
 */
export function useAutomaticScan({ shown, blocked, scan, start, outdated }: AutomaticScan) {
  const wanted =
    shown && !scan.running && scan.error === null && (scan.review === null || Boolean(outdated));
  const starts = wanted && !blocked;
  useEffect(() => {
    if (starts) {
      void start();
    }
    // `start` changes on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [starts]);
  return wanted && blocked;
}
