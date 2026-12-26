import { Component, type ReactNode } from 'react';
import { useTranslate } from '../i18n/language';
import { Button } from './ui/Button';
import { StatusBanner } from './ui/StatusBanner';

type ErrorBoundaryProps = { children: ReactNode };

/** Keeps one broken page from taking the whole window with it. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? (
      <PageFailed onRetry={() => this.setState({ failed: false })} />
    ) : (
      this.props.children
    );
  }
}

function PageFailed({ onRetry }: { onRetry: () => void }) {
  const t = useTranslate();
  return (
    <div className="view-scroll">
      <StatusBanner tone="danger" role="alert">
        {t(
          'This page could not be shown. Nothing was changed by it, and the other pages still work.',
        )}
      </StatusBanner>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        {t('Try again')}
      </Button>
    </div>
  );
}
