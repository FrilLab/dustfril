/** What Core reports for an operation the user stopped. */
export const OPERATION_CANCELLED = 'Operation cancelled';

export const STOPPED_WITHOUT_RESULT = 'Stopped before it finished. No new result was produced.';
export const STOPPED_WITH_PART =
  'The scan was stopped. Only what was measured until then is shown, and sizes are minimums.';

/** How Core starts the warning about a review that was stopped. */
export function isStopWarning(warning: string) {
  return warning.startsWith('The scan was stopped');
}

/** Whether a result holds only what was found until the user stopped it. */
export function wasStopped(result: unknown): boolean {
  const { cancelled, warnings } = (result ?? {}) as { cancelled?: unknown; warnings?: unknown };
  return cancelled === true || (Array.isArray(warnings) && warnings.some(isStopWarning));
}

export type AsyncOperationStatus =
  | 'idle'
  | 'loading'
  | 'success'
  | 'partial'
  | 'unsupported'
  | 'empty'
  | 'stopped'
  | 'error';

export type AsyncOperationState<T> =
  | { status: 'idle'; requestId: number }
  | { status: 'loading'; requestId: number; previous?: T }
  | { status: 'success'; requestId: number; data: T }
  | { status: 'partial'; requestId: number; data: T; warnings: string[] }
  | { status: 'unsupported'; requestId: number; reason: string }
  | { status: 'empty'; requestId: number }
  | { status: 'stopped'; requestId: number; previous?: T }
  | { status: 'error'; requestId: number; error: string; previous?: T };

export type AsyncOperationAction<T> =
  | { type: 'start'; requestId: number }
  | { type: 'success'; requestId: number; data: T; warnings?: string[] }
  | { type: 'unsupported'; requestId: number; reason: string }
  | { type: 'empty'; requestId: number }
  | { type: 'stopped'; requestId: number }
  | { type: 'error'; requestId: number; error: string }
  | { type: 'invalidate'; requestId: number };

export function idleAsyncOperation<T>(requestId = 0): AsyncOperationState<T> {
  return { status: 'idle', requestId };
}

export function reduceAsyncOperation<T>(
  state: AsyncOperationState<T>,
  action: AsyncOperationAction<T>,
): AsyncOperationState<T> {
  if (action.requestId < state.requestId) {
    return state;
  }

  switch (action.type) {
    case 'start':
      return {
        status: 'loading',
        requestId: action.requestId,
        previous: operationData(state),
      };
    case 'success':
      return action.warnings?.length
        ? {
            status: 'partial',
            requestId: action.requestId,
            data: action.data,
            warnings: action.warnings,
          }
        : { status: 'success', requestId: action.requestId, data: action.data };
    case 'unsupported':
      return { status: 'unsupported', requestId: action.requestId, reason: action.reason };
    case 'empty':
      return { status: 'empty', requestId: action.requestId };
    case 'stopped':
      return {
        status: 'stopped',
        requestId: action.requestId,
        previous: operationData(state),
      };
    case 'error':
      return {
        status: 'error',
        requestId: action.requestId,
        error: action.error,
        previous: operationData(state),
      };
    case 'invalidate':
      return { status: 'idle', requestId: action.requestId };
  }
}

export function operationData<T>(state: AsyncOperationState<T>): T | undefined {
  if ('data' in state) {
    return state.data;
  }

  return 'previous' in state ? state.previous : undefined;
}
