import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cancelOperation,
  executeCleanup,
  prepareCleanup,
  putBackFromTrash,
} from '../../lib/tauri';
import { reviewCandidate, reviewPlan } from '../../test/review';
import type { CleanupResultResponse } from '../../types/workflow';
import { ReviewCleanupDialog } from './ReviewCleanupDialog';

vi.mock('../../lib/tauri', () => ({
  prepareCleanup: vi.fn(),
  executeCleanup: vi.fn(),
  putBackFromTrash: vi.fn(),
  cancelOperation: vi.fn().mockResolvedValue(true),
}));

const request = { reviewId: 'review-1', candidateIds: ['item-0'], mode: 'Trash' as const };
const finished: CleanupResultResponse = {
  deletedPaths: ['/workspace/app/target'],
  failedPaths: [],
  freedSizeBytes: 0,
  trashedSizeBytes: 4096,
  items: [{ path: '/workspace/app/target', status: 'movedToTrash', plannedBytes: 4096 }],
};

function open(overrides: Partial<Parameters<typeof ReviewCleanupDialog>[0]> = {}) {
  const props = { request, onClose: vi.fn(), onFinished: vi.fn(), ...overrides };
  render(<ReviewCleanupDialog {...props} />);
  return props;
}

/** The button is there while the plan is made, but a press does nothing yet. */
async function confirmCleanup() {
  const button = await screen.findByRole('button', { name: 'Move to Trash' });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
}

describe('ReviewCleanupDialog', () => {
  afterEach(() => vi.clearAllMocks());

  it('executes only the prepared token and reports the Trash without claiming free space', async () => {
    vi.mocked(prepareCleanup).mockResolvedValue(reviewPlan());
    vi.mocked(executeCleanup).mockResolvedValue(finished);
    const { onFinished } = open();

    expect(await screen.findByText(/moved to the system Trash/)).toBeInTheDocument();
    expect(screen.queryByText(/cannot be undone/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Move to Trash' }));

    expect(await screen.findByText('Cleanup finished')).toBeInTheDocument();
    expect(vi.mocked(executeCleanup).mock.calls[0].slice(0, 2)).toEqual(['token-1', false]);
    expect(onFinished).toHaveBeenCalledWith(finished);
    expect(screen.getByText(/open the Trash in Finder/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Move to Trash' })).not.toBeInTheDocument();
  });

  it('offers to put back the items that the record remembers', async () => {
    vi.mocked(prepareCleanup).mockResolvedValue(reviewPlan());
    vi.mocked(putBackFromTrash).mockResolvedValue({ status: 'restored', path: '/work/target' });
    vi.mocked(executeCleanup).mockResolvedValue({
      ...finished,
      historyId: 'activity-1',
      items: [
        { path: '/work/other', status: 'failed', plannedBytes: 1 },
        { path: '/work/target', status: 'movedToTrash', plannedBytes: 1, canPutBack: true },
      ],
    });
    open();
    await confirmCleanup();

    fireEvent.click(await screen.findByRole('button', { name: /^Put back/ }));

    expect(await screen.findByText('Back at its old place')).toBeInTheDocument();
    expect(putBackFromTrash).toHaveBeenCalledExactlyOnceWith('activity-1', 1, undefined);
  });

  it('warns that permanent deletion cannot be undone', async () => {
    vi.mocked(prepareCleanup).mockResolvedValue(reviewPlan({ mode: 'Permanent' }));
    open({ request: { ...request, mode: 'Permanent' } });

    expect(await screen.findByText(/cannot be undone/)).toBeInTheDocument();
  });

  it('shows why items are skipped and refuses an empty plan', async () => {
    vi.mocked(prepareCleanup).mockResolvedValue(
      reviewPlan({
        items: [
          {
            candidate: reviewCandidate(),
            useState: { state: 'active', detail: 'cargo' },
            refused: 'it is in use: cargo',
          },
        ],
        selectedBytes: 0,
      }),
    );
    open();

    expect(await screen.findByText(/Skipped: it is in use: cargo/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move to Trash' })).toBeDisabled();
  });

  it('requires acknowledgement of consequences alone', async () => {
    vi.mocked(prepareCleanup).mockResolvedValue(
      reviewPlan({
        items: [
          {
            candidate: reviewCandidate({ category: 'cache', consequences: ['signsOut'] }),
            useState: { state: 'notObserved' },
          },
        ],
        consequences: ['signsOut'],
      }),
    );
    open();

    expect(await screen.findByText('What happens afterwards')).toBeInTheDocument();
    expect(screen.queryByText(/cannot recreate/)).not.toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: 'Move to Trash' });
    expect(confirm).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /what happens afterwards/ }));
    expect(confirm).toBeEnabled();
  });

  it('shows an unknown estimate and requires acknowledgement', async () => {
    vi.mocked(prepareCleanup).mockResolvedValue(
      reviewPlan({ reclaimableBytes: null, acknowledge: ['userData'] }),
    );
    vi.mocked(executeCleanup).mockResolvedValue(finished);
    open();

    expect(await screen.findByText('Unknown')).toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: 'Move to Trash' });
    expect(confirm).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(confirm);

    await waitFor(() =>
      expect(vi.mocked(executeCleanup).mock.calls[0].slice(0, 2)).toEqual(['token-1', true]),
    );
  });

  it('stops a running cleanup and cannot be dismissed meanwhile', async () => {
    let finish: (result: CleanupResultResponse) => void = () => undefined;
    vi.mocked(prepareCleanup).mockResolvedValue(reviewPlan());
    vi.mocked(executeCleanup).mockImplementation(
      () => new Promise((resolve) => (finish = resolve)),
    );
    const { onClose } = open();
    await confirmCleanup();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(cancelOperation).toHaveBeenCalledWith(vi.mocked(executeCleanup).mock.calls[0][2]);

    await act(async () =>
      finish({
        ...finished,
        deletedPaths: [],
        cancelled: true,
        items: [{ path: '/workspace/app/target', status: 'cancelled', plannedBytes: 4096 }],
      }),
    );
    expect(screen.getByText('Cleanup cancelled')).toBeInTheDocument();
  });

  it('reports an expired review', async () => {
    vi.mocked(prepareCleanup).mockRejectedValue('Review again: this review is no longer available');
    open();

    expect(await screen.findByRole('alert')).toHaveTextContent('Review again');
    expect(screen.queryByRole('button', { name: 'Move to Trash' })).not.toBeInTheDocument();
  });
});
