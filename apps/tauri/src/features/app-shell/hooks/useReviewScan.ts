import { useRef, useState } from 'react';
import { cancelOperation } from '../../../lib/tauri';
import type { Review, ReviewScanProgress } from '../../../types/review';

export type ReviewScan<Request> = {
  review: Review | null;
  scannedAt: number | null;
  progress: ReviewScanProgress | null;
  running: boolean;
  stopping: boolean;
  error: string | null;
  scan: (request: Request) => Promise<void>;
  stop: () => void;
  clear: () => void;
};

/** Runs one explicit, cancellable scan whose result can be cleaned after review. */
export function useReviewScan<Request>(
  run: (
    request: Request,
    operationId: string,
    onProgress: (progress: ReviewScanProgress) => void,
  ) => Promise<Review>,
): ReviewScan<Request> {
  const [review, setReview] = useState<Review | null>(null);
  const [scannedAt, setScannedAt] = useState<number | null>(null);
  const [progress, setProgress] = useState<ReviewScanProgress | null>(null);
  const [running, setRunning] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const operationRef = useRef<string | null>(null);

  async function scan(request: Request) {
    const operationId = crypto.randomUUID();
    operationRef.current = operationId;
    setRunning(true);
    setStopping(false);
    setProgress(null);
    setError(null);
    const isCurrent = () => operationRef.current === operationId;
    try {
      const result = await run(
        request,
        operationId,
        (update) => isCurrent() && setProgress(update),
      );
      if (isCurrent()) {
        setReview(result);
        setScannedAt(Date.now());
      }
    } catch (invokeError) {
      if (isCurrent()) {
        setError(String(invokeError));
      }
    } finally {
      if (isCurrent()) {
        operationRef.current = null;
        setRunning(false);
      }
    }
  }

  function stop() {
    if (operationRef.current) {
      setStopping(true);
      void cancelOperation(operationRef.current).catch(() => setStopping(false));
    }
  }

  function clear() {
    if (operationRef.current) {
      void cancelOperation(operationRef.current).catch(() => undefined);
      operationRef.current = null;
    }
    setReview(null);
    setScannedAt(null);
    setError(null);
    setRunning(false);
  }

  return { review, scannedAt, progress, running, stopping, error, scan, stop, clear };
}
