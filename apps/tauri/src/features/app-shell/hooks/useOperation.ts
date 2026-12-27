import { useReducer, useRef, useState } from 'react';
import { cancelOperation } from '../../../lib/tauri';
import {
  idleAsyncOperation,
  OPERATION_CANCELLED,
  STOPPED_WITHOUT_RESULT,
  reduceAsyncOperation,
  type AsyncOperationState,
} from '../../../model/async';
import { showToast } from '../../../model/toast';

/** How a run ended. An outdated run was replaced or no longer belongs here. */
export type OperationOutcome = 'success' | 'error' | 'stopped' | 'outdated';

export type Operation<T> = {
  state: AsyncOperationState<T>;
  running: boolean;
  stopping: boolean;
  run: (
    start: (operationId: string) => Promise<T>,
    warnings?: (data: T) => string[],
  ) => Promise<OperationOutcome>;
  stop: () => void;
  /** Changes the result without a new run. */
  replace: (data: T) => void;
  /** Forgets the result, and stops a run that would replace it. */
  invalidate: () => void;
};

/** Runs one explicit check that can be stopped, and keeps its last result. */
export function useOperation<T>(): Operation<T> {
  const [state, dispatch] = useReducer(reduceAsyncOperation<T>, idleAsyncOperation<T>());
  const [stopping, setStopping] = useState(false);
  const requestRef = useRef(0);
  const operationRef = useRef<string | null>(null);

  async function run(
    start: (operationId: string) => Promise<T>,
    warnings?: (data: T) => string[],
  ): Promise<OperationOutcome> {
    const requestId = ++requestRef.current;
    const operationId = crypto.randomUUID();
    operationRef.current = operationId;
    setStopping(false);
    dispatch({ type: 'start', requestId });
    try {
      const data = await start(operationId);
      dispatch({ type: 'success', requestId, data, warnings: warnings?.(data) });
      return requestId === requestRef.current ? 'success' : 'outdated';
    } catch (invokeError) {
      const error = String(invokeError);
      const stopped = error === OPERATION_CANCELLED;
      dispatch(stopped ? { type: 'stopped', requestId } : { type: 'error', requestId, error });
      if (requestId !== requestRef.current) {
        return 'outdated';
      }
      if (stopped) {
        showToast(STOPPED_WITHOUT_RESULT);
      }
      return stopped ? 'stopped' : 'error';
    } finally {
      if (operationRef.current === operationId) {
        operationRef.current = null;
        setStopping(false);
      }
    }
  }

  function stop() {
    if (operationRef.current) {
      setStopping(true);
      void cancelOperation(operationRef.current).catch(() => setStopping(false));
    }
  }

  function replace(data: T) {
    dispatch({ type: 'success', requestId: requestRef.current, data });
  }

  function invalidate() {
    stop();
    operationRef.current = null;
    setStopping(false);
    dispatch({ type: 'invalidate', requestId: ++requestRef.current });
  }

  return { state, running: state.status === 'loading', stopping, run, stop, replace, invalidate };
}
