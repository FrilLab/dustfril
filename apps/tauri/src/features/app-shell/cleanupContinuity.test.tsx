import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as tauri from '../../lib/tauri';
import { reviewCandidate, reviewPlan } from '../../test/review';
import type { Review } from '../../types/review';
import { AppShell } from './AppShell';

vi.mock('../../lib/tauri');

type Result = Awaited<ReturnType<typeof tauri.executeCleanup>>;

const cache = (index: number, changes = {}) =>
  reviewCandidate({
    id: `item-${index}`,
    provider: 'developerCaches',
    owner: 'Tool',
    name: `Cache ${index}`,
    path: `/home/.cache/${index}`,
    category: 'cache',
    selectedByDefault: false,
    ...changes,
  });
const caches = (id: string, candidates: Review['candidates'], changes = {}): Review => ({
  id,
  scope: '/home',
  candidates,
  warnings: [],
  ...changes,
});
const never = () => new Promise<never>(() => undefined);

/** What Core answers once these caches were cleaned with this outcome. */
function outcome(items: Result['items'] = [], changes: Partial<Result> = {}): Result {
  const gone = items.filter(({ status }) => status === 'movedToTrash' || status === 'removed');
  return {
    deletedPaths: gone.map(({ path }) => path),
    failedPaths: items
      .filter(({ status }) => status === 'failed')
      .map(({ path, reason }) => ({ path, reason: reason ?? '' })),
    freedSizeBytes: 0,
    trashedSizeBytes: gone.length * 4096,
    items,
    ...changes,
  };
}
const moved = (index: number) => ({
  path: `/home/.cache/${index}`,
  status: 'movedToTrash' as const,
  plannedBytes: 4096,
});

const box = (index: number) => screen.getByRole('checkbox', { name: `Select Tool Cache ${index}` });

async function openCaches() {
  render(<AppShell />);
  await waitFor(() => expect(tauri.loadPreferences).toHaveBeenCalled());
  fireEvent.click(screen.getByRole('button', { name: /^Cleanup/ }));
  const scan = screen.getByRole('button', { name: 'Scan Caches' });
  await waitFor(() => expect(scan).toBeEnabled());
  fireEvent.click(scan);
  await screen.findByRole('checkbox', { name: 'Select Tool Cache 1' });
}

/** Confirms the open selection and returns once the outcome is on screen. */
async function clean(title: string | RegExp = 'Cleanup finished') {
  fireEvent.click(screen.getByRole('button', { name: 'Review cleanup' }));
  const dialog = await screen.findByRole('dialog');
  const confirm = within(dialog).getByRole('button', { name: 'Move to Trash' });
  await waitFor(() => expect(confirm).toBeEnabled());
  fireEvent.click(confirm);
  await screen.findByRole('heading', { name: title });
}

describe('working on after a cleanup', () => {
  beforeEach(() => {
    vi.mocked(tauri.defaultRoot).mockResolvedValue('/home');
    vi.mocked(tauri.loadPreferences).mockResolvedValue({
      workspaces: [],
      exclusions: [],
      kept: [],
      thresholds: [],
    });
    vi.mocked(tauri.loadActivityHistory).mockResolvedValue([]);
    vi.mocked(tauri.loadVolumes).mockResolvedValue([]);
    vi.mocked(tauri.loadDiskLayout).mockResolvedValue(null);
    vi.mocked(tauri.refreshStorageVolume).mockResolvedValue({
      totalBytes: 10,
      usedBytes: 5,
      availableBytes: 5,
    });
    vi.mocked(tauri.summarizeCleanup).mockResolvedValue({ groups: [] });
    vi.mocked(tauri.cancelOperation).mockResolvedValue(true);
    vi.mocked(tauri.reviewDeveloperCaches).mockResolvedValueOnce(
      caches('review-1', [cache(1), cache(2), cache(3)]),
    );
    vi.mocked(tauri.prepareCleanup).mockResolvedValue(
      reviewPlan({ items: [{ candidate: cache(1), useState: { state: 'notObserved' } }] }),
    );
    vi.mocked(tauri.executeCleanup).mockResolvedValue(outcome([moved(1)]));
    vi.mocked(tauri.continueReview).mockResolvedValue(null);
    vi.mocked(tauri.listInstalledApplications).mockResolvedValue({
      supported: true,
      applications: [],
      unreadable: 0,
      unreadableFolders: [],
    });
  });
  afterEach(() => vi.resetAllMocks());

  it('lets the next item be selected while everything else is still refreshing', async () => {
    await openCaches();
    // Whatever is read again after the cleanup takes forever.
    vi.mocked(tauri.reviewDeveloperCaches).mockImplementation(never);
    vi.mocked(tauri.continueReview).mockImplementation(never);
    vi.mocked(tauri.refreshStorageVolume).mockImplementation(never);
    vi.mocked(tauri.loadActivityHistory).mockImplementation(never);
    fireEvent.click(box(1));
    await clean();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(box(2)).toBeEnabled());
    fireEvent.click(box(2));
    expect(box(2)).toBeChecked();
    expect(screen.getByRole('button', { name: 'Review cleanup' })).toBeEnabled();
  });

  const close = () => fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  const boxes = () =>
    screen
      .getAllByRole('checkbox', { name: /^Select Tool/ })
      .map((element) => [
        element.getAttribute('aria-label')?.replace('Select Tool ', ''),
        (element as HTMLInputElement).checked,
      ]);

  it('cleans one item after another with the identities of the latest review', async () => {
    await openCaches();
    vi.mocked(tauri.continueReview)
      .mockResolvedValueOnce(
        caches('review-2', [cache(2, { id: 'item-0' }), cache(3, { id: 'item-1' })], {
          continues: 'review-1',
        }),
      )
      .mockResolvedValueOnce(
        caches('review-3', [cache(3, { id: 'item-0' })], { continues: 'review-2' }),
      );
    fireEvent.click(box(1));
    await clean();
    close();
    await waitFor(() => expect(tauri.continueReview).toHaveBeenCalledOnce());
    fireEvent.click(box(2));

    vi.mocked(tauri.executeCleanup).mockResolvedValue(outcome([moved(2)]));
    await clean();
    expect(tauri.prepareCleanup).toHaveBeenLastCalledWith({
      reviewId: 'review-2',
      candidateIds: ['item-0'],
      mode: 'Trash',
    });
    close();
    await waitFor(() => expect(tauri.continueReview).toHaveBeenCalledTimes(2));

    expect(boxes()).toEqual([['Cache 3', false]]);
    // One scan was asked for, and one was made.
    expect(tauri.reviewDeveloperCaches).toHaveBeenCalledOnce();
    expect(tauri.executeCleanup).toHaveBeenCalledTimes(2);
  });

  it('keeps the selection and never adds to it after a cleanup', async () => {
    await openCaches();
    let answer: (review: Review) => void = () => undefined;
    vi.mocked(tauri.continueReview).mockReturnValueOnce(
      new Promise((resolve) => (answer = resolve)),
    );
    fireEvent.click(box(1));
    await clean();
    close();
    // Chosen while the list is still being checked.
    fireEvent.click(box(3));
    // Core would recommend this one in a new scan.
    answer(
      caches('review-2', [cache(2, { selectedByDefault: true }), cache(3)], {
        continues: 'review-1',
      }),
    );

    await waitFor(() => expect(screen.queryByText('Checking changed items again…')).toBeNull());
    expect(boxes()).toEqual([
      ['Cache 2', false],
      ['Cache 3', true],
    ]);
  });

  it('takes out only what is gone, says why the rest stayed, and lets it be tried again', async () => {
    await openCaches();
    vi.mocked(tauri.executeCleanup).mockResolvedValue(
      outcome([
        moved(1),
        {
          path: '/home/.cache/2',
          status: 'failed',
          plannedBytes: 4096,
          reason: 'permission denied',
        },
      ]),
    );
    fireEvent.click(box(1));
    fireEvent.click(box(2));
    await clean('Cleanup partly finished');

    expect(screen.getByRole('dialog')).toHaveTextContent('Failed: permission denied');
    fireEvent.click(screen.getByRole('button', { name: 'Review the rest again' }));
    await waitFor(() =>
      expect(tauri.prepareCleanup).toHaveBeenLastCalledWith({
        reviewId: 'review-1',
        candidateIds: ['item-2'],
        mode: 'Trash',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(boxes()).toEqual([
      ['Cache 2', true],
      ['Cache 3', false],
    ]);
  });

  it('is ready for the next item after a cleanup was stopped', async () => {
    await openCaches();
    let answer: (result: Result) => void = () => undefined;
    vi.mocked(tauri.executeCleanup).mockReturnValueOnce(
      new Promise((resolve) => (answer = resolve)),
    );
    fireEvent.click(box(1));
    fireEvent.click(box(2));
    fireEvent.click(screen.getByRole('button', { name: 'Review cleanup' }));
    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Move to Trash' });
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    // Nothing else can be cleaned, and nothing is cleaned twice.
    expect(box(3)).toBeDisabled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Stop' }));
    expect(tauri.cancelOperation).toHaveBeenCalledWith(
      vi.mocked(tauri.executeCleanup).mock.calls[0][2],
    );
    answer(
      outcome([moved(1), { path: '/home/.cache/2', status: 'cancelled', plannedBytes: 4096 }], {
        cancelled: true,
      }),
    );
    await screen.findByRole('heading', { name: 'Cleanup cancelled' });
    close();

    expect(tauri.executeCleanup).toHaveBeenCalledOnce();
    expect(boxes()).toEqual([
      ['Cache 2', true],
      ['Cache 3', false],
    ]);
    expect(box(3)).toBeEnabled();
  });

  it('stays usable when the list cannot be checked again, and says so', async () => {
    await openCaches();
    vi.mocked(tauri.continueReview).mockRejectedValueOnce('the disk is gone');
    fireEvent.click(box(1));
    await clean();
    close();

    expect(await screen.findByText(/could not be checked again: the disk is gone/)).toBeVisible();
    expect(box(2)).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(screen.queryByText(/the disk is gone/)).not.toBeInTheDocument());
  });

  it('never calls an unknown outcome a success', async () => {
    await openCaches();
    vi.mocked(tauri.executeCleanup).mockRejectedValue('the connection was lost');
    fireEvent.click(box(1));
    fireEvent.click(screen.getByRole('button', { name: 'Review cleanup' }));
    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Move to Trash' });
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);

    expect(await screen.findByText(/does not know how far the cleanup came/)).toBeVisible();
    expect(within(dialog).queryByRole('button', { name: 'Move to Trash' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Cleanup finished' })).toBeNull();
    close();
    // Core is asked what is still there.
    expect(tauri.continueReview).toHaveBeenCalledOnce();
    expect(box(1)).toBeEnabled();
  });

  it('ignores an old answer after a new scan', async () => {
    await openCaches();
    let answer: (review: Review) => void = () => undefined;
    vi.mocked(tauri.continueReview).mockReturnValueOnce(
      new Promise((resolve) => (answer = resolve)),
    );
    fireEvent.click(box(1));
    await clean();
    close();
    vi.mocked(tauri.reviewDeveloperCaches).mockResolvedValueOnce(caches('review-9', [cache(9)]));
    fireEvent.click(screen.getByRole('button', { name: 'Scan again' }));
    await screen.findByRole('checkbox', { name: 'Select Tool Cache 9' });
    answer(caches('review-2', [cache(2), cache(3)], { continues: 'review-1' }));

    await waitFor(() => expect(screen.queryByText('Checking changed items again…')).toBeNull());
    expect(boxes()).toEqual([['Cache 9', false]]);
  });

  it('offers an item again after it was put back', async () => {
    await openCaches();
    vi.mocked(tauri.executeCleanup).mockResolvedValue(
      outcome([{ ...moved(1), canPutBack: true }], { historyId: 'activity-1' }),
    );
    vi.mocked(tauri.putBackFromTrash).mockResolvedValue({
      status: 'restored',
      path: '/home/.cache/1',
    });
    fireEvent.click(box(1));
    await clean();
    await waitFor(() => expect(boxes()).toHaveLength(2));
    vi.mocked(tauri.continueReview).mockResolvedValueOnce(
      caches('review-3', [cache(1), cache(2), cache(3)], { continues: 'review-1' }),
    );
    fireEvent.click(screen.getByRole('button', { name: /^Put back/ }));
    await screen.findByText('Back at its old place');
    close();

    await waitFor(() => expect(boxes()).toHaveLength(3));
    expect(box(1)).not.toBeChecked();
    expect(tauri.reviewDeveloperCaches).toHaveBeenCalledOnce();
  });

  it('keeps the selection while another page is open', async () => {
    await openCaches();
    fireEvent.click(box(2));
    fireEvent.click(screen.getByRole('button', { name: /^History/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Cleanup/ }));
    expect(box(2)).toBeChecked();
  });

  describe('selecting many at once', () => {
    const all = () => screen.getByRole<HTMLInputElement>('checkbox', { name: /^Select all/ });

    async function openLongList() {
      vi.mocked(tauri.reviewDeveloperCaches)
        .mockReset()
        .mockResolvedValueOnce(
          caches('review-1', [
            ...[1, 2, 3, 4, 5].map((index) => cache(index)),
            cache(6, { blocked: 'you marked it as Keep' }),
            cache(7, { action: 'reviewOnly' }),
            cache(8, { individualOnly: true }),
          ]),
        );
      await openCaches();
    }

    it('leaves out what is protected, for review only, or a decision of its own', async () => {
      await openLongList();
      fireEvent.click(all());
      const chosen = () => boxes().flatMap(([name, checked]) => (checked ? [name] : []));
      expect(chosen()).toEqual([1, 2, 3, 4, 5].map((index) => `Cache ${index}`));
      expect(all()).toBeChecked();

      fireEvent.click(box(3));
      expect(all().indeterminate).toBe(true);
      fireEvent.click(all());
      expect(all()).toBeChecked();
      fireEvent.click(all());
      expect(chosen()).toEqual([]);

      // It can still be chosen, on its own.
      fireEvent.click(box(8));
      expect(chosen()).toEqual(['Cache 8']);
      expect(all().indeterminate).toBe(true);
    });

    it('works on what the filter shows and never cleans what it hides unnoticed', async () => {
      await openLongList();
      fireEvent.click(box(1));
      fireEvent.change(screen.getByRole('textbox', { name: 'Filter by name or path' }), {
        target: { value: 'cache 2' },
      });
      await waitFor(() => expect(boxes()).toEqual([['Cache 2', false]]));
      fireEvent.click(all());

      expect(screen.getByText(/^1 more selected items are hidden by the filter/)).toBeVisible();
      fireEvent.click(screen.getByRole('button', { name: 'Review cleanup' }));
      expect(tauri.prepareCleanup).toHaveBeenLastCalledWith({
        reviewId: 'review-1',
        candidateIds: ['item-2'],
        mode: 'Trash',
      });
    });

    it('selects a range with Shift and follows the keyboard', async () => {
      await openLongList();
      fireEvent.click(box(1));
      fireEvent.click(box(4), { shiftKey: true });
      expect(boxes().map(([, checked]) => checked)).toEqual([
        true, true, true, true, false, false, false, false,
      ]);

      box(4).focus();
      fireEvent.keyDown(box(4), { key: 'ArrowDown' });
      expect(box(5)).toHaveFocus();
      expect(box(5)).not.toBeChecked();
      // Items that cannot be selected are passed over.
      fireEvent.keyDown(box(5), { key: 'ArrowDown' });
      expect(box(8)).toHaveFocus();
      fireEvent.keyDown(box(8), { key: 'ArrowUp', shiftKey: true });
      expect(box(5)).toBeChecked();

      fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
      fireEvent.keyDown(box(1), { key: 'a', metaKey: true });
      expect(boxes().filter(([, checked]) => checked)).toHaveLength(5);
    });
  });
});
