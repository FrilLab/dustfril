import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hideToast, showToast } from '../model/toast';
import { ScanMark } from './OperationNotice';
import { ToastMessage } from './ToastMessage';

describe('ToastMessage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    act(hideToast);
    vi.useRealTimers();
  });
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

  it('goes away within five seconds', () => {
    render(<ToastMessage />);
    act(() => showToast('Stopped'));
    expect(screen.getByRole('status')).toHaveTextContent('Stopped');
    wait(4_000);
    expect(screen.getByText('Stopped')).toBeInTheDocument();
    wait(1_000);
    expect(screen.queryByText('Stopped')).toBeNull();
  });

  it('gives a new message its full time, and replaces the one before', () => {
    render(<ToastMessage />);
    act(() => showToast('Stopped'));
    wait(4_000);
    act(() => showToast('Copied'));
    wait(4_000);
    expect(screen.queryByText('Stopped')).toBeNull();
    expect(screen.getByText('Copied')).toBeInTheDocument();
  });

  it('waits while it is pointed at, and can be closed', () => {
    render(<ToastMessage />);
    act(() => showToast('Stopped'));
    fireEvent.pointerEnter(screen.getByText('Stopped').parentElement!);
    wait(20_000);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText('Stopped')).toBeNull();
    // A message that was closed under the pointer does not hold the next one.
    act(() => showToast('Copied'));
    wait(5_000);
    expect(screen.queryByText('Copied')).toBeNull();
  });
});

describe('ScanMark', () => {
  const marks = () => screen.queryAllByRole('button').map(({ textContent }) => textContent);
  const cancelled = 'Operation cancelled';

  it('stays with a result for as long as its limits hold', () => {
    const { rerender } = render(<ScanMark scan={{ review: {}, running: false, error: null }} />);
    expect(marks()).toEqual([]);
    rerender(<ScanMark scan={{ review: { cancelled: true }, running: false }} outdated />);
    expect(marks()).toEqual(['Partial result', 'Changed since']);
    rerender(
      <ScanMark
        scan={{ review: { warnings: ['The scan was stopped. Only a part.'] }, running: false }}
      />,
    );
    expect(marks()).toEqual(['Partial result']);
    rerender(<ScanMark scan={{ review: {}, running: false, error: cancelled }} />);
    expect(marks()).toEqual(['Earlier result']);
    rerender(<ScanMark scan={{ review: null, running: false, error: cancelled }} />);
    expect(marks()).toEqual(['Stopped']);
    rerender(<ScanMark scan={{ review: null, running: true, error: cancelled }} />);
    expect(marks()).toEqual([]);
  });
});
