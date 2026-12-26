import { render, screen } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { reviewCandidate } from '../../test/review';
import type { Review } from '../../types/review';
import { ReviewList } from './ReviewList';

function review(id: string, changes: Partial<Parameters<typeof reviewCandidate>[0]>): Review {
  return {
    id,
    scope: '/fake',
    warnings: [],
    candidates: [reviewCandidate({ owner: 'Tool', name: 'Cache', ...changes })],
  };
}

describe('ReviewList', () => {
  it('never shows a new review with the selection of the previous one', () => {
    // A layout effect sees what is on screen before other effects run.
    const onScreen: boolean[] = [];
    function Probe({ value }: { value: Review }) {
      useLayoutEffect(() => {
        onScreen.push(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Select Tool Cache' }).checked);
      });
      return (
        <ReviewList
          label="Caches"
          review={value}
          busy={false}
          onRunningChange={vi.fn()}
          onFinished={vi.fn()}
        />
      );
    }
    // Both reviews use the identity item-0 for different items.
    const { rerender } = render(
      <Probe value={review('first', { path: '/fake/a', selectedByDefault: true })} />,
    );
    rerender(<Probe value={review('second', { path: '/fake/b', selectedByDefault: false })} />);

    expect(onScreen).toEqual([true, false]);
  });

  it('marks only what sets an item apart, and keeps every warning', () => {
    const candidate = (name: string, changes: Partial<Parameters<typeof reviewCandidate>[0]>) =>
      reviewCandidate({ id: name, owner: 'Tool', name, path: `/fake/${name}`, ...changes });
    render(
      <ReviewList
        label="Caches"
        review={{
          ...review('r', {}),
          candidates: [
            candidate('sure', { confidence: 'high', shared: false }),
            candidate('guess', { confidence: 'low', shared: false }),
            candidate('shared', { confidence: 'high', shared: true }),
            candidate('account', { confidence: 'high', consequences: ['signsOut'] }),
          ],
        }}
        busy={false}
        onRunningChange={vi.fn()}
        onFinished={vi.fn()}
      />,
    );
    const badges = (name: string) =>
      [
        ...screen
          .getByRole('checkbox', { name: `Select Tool ${name}` })
          .closest('article')!
          .querySelectorAll('.ui-badge'),
      ].map((badge) => badge.textContent);
    expect(badges('sure')).toEqual([]);
    expect(badges('guess')).toHaveLength(1);
    expect(badges('shared')).toEqual(['Shared by every project']);
    expect(badges('account')).toContain('May sign you out');
    // The confidence of the others is one click away.
    expect(screen.getAllByText(/^Evidence/)).toHaveLength(4);
  });
});
