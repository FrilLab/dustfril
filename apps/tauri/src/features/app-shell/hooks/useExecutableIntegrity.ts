import { useRef, useState } from 'react';
import { acceptIntegrityChange, scanExecutableIntegrity } from '../../../lib/tauri';
import { operationData, type AsyncOperationState } from '../../../model/async';
import type { ExecutableObservation, IntegrityScanResponse } from '../../../types/workflow';
import { useOperation } from './useOperation';

export const defaultIntegrityTools = ['node', 'bun', 'cargo', 'rustc', 'git', 'java', 'gradle'];

export type ExecutableIntegrityState = {
  operation: AsyncOperationState<IntegrityScanResponse>;
  result: IntegrityScanResponse | undefined;
  running: boolean;
  stopping: boolean;
  busy: boolean;
  stop: () => void;
  scan: (tools: string[]) => Promise<void>;
  /** Makes the state shown for a changed tool its new baseline. */
  accept: (observation: ExecutableObservation) => Promise<void>;
  accepting: boolean;
  acceptError: string | null;
};

export function useExecutableIntegrity(): ExecutableIntegrityState {
  const operation = useOperation<IntegrityScanResponse>();
  /** Counts scans, so that an answer about an older one is not shown. */
  const requestRef = useRef(0);
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);

  async function scan(tools: string[]) {
    requestRef.current += 1;
    setAcceptError(null);
    await operation.run((id) => scanExecutableIntegrity({ tools: [...tools] }, id));
  }

  const result = operationData(operation.state);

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
        operation.replace({ ...result, checks });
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
    operation: operation.state,
    result,
    running: operation.running,
    stopping: operation.stopping,
    busy: operation.running || accepting,
    stop: operation.stop,
    scan,
    accept,
    accepting,
    acceptError,
  };
}
