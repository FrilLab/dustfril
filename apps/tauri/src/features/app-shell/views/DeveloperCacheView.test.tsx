import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cancelOperation,
  executeCleanup,
  prepareCleanup,
  reviewDeveloperCaches,
} from '../../../lib/tauri';
import { reviewCandidate, reviewPlan } from '../../../test/review';
import type { Review } from '../../../types/review';
import { useCleanableScan } from '../hooks/useReviewScan';
import { DeveloperCacheView } from './DeveloperCacheView';

vi.mock('../../../lib/tauri', () => ({
  reviewDeveloperCaches: vi.fn(),
  prepareCleanup: vi.fn(),
  executeCleanup: vi.fn(),
  cancelOperation: vi.fn().mockResolvedValue(true),
}));

const registry = reviewCandidate({
  provider: 'developerCaches',
  name: 'Downloaded crates',
  owner: 'Cargo',
  path: '/fake/cargo-home/registry/cache',
  category: 'cache',
  shared: true,
  selectedByDefault: false,
  evidence: [{ kind: 'configuredLocation', detail: 'Set by CARGO_HOME' }],
});
const git = reviewCandidate({
  ...registry,
  id: 'item-1',
  name: 'Git dependency checkouts',
  path: '/fake/cargo-home/git/checkouts',
  blocked: 'you marked it as Keep',
});
const store = reviewCandidate({
  ...registry,
  id: 'item-2',
  owner: 'pnpm',
  name: 'Package store',
  path: '/fake/pnpm/store',
  action: 'reviewOnly',
  manualAction: 'pnpm store prune',
});
const review: Review = {
  id: 'review-1',
  scope: '/fake',
  candidates: [registry, git, store],
  warnings: [],
  providers: [
    { tool: 'Cargo', state: 'found', detail: '2 locations' },
    { tool: 'Gradle', state: 'notFound', detail: 'Nothing at /fake/.gradle/caches' },
    { tool: 'npm', state: 'unsupported', detail: '.npmrc sets a location' },
  ],
};

function View({ onCleanupFinished = vi.fn() }: { onCleanupFinished?: () => void }) {
  const scan = useCleanableScan(reviewDeveloperCaches);
  return (
    <DeveloperCacheView
      kind="shared"
      scan={scan}
      onScan={() => scan.scan({ workspaces: [], scope: 'shared' })}
      busy={false}
      onRunningChange={vi.fn()}
      onCleanupFinished={(result) => {
        if (result) {
          scan.drop(result);
        }
        onCleanupFinished();
      }}
    />
  );
}

describe('DeveloperCacheView', () => {
  beforeEach(() => vi.clearAllMocks());

  it('scans on request and requires individual selection and confirmation', async () => {
    vi.mocked(reviewDeveloperCaches).mockResolvedValue(review);
    vi.mocked(prepareCleanup).mockResolvedValue(
      reviewPlan({ items: [{ candidate: registry, useState: { state: 'notObserved' } }] }),
    );
    vi.mocked(executeCleanup).mockResolvedValue({
      deletedPaths: [registry.path],
      failedPaths: [],
      freedSizeBytes: 0,
      trashedSizeBytes: 4096,
    });
    const onCleanupFinished = vi.fn();

    render(<View onCleanupFinished={onCleanupFinished} />);
    expect(reviewDeveloperCaches).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Scan Caches' }));

    const checkbox = await screen.findByRole('checkbox', {
      name: 'Select Cargo Downloaded crates',
    });
    expect(vi.mocked(reviewDeveloperCaches).mock.calls[0][0]).toEqual({
      workspaces: [],
      scope: 'shared',
    });
    expect(checkbox).not.toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'Select Cargo Git dependency checkouts' }),
    ).toBeDisabled();
    expect(screen.getByText(/you marked it as Keep/)).toBeInTheDocument();
    // Nothing is selected, so there is nothing to review.
    expect(screen.queryByRole('button', { name: 'Review cleanup' })).not.toBeInTheDocument();

    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('button', { name: 'Review cleanup' }));

    const dialog = screen.getByRole('dialog');
    await waitFor(() => expect(dialog).toHaveTextContent(registry.path));
    expect(prepareCleanup).toHaveBeenCalledWith({
      reviewId: 'review-1',
      candidateIds: ['item-0'],
      mode: 'Trash',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move to Trash' }));

    await waitFor(() => expect(onCleanupFinished).toHaveBeenCalledOnce());
    expect(dialog).toHaveTextContent('Moved 4.1 KB to the Trash');
  });

  it('keeps the result readable after the last cache was removed', async () => {
    vi.mocked(reviewDeveloperCaches)
      .mockResolvedValueOnce({ ...review, candidates: [registry] });
    vi.mocked(prepareCleanup).mockResolvedValue(
      reviewPlan({ items: [{ candidate: registry, useState: { state: 'notObserved' } }] }),
    );
    vi.mocked(executeCleanup).mockResolvedValue({
      deletedPaths: [registry.path],
      failedPaths: [],
      freedSizeBytes: 0,
      trashedSizeBytes: 4096,
    });

    render(<View />);
    fireEvent.click(screen.getByRole('button', { name: 'Scan Caches' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: /^Select Cargo/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Review cleanup' }));
    const dialog = screen.getByRole('dialog');
    await waitFor(() => expect(dialog).toHaveTextContent(registry.path));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move to Trash' }));

    expect(await screen.findByText('Nothing is left in this list')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toHaveTextContent('Moved 4.1 KB to the Trash');
  });

  it('separates missing and unsupported tools and shows native commands', async () => {
    vi.mocked(reviewDeveloperCaches).mockResolvedValue(review);

    render(<View />);
    fireEvent.click(screen.getByRole('button', { name: 'Scan Caches' }));

    const list = await screen.findByRole('list', { name: 'Tools without a measured cache' });
    const [gradle, npm] = within(list).getAllByRole('listitem');
    expect(gradle).toHaveTextContent('Not found');
    expect(npm).toHaveTextContent('Not supported');
    expect(screen.getByText('pnpm store prune')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Select pnpm Package store' })).toBeDisabled();
  });

  it('can be stopped', async () => {
    vi.mocked(reviewDeveloperCaches).mockReturnValue(new Promise(() => undefined));

    render(<View />);
    fireEvent.click(screen.getByRole('button', { name: 'Scan Caches' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }));

    expect(cancelOperation).toHaveBeenCalledWith(
      vi.mocked(reviewDeveloperCaches).mock.calls[0][1],
    );
  });
});
