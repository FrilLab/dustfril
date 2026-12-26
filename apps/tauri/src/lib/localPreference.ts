import { useSyncExternalStore } from 'react';

/**
 * A choice about the window that stays on this computer. A value that cannot
 * be stored still applies until the window closes.
 */
export function localPreference<Value extends string>(
  key: string,
  parse: (stored: string | null) => Value,
) {
  const listeners = new Set<() => void>();
  let value: Value | undefined;

  function get(): Value {
    if (value === undefined) {
      try {
        value = parse(localStorage.getItem(key));
      } catch {
        value = parse(null);
      }
    }
    return value;
  }

  function set(next: Value) {
    value = next;
    try {
      localStorage.setItem(key, next);
    } catch {
      // See above.
    }
    listeners.forEach((listener) => listener());
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return { get, set, use: () => useSyncExternalStore(subscribe, get) };
}
