import type { ReactNode } from 'react';
import { useTranslate } from '../../i18n/language';

export type TabOption<T extends string> = {
  id: T;
  label: string;
  /** A small picture before the label. */
  art?: ReactNode;
  count?: number | null;
  /** Draws a line before the tab, where another kind of page starts. */
  startsGroup?: boolean;
};

type SubNavTabsProps<T extends string> = {
  label: string;
  options: readonly TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  trailing?: ReactNode;
};

export function SubNavTabs<T extends string>({
  label,
  options,
  value,
  onChange,
  trailing,
}: SubNavTabsProps<T>) {
  const t = useTranslate();
  return (
    <div className="subnav-bar">
      <div className="subnav-tabs" role="tablist" aria-label={t(label)}>
        {options.map((option) => {
          const selected = option.id === value;
          return (
            <button
              key={option.id}
              type="button"
              role="tab"
              aria-selected={selected}
              className={`subnav-tab${selected ? ' subnav-tab-active' : ''}${option.startsGroup ? ' subnav-tab-group' : ''}`}
              onClick={() => onChange(option.id)}
            >
              {option.art}
              <span>{t(option.label)}</span>
              {option.count !== undefined && option.count !== null ? (
                <span className="subnav-tab-count tabular-nums" aria-hidden="true">
                  {option.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {trailing ? <div className="subnav-trailing">{trailing}</div> : null}
    </div>
  );
}
