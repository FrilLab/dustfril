import { useEffect, useRef } from 'react';

const isMac = () => navigator.userAgent.includes('Macintosh');

type Shortcuts = { onPalette: () => void; onSettings: () => void };

/**
 * Shortcuts of the whole window. They use the Command key on a Mac, where
 * Control belongs to the text fields, and do nothing while a dialog is open.
 */
export function useShortcuts(shortcuts: Shortcuts) {
  const latest = useRef(shortcuts);
  latest.current = shortcuts;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const command = isMac() ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
      if (
        !command ||
        event.altKey ||
        event.shiftKey ||
        event.defaultPrevented ||
        document.querySelector('[aria-modal="true"]')
      ) {
        return;
      }
      if (event.key.toLowerCase() === 'k') {
        event.preventDefault();
        latest.current.onPalette();
      } else if (event.key === ',') {
        event.preventDefault();
        latest.current.onSettings();
      } else if (event.key.toLowerCase() === 'f') {
        const search = document.querySelector<HTMLInputElement>('[data-view-search]');
        if (search) {
          event.preventDefault();
          search.focus();
          search.select();
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
