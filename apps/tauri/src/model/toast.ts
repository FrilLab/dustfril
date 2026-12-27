import { useSyncExternalStore } from 'react';

export type Toast = { id: number; text: string };

let current: Toast | null = null;
let lastId = 0;
const listeners = new Set<() => void>();

function set(toast: Toast | null) {
  current = toast;
  listeners.forEach((listener) => listener());
}

/**
 * Says for a moment what just happened. Only for what the user can miss without
 * harm: errors, choices, and limits of a result need a place that stays.
 */
export function showToast(text: string) {
  lastId += 1;
  set({ id: lastId, text });
}

export function hideToast() {
  set(null);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useToast() {
  return useSyncExternalStore(subscribe, () => current);
}
