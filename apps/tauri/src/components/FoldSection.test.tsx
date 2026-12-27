import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { countRows, FoldSection } from './SectionHeader';

const section = (rows: number) => (
  <FoldSection id="list" title="Findings" rows={rows}>
    <p>The list</p>
  </FoldSection>
);

describe('FoldSection', () => {
  it('starts with a long list closed and a short one open', () => {
    const { rerender } = render(section(5));
    expect(screen.getByText('The list')).toBeInTheDocument();
    rerender(section(6));
    expect(screen.queryByText('The list')).toBeNull();
    // Nothing to close, and the text says why there is nothing.
    rerender(section(0));
    expect(screen.getByText('The list')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('keeps what the user chose when the list changes', () => {
    const { rerender } = render(section(6));
    fireEvent.click(screen.getByRole('button', { name: 'Findings' }));
    expect(screen.getByText('The list')).toBeInTheDocument();
    rerender(section(60));
    expect(screen.getByText('The list')).toBeInTheDocument();
  });
});

describe('countRows', () => {
  it('counts in the order of the kinds and leaves out what is not there', () => {
    expect(
      countRows(['Low', 'High', 'Low'], ['Critical', 'High', 'Low'], () => 'neutral'),
    ).toEqual([
      { label: 'High', tone: 'neutral', count: 1 },
      { label: 'Low', tone: 'neutral', count: 2 },
    ]);
  });
});
