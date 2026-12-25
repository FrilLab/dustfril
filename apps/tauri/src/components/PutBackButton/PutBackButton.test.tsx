import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { putBackFromTrash } from '../../lib/tauri';
import { PutBackButton } from './PutBackButton';

vi.mock('../../lib/tauri', () => ({ putBackFromTrash: vi.fn() }));

describe('PutBackButton', () => {
  afterEach(() => vi.clearAllMocks());

  it('names the record and the position, and says when the item is back', async () => {
    vi.mocked(putBackFromTrash).mockResolvedValue(undefined);
    const onPutBack = vi.fn();
    render(<PutBackButton recordId="activity-1" item={2} path="/work/target" onPutBack={onPutBack} />);

    fireEvent.click(screen.getByRole('button', { name: 'Put back /work/target' }));

    expect(await screen.findByText('Back at its old place')).toBeInTheDocument();
    expect(putBackFromTrash).toHaveBeenCalledExactlyOnceWith('activity-1', 2);
    expect(onPutBack).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('explains why an item stays in the Trash and allows another try', async () => {
    const reason = 'Something else is at its old place now. Nothing was replaced';
    vi.mocked(putBackFromTrash).mockRejectedValue(reason);
    const onPutBack = vi.fn();
    render(<PutBackButton recordId="activity-1" item={0} path="/work/target" onPutBack={onPutBack} />);

    fireEvent.click(screen.getByRole('button'));

    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(screen.getByRole('button')).toBeEnabled();
    expect(onPutBack).not.toHaveBeenCalled();
  });
});
