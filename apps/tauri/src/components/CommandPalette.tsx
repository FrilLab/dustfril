import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { useTranslate } from '../i18n/language';
import { Dialog } from './ui/Dialog';

export type Command = {
  id: string;
  /** Translated, because the search runs on what is shown. */
  label: string;
  group: string;
  disabled?: boolean;
  run: () => void;
};

/** Goes to a page or starts an action. It never removes anything itself. */
export function CommandPalette({
  commands,
  onClose,
}: {
  commands: Command[];
  onClose: () => void;
}) {
  const t = useTranslate();
  const id = useId();
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const matches = useMemo(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    return commands.filter(({ label, group, disabled }) => {
      const haystack = `${group} ${label}`.toLowerCase();
      return !disabled && words.every((word) => haystack.includes(word));
    });
  }, [commands, text]);
  const current = matches[Math.min(active, matches.length - 1)];

  function run(command: Command | undefined) {
    if (command) {
      onClose();
      command.run();
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    // Enter also ends the composition of Korean and Japanese text.
    if (event.nativeEvent.isComposing) {
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && matches.length) {
      event.preventDefault();
      setActive((matches.indexOf(current) + step + matches.length) % matches.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      run(current);
    }
  }

  return (
    <Dialog labelledBy={`${id}-title`} className="command-palette" onClose={onClose}>
      <h2 id={`${id}-title`} className="visually-hidden">
        {t('Go to or run')}
      </h2>
      <input
        data-autofocus
        role="combobox"
        aria-expanded="true"
        aria-controls={`${id}-list`}
        aria-activedescendant={current ? `${id}-${current.id}` : undefined}
        aria-label={t('Go to or run')}
        placeholder={t('Go to a page or run an action')}
        value={text}
        spellCheck={false}
        autoComplete="off"
        onChange={(event) => {
          setText(event.currentTarget.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
      />
      <ul id={`${id}-list`} role="listbox" aria-label={t('Go to or run')}>
        {matches.map((command) => (
          <li
            key={command.id}
            id={`${id}-${command.id}`}
            role="option"
            aria-selected={command === current}
            ref={(element) => {
              if (command === current) {
                element?.scrollIntoView?.({ block: 'nearest' });
              }
            }}
            onPointerMove={() => setActive(matches.indexOf(command))}
            onClick={() => run(command)}
          >
            <span>{command.label}</span>
            <small>{command.group}</small>
          </li>
        ))}
      </ul>
      {matches.length ? null : <p className="muted-copy">{t('Nothing matches.')}</p>}
    </Dialog>
  );
}
