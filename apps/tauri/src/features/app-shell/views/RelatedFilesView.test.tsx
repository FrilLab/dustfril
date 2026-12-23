import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  chooseFile,
  chooseWorkspaceFolder,
  executeCleanup,
  openWebPage,
  prepareCleanup,
  reviewRelated,
} from '../../../lib/tauri';
import type { Review, ReviewCandidate } from '../../../types/review';
import { useReviewScan } from '../hooks/useReviewScan';
import { RelatedFilesView } from './RelatedFilesView';

vi.mock('../../../lib/tauri', () => ({
  cancelOperation: vi.fn().mockResolvedValue(undefined),
  chooseFile: vi.fn(),
  chooseWorkspaceFolder: vi.fn(),
  executeCleanup: vi.fn(),
  openWebPage: vi.fn(),
  prepareCleanup: vi.fn(),
  revealInFileManager: vi.fn(),
  reviewRelated: vi.fn(),
}));

function candidate(id: string, overrides: Partial<ReviewCandidate>): ReviewCandidate {
  return {
    id,
    provider: 'projectArtifacts',
    name: id,
    path: `/work/app/${id}`,
    owner: 'app',
    targetType: 'directory',
    category: 'generatedArtifact',
    confidence: 'high',
    evidence: [{ kind: 'projectArtifact', detail: `Evidence of ${id}` }],
    impact: `Impact of ${id}`,
    shared: false,
    action: 'trashOrPermanent',
    selectedByDefault: false,
    footprint: {
      logicalBytes: 1024,
      allocatedBytes: 1024,
      exclusiveBytes: 1024,
      externallyLinkedBytes: 0,
      files: 1,
      cloudPlaceholders: 0,
      mountsSkipped: 0,
      partial: false,
    },
    reclaimableBytes: 1024,
    lastModifiedMs: 0,
    ...overrides,
  };
}

const project: Review = {
  id: 'review-1',
  scope: '/work/app',
  warnings: ['One folder was not read.'],
  target: {
    kind: 'projectDirectory',
    name: 'app',
    path: '/work/app',
    detail: 'Shared caches are not listed.',
    candidateId: 'app',
  },
  candidates: [
    candidate('app', { path: '/work/app', category: 'primary', provider: 'userSelection' }),
    candidate('node_modules', {
      selectedByDefault: true,
      containedIn: ['app'],
      evidence: [
        { kind: 'projectArtifact', detail: 'package.json is next to it' },
        { kind: 'gitStatus', detail: 'Ignored by the repository' },
      ],
    }),
    candidate('Settings', { category: 'configuration' }),
    candidate('Container', {
      category: 'userData',
      action: 'reviewOnly',
      footprint: {
        ...candidate('x', {}).footprint,
        logicalBytes: 0,
        partial: true,
      },
    }),
  ],
};

const onSearch = vi.fn();

function View() {
  return (
    <RelatedFilesView
      scan={useReviewScan(reviewRelated)}
      busy={false}
      onRunningChange={() => undefined}
      onCleanupFinished={() => undefined}
      onSearch={onSearch}
    />
  );
}

const box = (name: string) => screen.getByRole('checkbox', { name });

async function open(review: Review) {
  vi.mocked(chooseWorkspaceFolder).mockResolvedValue('/work/app');
  vi.mocked(reviewRelated).mockResolvedValue(review);
  fireEvent.click(screen.getByRole('button', { name: 'Choose Folder' }));
  await screen.findByText(review.target!.detail);
}

describe('RelatedFilesView', () => {
  beforeEach(() => vi.clearAllMocks());

  it('separates the target, explains every item, and follows the defaults of Core', async () => {
    render(<View />);
    await open(project);

    expect(
      within(screen.getByRole('group', { name: 'Selected item' })).getAllByRole('checkbox'),
    ).toHaveLength(1);
    expect(box('Select app app')).not.toBeChecked();
    expect(box('Select app node_modules')).toBeChecked();
    expect(box('Select app Settings')).not.toBeChecked();
    expect(box('Select app Container')).toBeDisabled();
    expect(screen.getByText('package.json is next to it')).toBeInTheDocument();
    expect(screen.getByText('Ignored by the repository')).toBeInTheDocument();
    expect(screen.getByText('Impact of Settings')).toBeInTheDocument();
    expect(screen.getByText('Not measured')).toBeInTheDocument();
    expect(screen.getByText('One folder was not read.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /select all/i })).not.toBeInTheDocument();
  });

  it('counts nested items once and never adds unsafe items in bulk', async () => {
    render(<View />);
    await open(project);

    fireEvent.click(box('Select app app'));
    expect(screen.getByText('2 selected · 1.0 KB')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(screen.getByText('0 selected · 0 B')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Select recommended' }));
    expect(box('Select app node_modules')).toBeChecked();
    expect(box('Select app app')).not.toBeChecked();
    expect(box('Select app Settings')).not.toBeChecked();
    expect(reviewRelated).toHaveBeenCalledTimes(1);
    expect(prepareCleanup).not.toHaveBeenCalled();
  });

  it('shows unsupported and lonely targets differently', async () => {
    render(<View />);
    await open({
      ...project,
      warnings: [],
      candidates: [],
      target: { ...project.target!, kind: 'unsupported', detail: 'It is a symbolic link.' },
    });
    expect(screen.getByText('Not supported')).toBeInTheDocument();
    expect(screen.queryByText(/Nothing else/)).not.toBeInTheDocument();

    await open({ ...project, id: 'review-2', candidates: [project.candidates[0]] });
    expect(
      await screen.findByText('Nothing else provably belongs to this item.'),
    ).toBeInTheDocument();
  });

  it('drops an old answer when another target was chosen', async () => {
    let answerFirst: (review: Review) => void = () => undefined;
    vi.mocked(reviewRelated)
      .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)))
      .mockResolvedValueOnce({
        ...project,
        target: { ...project.target!, detail: 'The second target.' },
      });
    vi.mocked(chooseFile).mockResolvedValue('/work/b.js');
    function Harness() {
      const scan = useReviewScan(reviewRelated);
      return (
        <>
          <button onClick={() => void scan.scan('/first')}>first</button>
          <button
            onClick={() => {
              scan.clear();
              void scan.scan('/second');
            }}
          >
            second
          </button>
          <p>{scan.review?.target?.detail}</p>
        </>
      );
    }
    render(<Harness />);
    fireEvent.click(screen.getByText('first'));
    fireEvent.click(screen.getByText('second'));
    await screen.findByText('The second target.');
    answerFirst(project);
    await Promise.resolve();
    expect(screen.queryByText('Shared caches are not listed.')).not.toBeInTheDocument();
  });

  it('closes the target after it was removed and keeps the outcome readable', async () => {
    render(<View />);
    await open(project);
    vi.mocked(prepareCleanup).mockResolvedValue({
      token: 'token',
      mode: 'Trash',
      scope: '/work/app',
      items: [
        { candidate: project.candidates[0], useState: { state: 'notObserved' } },
      ],
      selectedBytes: 1024,
      reclaimableBytes: 1024,
      unknownEstimates: 0,
      acknowledge: ['primary'],
      warnings: ['2 changed files are not committed.'],
      expiresInSeconds: 600,
    });
    vi.mocked(executeCleanup).mockResolvedValue({
      deletedPaths: ['/work/app'],
      failedPaths: [],
      freedSizeBytes: 0,
      trashedSizeBytes: 1024,
      items: [{ path: '/work/app', status: 'movedToTrash', plannedBytes: 1024 }],
    } as unknown as Awaited<ReturnType<typeof executeCleanup>>);

    fireEvent.click(box('Select app app'));
    fireEvent.click(screen.getByRole('button', { name: 'Review cleanup' }));
    expect(await screen.findByText('2 changed files are not committed.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: /I reviewed the items/ }));
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Move to Trash' }),
    );

    expect(await screen.findByText('Moved to Trash')).toBeInTheDocument();
    expect(reviewRelated).toHaveBeenCalledTimes(1);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
    await waitFor(() =>
      expect(screen.getByText('Choose an item to inspect')).toBeInTheDocument(),
    );
  });

  it('sends only fixed public words to a web page', async () => {
    render(<View />);
    await open(project);
    fireEvent.click(screen.getByRole('button', { name: /Search online/ }));
    expect(openWebPage).toHaveBeenCalledWith(
      'https://duckduckgo.com/?q=node_modules%20delete%20and%20reinstall',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Search by name…' }));
    expect(onSearch).toHaveBeenCalledWith('app');
  });
});
