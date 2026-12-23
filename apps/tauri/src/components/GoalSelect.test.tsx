import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { suggestForGoal } from '../lib/tauri';
import { GoalSelect } from './GoalSelect';

vi.mock('../lib/tauri', () => ({ suggestForGoal: vi.fn() }));

const GIB = 1024 ** 3;

describe('GoalSelect', () => {
  beforeEach(() => vi.clearAllMocks());

  it('selects what Core suggests and does nothing else', async () => {
    vi.mocked(suggestForGoal).mockResolvedValue({
      candidateIds: ['a', 'b'],
      expectedBytes: 6 * GIB,
      missingBytes: 0,
    });
    const onSelect = vi.fn();
    render(<GoalSelect reviewId="review" disabled={false} onSelect={onSelect} />);
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '5.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));

    expect(await screen.findByText('Selected 2 items that free about 6.0 GB.')).toBeInTheDocument();
    expect(suggestForGoal).toHaveBeenCalledWith('review', 5.5 * GIB);
    expect(onSelect).toHaveBeenCalledWith(['a', 'b']);
  });

  it('says when the goal cannot be reached', async () => {
    vi.mocked(suggestForGoal).mockResolvedValue({
      candidateIds: [],
      expectedBytes: 0,
      missingBytes: 10 * GIB,
    });
    render(<GoalSelect reviewId="review" disabled={false} onSelect={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    expect(await screen.findByText(/Recommended items free only about 0 B/)).toBeInTheDocument();
  });

  it('needs a positive amount', () => {
    render(<GoalSelect reviewId="review" disabled={false} onSelect={vi.fn()} />);
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '0' } });
    expect(screen.getByRole('button', { name: 'Select' })).toBeDisabled();
  });
});
