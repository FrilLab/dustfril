import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronDownIcon, FolderIcon, UpIcon } from '../../../components/icons';
import { Button } from '../../../components/ui/Button';
import { IconButton } from '../../../components/ui/IconButton';
import { useTranslate } from '../../../i18n/language';
import { translatePathError } from '../../../i18n/messages';
import { suggestDirectories } from '../../../lib/tauri';
import { abbreviateHome, leafName, parentPath } from '../../../model/presentation';
import { ALL_WORKSPACES } from '../../../model/workspaces';

const SUGGESTION_DELAY_MS = 150;

type PathComboboxProps = {
  root: string;
  /** The resolved home folder, shown as `~`. */
  home: string | null;
  /** Saved workspaces, in the order the user added them. */
  workspaces: string[];
  /** Whether every saved workspace is shown together. */
  showAll: boolean;
  allowAll: boolean;
  busy: boolean;
  onSelectScope: (scope: string) => void;
  /** Opens a typed path. Rejects with the reason when it is not a folder. */
  onOpenPath: (path: string) => Promise<void>;
  /** Lets the user choose a folder in the system dialog, then opens it. */
  onBrowse: () => Promise<void>;
};

type PathOption = {
  key: string;
  label: string;
  detail?: string;
  title?: string;
  current: boolean;
  select: () => void;
};

/** Shows the open folder and moves to another one. It never starts a scan. */
export function PathCombobox(props: PathComboboxProps) {
  const t = useTranslate();
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef(0);
  const windowLeftRef = useRef(false);
  /** What the user typed, or null while the open folder is shown. */
  const [draft, setDraft] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const { root, home, showAll, busy } = props;
  const parent = showAll || !root ? null : parentPath(root);
  const short = (path: string) => abbreviateHome(path, home);

  function reset() {
    requestRef.current += 1;
    setDraft(null);
    setOpen(false);
    setActiveKey(null);
    setError(null);
  }

  useEffect(reset, [root, showAll, busy]);

  useEffect(() => {
    if (!draft?.trim()) {
      setSuggestions([]);
      return;
    }
    let current = true;
    const timer = window.setTimeout(() => {
      suggestDirectories(draft)
        .then((paths) => current && setSuggestions(paths))
        .catch(() => current && setSuggestions([]));
    }, SUGGESTION_DELAY_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [draft]);

  async function run(action: () => Promise<void>) {
    const requestId = ++requestRef.current;
    setOpen(false);
    setActiveKey(null);
    setError(null);
    try {
      await action();
      if (requestId === requestRef.current) {
        reset();
      }
    } catch (reason) {
      // Typing again or leaving the field makes the message obsolete.
      if (requestId === requestRef.current) {
        setError(String(reason));
      }
    }
  }

  const selectScope = (scope: string) => {
    reset();
    props.onSelectScope(scope);
  };

  const matches = (...texts: string[]) =>
    draft === null || texts.some((text) => comparable(text).includes(comparable(draft)));

  const saved: PathOption[] = props.workspaces
    .filter((path) => matches(path, short(path)))
    .map((path) => ({
      key: `saved:${path}`,
      label: leafName(path),
      detail: short(path),
      title: path,
      current: !showAll && path === root,
      select: () => selectScope(path),
    }));
  if (props.allowAll && props.workspaces.length > 1 && matches(t('All saved workspaces'))) {
    saved.unshift({
      key: 'all',
      label: t('All saved workspaces'),
      current: showAll,
      select: () => selectScope(ALL_WORKSPACES),
    });
  }
  const groups = [
    { label: t('Saved workspaces'), options: saved },
    {
      label: t('Home folder'),
      options:
        home && matches(home, '~')
          ? [
              {
                key: 'home',
                label: '~',
                detail: home,
                title: home,
                current: !showAll && home === root,
                select: () => void run(() => props.onOpenPath(home)),
              },
            ]
          : [],
    },
    {
      label: t('Folders'),
      options: suggestions.map((path) => ({
        key: `folder:${path}`,
        label: leafName(path),
        detail: short(path),
        title: path,
        current: !showAll && path === root,
        select: () => void run(() => props.onOpenPath(path)),
      })),
    },
  ].filter(({ options }) => options.length);
  const options = groups.flatMap((group) => group.options);
  const expanded = open && !busy && options.length > 0;
  // Paths can hold spaces, which an element id must not.
  const optionId = (option: PathOption) => `${id}-option-${options.indexOf(option)}`;
  const active = expanded ? options.find((option) => option.key === activeKey) : undefined;

  useEffect(() => {
    // Not implemented by jsdom.
    menuRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({
      block: 'nearest',
    });
  }, [active?.key]);

  function move(step: 1 | -1) {
    if (!expanded) {
      setOpen(true);
      return;
    }
    const index = options.findIndex((option) => option.key === active?.key);
    const start = index === -1 && step === -1 ? 0 : index;
    setActiveKey(options[(start + step + options.length) % options.length].key);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Enter and the arrows belong to the input method while it composes text.
    // WebKit reports the final Enter only through the legacy key code.
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault();
        move(event.key === 'ArrowDown' ? 1 : -1);
        break;
      case 'Enter':
        event.preventDefault();
        if (active) {
          active.select();
        } else if (draft?.trim()) {
          void run(() => props.onOpenPath(draft));
        } else {
          reset();
        }
        break;
      case 'Escape':
        if (open || draft !== null || error) {
          // Other views close their panels on Escape.
          event.stopPropagation();
          reset();
        }
        break;
    }
  }

  return (
    <div className="path-combobox">
      <IconButton
        label={t('Parent folder')}
        icon={<UpIcon />}
        disabled={busy || parent === null}
        onClick={() => parent !== null && void run(() => props.onOpenPath(parent))}
      />
      <div className="path-field" title={showAll ? undefined : root || undefined}>
        <FolderIcon />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label={t('Workspace')}
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={`${id}-menu`}
          aria-activedescendant={active && optionId(active)}
          aria-invalid={error !== null}
          aria-describedby={error ? `${id}-error` : undefined}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          disabled={busy}
          value={draft ?? (showAll ? '' : short(root))}
          placeholder={t(showAll ? 'All saved workspaces' : 'Enter a folder path')}
          data-all={showAll || undefined}
          onMouseDown={(event) => {
            // The first click selects the whole path, so typing replaces it.
            if (document.activeElement !== event.currentTarget) {
              event.preventDefault();
              event.currentTarget.focus();
            }
          }}
          onClick={() => setOpen(true)}
          onFocus={(event) => {
            if (windowLeftRef.current) {
              windowLeftRef.current = false;
              return;
            }
            event.currentTarget.select();
            setError(null);
            setOpen(true);
          }}
          onBlur={(event) => {
            // The field stays the active element when the whole window loses
            // focus. A half-typed path must survive that.
            windowLeftRef.current = document.activeElement === event.currentTarget;
            if (!windowLeftRef.current) {
              reset();
            }
          }}
          onChange={(event) => {
            requestRef.current += 1;
            setDraft(event.currentTarget.value);
            setActiveKey(null);
            setError(null);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
        />
        <button
          type="button"
          className="path-toggle"
          tabIndex={-1}
          aria-label={t('Show folders')}
          aria-expanded={expanded}
          aria-controls={`${id}-menu`}
          disabled={busy}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (expanded) {
              setOpen(false);
            } else {
              inputRef.current?.focus();
              setOpen(true);
            }
          }}
        >
          <ChevronDownIcon />
        </button>
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('Open Folder…')}
        title={t('Open Folder…')}
        disabled={busy}
        onClick={() => void run(props.onBrowse)}
      >
        <FolderIcon />
      </Button>

      {expanded ? (
        <div
          ref={menuRef}
          id={`${id}-menu`}
          className="path-menu"
          role="listbox"
          aria-label={t('Workspace')}
          // Keeps the focus, and with it the typed text, in the field.
          onMouseDown={(event) => event.preventDefault()}
        >
          {groups.map((group) => (
            <div role="group" aria-label={group.label} key={group.label}>
              <div className="path-menu-heading" aria-hidden="true">
                {group.label}
              </div>
              {group.options.map((option) => (
                <div
                  key={option.key}
                  id={optionId(option)}
                  className="path-option"
                  role="option"
                  aria-selected={option === active}
                  aria-current={option.current || undefined}
                  title={option.title}
                  onClick={option.select}
                >
                  <span className="path-option-label">{option.label}</span>
                  {option.detail ? (
                    <span className="path-option-detail">{option.detail}</span>
                  ) : null}
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : null}
      {error && !expanded ? (
        <p id={`${id}-error`} className="path-error" role="alert">
          {translatePathError(t, error)}
        </p>
      ) : null}
    </div>
  );
}

/** Finder stores Hangul and accents decomposed; keyboards enter them composed. */
function comparable(text: string) {
  return text.trim().normalize('NFD').toLowerCase();
}
