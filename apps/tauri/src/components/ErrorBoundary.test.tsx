import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

it('keeps the rest of the window and shows the page again on request', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  let broken = true;
  function Page() {
    if (broken) {
      throw new Error('broken');
    }
    return <p>Page</p>;
  }
  render(
    <>
      <nav>Sidebar</nav>
      <ErrorBoundary>
        <Page />
      </ErrorBoundary>
    </>,
  );
  expect(screen.getByRole('alert')).toHaveTextContent('could not be shown');
  expect(screen.getByText('Sidebar')).toBeInTheDocument();
  broken = false;
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(screen.getByText('Page')).toBeInTheDocument();
});
