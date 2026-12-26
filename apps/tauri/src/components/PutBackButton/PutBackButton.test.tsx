import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { putBackFromTrash } from '../../lib/tauri';
import { PutBackButton, PutBackContext } from './PutBackButton';

vi.mock('../../lib/tauri', () => ({ putBackFromTrash: vi.fn() }));

function open() {
  const onPutBack = vi.fn();
  render(
    <PutBackContext.Provider value={onPutBack}>
      <PutBackButton recordId="activity-1" item={2} path="/work/target" />
    </PutBackContext.Provider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Put back /work/target' }));
  return onPutBack;
}

describe('PutBackButton', () => {
  afterEach(() => vi.clearAllMocks());

  it('names the record and the position, and says when the item is back', async () => {
    vi.mocked(putBackFromTrash).mockResolvedValue({ status: 'restored', path: '/work/target' });
    const onPutBack = open();

    expect(await screen.findByText('Back at its old place')).toBeInTheDocument();
    expect(putBackFromTrash).toHaveBeenCalledExactlyOnceWith('activity-1', 2, undefined);
    expect(onPutBack).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('explains why an item stays in the Trash and allows another try', async () => {
    const reason = 'It is no longer in the Trash. The Trash was probably emptied';
    vi.mocked(putBackFromTrash).mockRejectedValue(reason);
    const onPutBack = open();

    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(screen.getByRole('button')).toBeEnabled();
    expect(onPutBack).not.toHaveBeenCalled();
  });

  it.each([
    ['occupied', '/work/target', 'Keep both', 'keepBoth', '/work/target (restored)'],
    ['folderMissing', '/work', 'Create the folder', 'createFolder', '/work/target'],
  ] as const)('asks before it does anything when the place is %s', async (...row) => {
    const [status, path, action, choice, place] = row;
    vi.mocked(putBackFromTrash)
      .mockResolvedValueOnce({ status, path })
      .mockResolvedValueOnce({ status: 'restored', path: place });
    const onPutBack = open();

    await screen.findByRole('alertdialog');
    // Leaving the item where it is safe is the first choice.
    expect(screen.getByRole('button', { name: 'Leave in the Trash' })).toHaveFocus();
    expect(putBackFromTrash).toHaveBeenCalledOnce();
    expect(onPutBack).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: action }));
    await waitFor(() => expect(onPutBack).toHaveBeenCalledOnce());
    expect(putBackFromTrash).toHaveBeenLastCalledWith('activity-1', 2, choice);
    expect(
      screen.getByText(place === '/work/target' ? 'Back at its old place' : `Put back as ${place}`),
    ).toBeInTheDocument();
  });

  it('leaves everything alone when the user backs out of a conflict', async () => {
    vi.mocked(putBackFromTrash).mockResolvedValue({ status: 'occupied', path: '/work/target' });
    open();
    await screen.findByRole('alertdialog');
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(putBackFromTrash).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Put back /work/target' })).toBeEnabled();
  });
});
