import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { executeCleanup, prepareCleanup, reviewDeveloperCaches } from '../../../lib/tauri';
import { reviewCandidate, reviewPlan } from '../../../test/review';
import { DeveloperCacheView } from './DeveloperCacheView';

vi.mock('../../../lib/tauri', () => ({
  reviewDeveloperCaches: vi.fn(),
  prepareCleanup: vi.fn(),
  executeCleanup: vi.fn(),
  cancelOperation: vi.fn(),
}));

const registry = reviewCandidate({
  provider: 'cargo',
  name: 'Registry cache',
  owner: 'Cargo',
  path: '/fake/cargo-home/registry',
  category: 'cache',
  shared: true,
  selectedByDefault: false,
  evidence: [{ kind: 'defaultLocation', detail: 'Resolved from CARGO_HOME.' }],
});
const git = reviewCandidate({
  ...registry,
  id: 'item-1',
  name: 'Git cache',
  path: '/fake/cargo-home/git',
  blocked: 'you marked it as Keep',
});

describe('DeveloperCacheView', () => {
  it('shows provider evidence and requires individual selection and confirmation', async () => {
    vi.mocked(reviewDeveloperCaches).mockResolvedValue({
      id: 'review-1',
      scope: '/fake/cargo-home',
      candidates: [registry, git],
      warnings: [],
    });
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

    render(
      <DeveloperCacheView
        busy={false}
        onRunningChange={vi.fn()}
        onCleanupFinished={onCleanupFinished}
      />,
    );

    const checkbox = await screen.findByRole('checkbox', { name: 'Select Cargo Registry cache' });
    expect(checkbox).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Select Cargo Git cache' })).toBeDisabled();
    expect(screen.getByText(/you marked it as Keep/)).toBeInTheDocument();
    expect(screen.getAllByText('Resolved from CARGO_HOME.').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Review cleanup' })).toBeDisabled();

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
    expect(dialog).toHaveTextContent('Moved 4.0 KB to the Trash');
  });
});
