import type { ReactNode } from 'react';
import { useTranslate } from '../../i18n/language';

type ViewSwitchProps<T extends string> = {
  label: string;
  options: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  children: ReactNode;
};

/** Pages that share one tab, with the bar that chooses between them. */
export function ViewSwitch<T extends string>(props: ViewSwitchProps<T>) {
  const t = useTranslate();
  return (
    <div className="security-shell">
      <div className="workspace-toolbar">
        <div className="workspace-filters" role="group" aria-label={t(props.label)}>
          {props.options.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={`filter-pill${id === props.value ? ' filter-pill-active' : ''}`}
              aria-pressed={id === props.value}
              onClick={() => props.onChange(id)}
            >
              {t(label)}
            </button>
          ))}
        </div>
      </div>
      {props.children}
    </div>
  );
}
