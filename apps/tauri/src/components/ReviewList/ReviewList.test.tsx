import { fireEvent, render, screen, within } from '@testing-library/react';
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

  const rows = (candidates: Array<Partial<Parameters<typeof reviewCandidate>[0]>>) =>
    render(
      <ReviewList
        label="Caches"
        review={{
          ...review('r', {}),
          candidates: candidates.map((changes, index) =>
            reviewCandidate({
              id: `${index}`,
              owner: 'Tool',
              name: 'Cache',
              path: `/fake/${index}/Cache`,
              selectedByDefault: false,
              ...changes,
            }),
          ),
        }}
        busy={false}
        onRunningChange={vi.fn()}
        onFinished={vi.fn()}
      />,
    );

  it('does not repeat on every row what is true for all of them', () => {
    rows([{ shared: true }, { name: 'Store', shared: true }]);
    expect(screen.queryByText('Shared by every project')).not.toBeInTheDocument();
  });

  it('tells items with the same name apart by their folder', () => {
    rows([{}, { path: '/fake/Logs/Cache' }, { name: 'Store', path: '/fake/Only/Store' }]);
    expect(screen.getByText('Logs')).toBeInTheDocument();
    expect(screen.queryByText('Only')).not.toBeInTheDocument();
  });

  it('says in words that an item stays, and how its tool cleans it', () => {
    rows([
      {
        provider: 'developerCaches',
        action: 'reviewOnly',
        manualAction: 'tool prune',
      },
      { name: 'Kept', blocked: 'you marked it as Keep' },
    ]);
    const row = screen.getByRole('checkbox', { name: 'Select Tool Cache' }).closest('article')!;
    expect(screen.getByRole('checkbox', { name: 'Select Tool Cache' })).toBeDisabled();
    fireEvent.click(within(row).getByText('Review only'));
    expect(screen.getByText('tool prune')).toBeVisible();
    // Why an item is protected needs no click.
    expect(screen.getByText('Protected: you marked it as Keep')).toBeVisible();
  });

  it('offers the review once something is selected', () => {
    rows([{}]);
    expect(screen.queryByRole('button', { name: 'Review cleanup' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Tool Cache' }));
    expect(screen.getByRole('button', { name: 'Review cleanup' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(screen.queryByRole('button', { name: 'Review cleanup' })).not.toBeInTheDocument();
  });
});
