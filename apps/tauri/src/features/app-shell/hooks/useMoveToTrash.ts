import { useEffect, useRef, useState } from 'react';
import { executeCleanup, prepareCleanup, reviewRelated } from '../../../lib/tauri';
import type { Gone } from '../../../model/folder';
import { goesStraightToTrash } from '../../../model/review';
import type { CleanupRequest, ReviewCandidate } from '../../../types/review';
import type { CleanupResultResponse } from '../../../types/workflow';
import { cancelRunning } from './cancelRunning';

/** `gone` is null when the item is still there. */
export type OnTrashed = (result: CleanupResultResponse | null, gone: Gone | null) => void;

type Item = { path: string; name: string };
type Moved = Item & {
  bytes: number;
  /** Where the activity record allows to put it back. */
  putBack: { recordId: string; item: number } | null;
};

/**
 * Moves one item to the Trash. Core checks it first, exactly as it does for a
 * review. What needs a decision goes to the confirmation dialog instead. The
 * check ends without a result when `scope` changes or the page closes.
 */
export function useMoveToTrash(
  scope: string | null,
  onRunningChange: (running: boolean) => void,
  onTrashed: OnTrashed,
) {
  const [pending, setPending] = useState<(Item & { moving: boolean }) | null>(null);
  const [moved, setMoved] = useState<Moved | null>(null);
  /** Without a name it is not known whether the item was moved. */
  const [error, setError] = useState<{ name: string | null; reason: string } | null>(null);
  /** The item that DustFril leaves to its own tool. Nothing went wrong. */
  const [kept, setKept] = useState<{ name: string; candidate: ReviewCandidate } | null>(null);
  const [request, setRequest] = useState<CleanupRequest | null>(null);
  const subject = useRef<{ item: Item; candidate: ReviewCandidate } | null>(null);
  const check = useRef<{ stop: () => void } | null>(null);

  function stop() {
    check.current?.stop();
    check.current = null;
    setPending((current) => (current?.moving ? current : null));
  }

  useEffect(() => {
    setMoved(null);
    setError(null);
    setKept(null);
    return stop;
  }, [scope]);

  async function move(item: Item) {
    if (pending) {
      return;
    }
    const operationId = crypto.randomUUID();
    let checking = true;
    let stopped = false;
    const mine = {
      stop: () => {
        stopped = true;
        void cancelRunning(operationId, () => checking);
      },
    };
    check.current = mine;
    setMoved(null);
    setError(null);
    setKept(null);
    setPending({ ...item, moving: false });
    try {
      const review = await reviewRelated(item.path, operationId).finally(() => {
        checking = false;
      });
      const { target } = review;
      const candidate = review.candidates.find(({ id }) => id === target?.candidateId);
      if (stopped) {
        return;
      }
      if (!target || !candidate) {
        setError({ name: item.name, reason: target?.detail ?? 'Unavailable' });
        return;
      }
      if (candidate.action === 'reviewOnly') {
        setKept({ name: item.name, candidate });
        return;
      }
      const wanted: CleanupRequest = {
        reviewId: review.id,
        candidateIds: [candidate.id],
        mode: 'Trash',
      };
      const plan = await prepareCleanup(wanted);
      if (stopped) {
        return;
      }
      const refused = plan.items[0]?.refused;
      if (refused) {
        setError({ name: item.name, reason: refused });
        return;
      }
      subject.current = { item, candidate };
      if (!goesStraightToTrash(target, plan)) {
        setRequest(wanted);
        return;
      }
      // From here on the page can close, but the item is still moved.
      check.current = null;
      setPending({ ...item, moving: true });
      let result: CleanupResultResponse | null = null;
      onRunningChange(true);
      try {
        // The user chose exactly this item, and the Trash keeps it.
        result = await executeCleanup(plan.token, true, operationId, () => undefined);
      } finally {
        onRunningChange(false);
        finish(result);
      }
    } catch (invokeError) {
      if (!stopped) {
        // Only a move that has begun can end without a known outcome.
        setError({ name: check.current === mine ? item.name : null, reason: String(invokeError) });
      }
    } finally {
      if (!stopped) {
        check.current = null;
        setPending(null);
      }
    }
  }

  /** Follows the outcome, whether or not the dialog was needed. */
  function finish(result: CleanupResultResponse | null) {
    if (!subject.current) {
      return;
    }
    const { item, candidate } = subject.current;
    const index = result?.items?.findIndex(({ path }) => path === candidate.path) ?? -1;
    const outcome = result?.items?.[index];
    const { logicalBytes: bytes, allocatedBytes, files } = candidate.footprint;
    const gone = outcome?.status === 'movedToTrash' ? { path: item.path, bytes, allocatedBytes, files } : null;
    if (gone) {
      setMoved({
        ...item,
        bytes,
        putBack:
          outcome?.canPutBack && result?.historyId
            ? { recordId: result.historyId, item: index }
            : null,
      });
    } else if (result && !request) {
      setError({ name: item.name, reason: outcome?.reason ?? 'Nothing was cleaned' });
    }
    onTrashed(result, gone);
  }

  return {
    pending,
    moved,
    error,
    kept,
    request,
    move,
    stop,
    finish,
    closeDialog: () => setRequest(null),
    dismiss: () => {
      setMoved(null);
      setKept(null);
    },
  };
}
