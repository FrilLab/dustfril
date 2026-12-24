import type { ReactNode } from 'react';
import { useTranslate } from '../../i18n/language';

type EmptyStateProps = {
  /** A dictionary key. */
  message: string;
  compact?: boolean;
  icon?: ReactNode;
};

export function EmptyState(props: EmptyStateProps) {
  const t = useTranslate();
  return (
    <div className={`empty-state${props.compact ? ' empty-state-compact' : ''}`}>
      {props.icon ? <div className="empty-state-icon">{props.icon}</div> : null}
      <p>{t(props.message)}</p>
    </div>
  );
}
