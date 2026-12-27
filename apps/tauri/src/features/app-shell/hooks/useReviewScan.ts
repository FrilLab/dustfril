import { useRef, useState } from 'react';
import { cancelOperation, continueReview } from '../../../lib/tauri';
import { OPERATION_CANCELLED, STOPPED_WITHOUT_RESULT, STOPPED_WITH_PART, wasStopped } from '../../../model/async';
import { showToast } from '../../../model/toast';
import { withoutPaths } from '../../../model/selection';
import type { Review, ReviewScanProgress } from '../../../types/review';
import type { CleanupResultResponse } from '../../../types/workflow';

export type ReviewScan<Request, Result = Review, Progress = ReviewScanProgress> = {
  review: Result | null;
  /** What the shown result was made for. */
  reviewed: Request | null;
  scannedAt: number | null;
  progress: Progress | null;
  running: boolean;
  stopping: boolean;
  error: string | null;
  scan: (request: Request) => Promise<void>;
  stop: () => void;
  clear: () => void;
};

/** A scan whose result can be cleaned, and follows what cleanups change. */
export type CleanableScan<Request, Result = Review> = ReviewScan<Request, Result> & {
  /** Items are being checked again. The list can be used meanwhile. */
  updating: boolean;
  updateError: string | null;
  /** Something was removed from the result since the scan. */
  cleaned: boolean;
  /** Takes out what is gone at once, without reading anything. */
  drop: (result: CleanupResultResponse) => void;
  /** Checks again what cleanups and restores touched. Never a full scan. */
  update: () => Promise<void>;
};

/** Runs one explicit, cancellable scan and keeps its last result. */
export function useReviewScan<Request, Result = Review, Progress = ReviewScanProgress>(
  run: (
    request: Request,
    operationId: string,
    onProgress: (progress: Progress) => void,
  ) => Promise<Result>,
): ReviewScan<Request, Result, Progress> & {
  replace: (change: (current: Result) => Result) => void;
} {
  const [review, setReview] = useState<Result | null>(null);
  const [reviewed, setReviewed] = useState<Request | null>(null);
  const [scannedAt, setScannedAt] = useState<number | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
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
        setReviewed(() => request);
        setScannedAt(Date.now());
        if (wasStopped(result)) {
          showToast(STOPPED_WITH_PART);
        }
      }
    } catch (invokeError) {
      if (isCurrent()) {
        setError(String(invokeError));
        if (String(invokeError) === OPERATION_CANCELLED) {
          showToast(STOPPED_WITHOUT_RESULT);
        }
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
    setReviewed(null);
    setScannedAt(null);
    setError(null);
    setRunning(false);
  }

  function replace(change: (current: Result) => Result) {
    setReview((current) => current && change(current));
  }

  return {
    review,
    reviewed,
    scannedAt,
    progress,
    running,
    stopping,
    error,
    scan,
    stop,
    clear,
    replace,
  };
}

type Part<Result> = {
  get: (result: Result) => Review;
  set: (result: Result, review: Review) => Result;
};

const wholeReview: Part<Review> = { get: (review) => review, set: (_, review) => review };

/** A review scan whose items can be removed and put back. */
export function useCleanableScan<Request>(
  run: Parameters<typeof useReviewScan<Request>>[0],
): CleanableScan<Request>;
export function useCleanableScan<Request, Result>(
  run: Parameters<typeof useReviewScan<Request, Result>>[0],
  part: Part<Result>,
): CleanableScan<Request, Result>;
export function useCleanableScan<Request>(
  run: Parameters<typeof useReviewScan<Request>>[0],
  part: Part<Review> = wholeReview,
): CleanableScan<Request> {
  const { replace, ...scan } = useReviewScan(run);
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  /** When something was last removed from the result. */
  const [cleanedAt, setCleanedAt] = useState<number | null>(null);
  /** The review on screen, also for an update that started before it. */
  const shownRef = useRef<string | null>(null);
  shownRef.current = scan.review && part.get(scan.review).id;
  const updateRef = useRef<{ again: boolean; gone: string[] } | null>(null);

  function without(review: Review, gone: string[]) {
    const candidates = withoutPaths(review.candidates, gone);
    return candidates.length === review.candidates.length ? review : { ...review, candidates };
  }

  function drop({ deletedPaths }: CleanupResultResponse) {
    updateRef.current?.gone.push(...deletedPaths);
    if (deletedPaths.length) {
      setCleanedAt(Date.now());
    }
    replace((current) => {
      const review = part.get(current);
      const left = without(review, deletedPaths);
      return left === review ? current : part.set(current, left);
    });
  }

  async function update() {
    if (updateRef.current) {
      // Something else changed after the running check started.
      updateRef.current.again = true;
      return;
    }
    if (!shownRef.current) {
      return;
    }
    const state = { again: true, gone: [] as string[] };
    updateRef.current = state;
    let id = shownRef.current;
    // A new scan or another target can replace the review at any time.
    const known = new Set([id]);
    const isShown = () => shownRef.current !== null && known.has(shownRef.current);
    setUpdating(true);
    setUpdateError(null);
    try {
      while (state.again && isShown()) {
        state.again = false;
        const next = await continueReview(id, crypto.randomUUID());
        if (next && isShown()) {
          id = next.id;
          known.add(id);
          // What was removed during this check is taken out by the next one.
          const left = state.again ? without(next, state.gone) : next;
          replace((current) => (known.has(part.get(current).id) ? part.set(current, left) : current));
        }
      }
    } catch (invokeError) {
      if (isShown()) {
        setUpdateError(String(invokeError));
      }
    } finally {
      updateRef.current = null;
      setUpdating(false);
    }
  }

  return {
    ...scan,
    scan: (request) => {
      setUpdateError(null);
      return scan.scan(request);
    },
    clear: () => {
      setUpdateError(null);
      scan.clear();
    },
    updating,
    updateError,
    cleaned: cleanedAt !== null && scan.scannedAt !== null && cleanedAt >= scan.scannedAt,
    drop,
    update,
  };
}
