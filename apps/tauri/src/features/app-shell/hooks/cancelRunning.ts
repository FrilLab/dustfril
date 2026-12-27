import { cancelOperation } from '../../../lib/tauri';

const RETRY_INTERVAL_MS = 100;

/**
 * Stops an operation. A request can arrive before the operation is registered,
 * so it is repeated until the operation has seen it or has ended.
 */
export async function cancelRunning(operationId: string, isRunning: () => boolean) {
  while (isRunning()) {
    if (await cancelOperation(operationId).catch(() => false)) {
      return;
    }
    await new Promise((resolve) => window.setTimeout(resolve, RETRY_INTERVAL_MS));
  }
}
