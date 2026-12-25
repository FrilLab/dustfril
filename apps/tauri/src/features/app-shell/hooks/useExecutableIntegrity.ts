import { useCallback, useReducer, useRef, useState } from 'react';
import { acceptIntegrityChange, scanExecutableIntegrity } from '../../../lib/tauri';
import {
  idleAsyncOperation,
  reduceAsyncOperation,
  operationData,
  type AsyncOperationState,
} from '../../../model/async';
import type { ExecutableObservation, IntegrityScanResponse } from '../../../types/workflow';

export const defaultIntegrityTools = ['node', 'bun', 'cargo', 'rustc', 'git', 'java', 'gradle'];

export type ExecutableIntegrityState = {
  operation: AsyncOperationState<IntegrityScanResponse>;
  result: IntegrityScanResponse | undefined;
  busy: boolean;
  scan: (tools: string[]) => Promise<void>;
  /** Makes the state shown for a changed tool its new baseline. */
  accept: (observation: ExecutableObservation) => Promise<void>;
  accepting: boolean;
  acceptError: string | null;
};

export function useExecutableIntegrity(): ExecutableIntegrityState {
  const [operation, dispatch] = useReducer(
    reduceAsyncOperation<IntegrityScanResponse>,
    idleAsyncOperation<IntegrityScanResponse>(),
  );
  const requestRef = useRef(0);
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);

  const scan = useCallback(async (tools: string[]) => {
    const requestId = ++requestRef.current;
    setAcceptError(null);
    dispatch({ type: 'start', requestId });

    try {
      const response = await scanExecutableIntegrity({ tools: [...tools] });
      dispatch({ type: 'success', requestId, data: response });
    } catch (error) {
      dispatch({ type: 'error', requestId, error: String(error) });
    }
  }, []);

  const result = operationData(operation);

  async function accept(observation: ExecutableObservation) {
    if (!result) {
      return;
    }
    const requestId = requestRef.current;
    setAccepting(true);
    setAcceptError(null);
    try {
      await acceptIntegrityChange(
        observation.requestedTool,
        observation.resolvedPath,
        observation.sha256,
      );
      if (requestId === requestRef.current) {
        const checks = result.checks.map((check) =>
          check.requestedTool === observation.requestedTool
            ? { ...check, status: 'unchanged' as const, previousObservation: observation }
            : check,
        );
        dispatch({ type: 'success', requestId, data: { ...result, checks } });
      }
    } catch (error) {
      if (requestId === requestRef.current) {
        setAcceptError(String(error));
      }
    } finally {
      setAccepting(false);
    }
  }

  return {
    operation,
    result,
    busy: operation.status === 'loading' || accepting,
    scan,
    accept,
    accepting,
    acceptError,
  };
}
