import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IconButton } from './IconButton';

afterEach(() => vi.useRealTimers());

const tooltip = () => document.querySelector('.tooltip');

describe('IconButton', () => {
  it('is named for screen readers and explains itself on hover', () => {
    vi.useFakeTimers();
    render(<IconButton label="Copy path" about="/a" icon={<svg />} />);
    const button = screen.getByRole('button', { name: 'Copy path /a' });
    fireEvent.pointerEnter(button);
    expect(tooltip()).toBeNull();
    act(() => vi.advanceTimersByTime(400));
    expect(tooltip()).toHaveTextContent('Copy path');
    fireEvent.pointerLeave(button);
    expect(tooltip()).toBeNull();
  });

  it('explains itself on keyboard focus and hides with Escape', () => {
    render(<IconButton label="Copy path" icon={<svg />} />);
    const button = screen.getByRole('button');
    vi.spyOn(button, 'matches').mockImplementation((selector) => selector === ':focus-visible');
    fireEvent.focus(button);
    expect(tooltip()).toHaveTextContent('Copy path');
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(tooltip()).toBeNull();
  });
});
