import type { ReactNode } from 'react';

export type StatusTone = 'info' | 'warning' | 'danger' | 'neutral';

type StatusBannerProps = {
  tone?: StatusTone;
  role?: 'status' | 'alert';
  children: ReactNode;
  className?: string;
};

export function StatusBanner({
  tone = 'warning',
  role = 'status',
  children,
  className,
}: StatusBannerProps) {
  return (
    <div
      role={role}
      className={['ui-banner', `ui-banner-${tone}`, className].filter(Boolean).join(' ')}
    >
      {children}
    </div>
  );
}
