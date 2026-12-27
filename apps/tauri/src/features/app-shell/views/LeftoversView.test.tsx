import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '../../../i18n/LanguageProvider';
import { prepareCleanup, reviewLeftovers } from '../../../lib/tauri';
import { reviewCandidate, reviewPlan } from '../../../test/review';
import type { LeftoverReview, ReviewCandidate } from '../../../types/review';
import { useCleanableScan } from '../hooks/useReviewScan';
import { LeftoversView } from './LeftoversView';

vi.mock('../../../lib/tauri', () => ({
  reviewLeftovers: vi.fn(),
  prepareCleanup: vi.fn(),
  executeCleanup: vi.fn(),
  cancelOperation: vi.fn().mockResolvedValue(true),
}));

function leftover(id: string, overrides: Partial<ReviewCandidate>) {
  const path = `/fake/Library/${id}`;
  return reviewCandidate({
    id,
    provider: 'leftovers',
    name: id,
    owner: id,
    path,
    category: 'leftover',
    selectedByDefault: false,
    evidence: [{ kind: 'leftoverTrace', detail: 'Its owner is not known' }],
    impact: 'Removes an empty folder. Nothing is lost.',
    ...overrides,
  });
}

const empty = leftover('Empty', {
  selectedByDefault: true,
  judgement: {
    kind: 'emptyFolder',
    verdict: 'safe',
    reason: 'It holds no files, and no installed application has its name.',
  },
});
const settings = leftover('com.example.gone.plist', {
  category: 'configuration',
  consequences: ['resetsSettings'],
  judgement: {
    kind: 'settings',
    verdict: 'checkFirst',
    reason: 'Its application is gone, but it may hold something you want to keep.',
  },
});
const shared = leftover('maker', {
  path: '/Library/Application Support/maker',
  action: 'reviewOnly',
  blocked: 'it is a system location',
  manualAction:
    'Show it in Finder and move it to the Trash there. macOS asks for an administrator. If its maker offers an uninstaller, use that instead.',
  evidence: [
    { kind: 'leftoverTrace', detail: 'Installed by com.maker on 2026-01-13, 1 of 20 files left' },
  ],
  judgement: {
    kind: 'emptyFolder',
    verdict: 'safe',
    reason: 'It holds no files, and no installed application has its name.',
  },
});
const used = leftover('Used', {
  action: 'reviewOnly',
  judgement: {
    kind: 'support',
    verdict: 'keep',
    reason: 'A background item uses it: /fake/agent.plist.',
  },
});

const result: LeftoverReview = {
  supported: true,
  review: {
    id: 'review-1',
    scope: '/fake',
    candidates: [used, settings, shared, empty],
    warnings: [],
  },
  unreadable: ['/fake/Library/closed'],
};

const rowOf = (name: RegExp) => screen.getByRole('checkbox', { name }).closest('article')!;

function View() {
  const scan = useCleanableScan(reviewLeftovers, {
    get: ({ review }) => review,
    set: (result, review) => ({ ...result, review }),
  });
  return (
    <LeftoversView scan={scan} busy={false} onRunningChange={vi.fn()} onCleanupFinished={vi.fn()} />
  );
}

beforeEach(() => {
  vi.mocked(reviewLeftovers).mockReset().mockResolvedValue(result);
  vi.mocked(prepareCleanup).mockReset().mockResolvedValue(reviewPlan());
});

describe('LeftoversView', () => {
  it('looks for nothing until asked, then groups items by verdict', async () => {
    render(<View />);
    expect(reviewLeftovers).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Look for leftovers' }));

    const safe = await screen.findByRole('group', { name: 'Safe to remove' });
    expect(
      screen
        .getAllByRole('group')
        .map((group) => group.getAttribute('aria-label'))
        .filter((label) => label && label !== 'Cleanup mode'),
    ).toEqual(['Safe to remove', 'Check first', 'Keep']);
    expect(within(safe).getAllByRole('checkbox')).toHaveLength(2);
    expect(
      screen.getByText('Its application is gone, but it may hold something you want to keep.'),
    ).toBeVisible();
    expect(screen.getByText('/fake/Library/closed')).toBeVisible();
  });

  it('selects only what is safe and what DustFril can remove', async () => {
    render(<View />);
    fireEvent.click(screen.getByRole('button', { name: 'Look for leftovers' }));

    expect(await screen.findByRole('checkbox', { name: 'Select Empty Empty' })).toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: /com\.example\.gone\.plist/ }),
    ).not.toBeChecked();
    for (const name of [/maker/, /Used/]) {
      expect(screen.getByRole('checkbox', { name })).toBeDisabled();
    }
    fireEvent.click(within(rowOf(/maker/)).getByText('Protected area'));
    expect(screen.getByText(/macOS asks for an administrator/)).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Show in file manager /Library/Application Support/maker' }),
    ).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Review cleanup' }));
    await waitFor(() =>
      expect(prepareCleanup).toHaveBeenCalledWith({
        reviewId: 'review-1',
        candidateIds: ['Empty'],
        mode: 'Trash',
      }),
    );
  });

  it('explains the verdicts in the chosen language', async () => {
    vi.stubGlobal('localStorage', { getItem: () => 'ko', setItem: vi.fn() });
    render(<View />, { wrapper: LanguageProvider });
    fireEvent.click(screen.getByRole('button', { name: '남은 파일 찾기' }));

    expect(await screen.findByRole('group', { name: '지워도 됨' })).toBeInTheDocument();
    for (const text of [
      '앱은 이미 없지만, 남겨 둘 내용이 있을 수 있습니다.',
      '백그라운드 항목이 쓰고 있습니다: /fake/agent.plist.',
      '2026-01-13에 com.maker(으)로 설치됨, 파일 20개 중 1개 남음',
      /macOS가 관리자 암호를 묻습니다/,
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    vi.unstubAllGlobals();
  });

  it('explains what it knows and says so when it knows nothing', async () => {
    const judgement = {
      kind: 'support' as const,
      verdict: 'unknown' as const,
      reason: 'Only its name is known, and that does not tell what it belongs to.',
    };
    vi.mocked(reviewLeftovers).mockResolvedValue({
      ...result,
      review: {
        ...result.review,
        candidates: [
          leftover('Something', { judgement }),
          leftover('Veraport', {
            judgement,
            explanations: [
              {
                name: 'Veraport',
                maker: 'Wizvera',
                what: 'Installs and manages the security programs that a bank asks for.',
                usedFor: 'Websites of Korean banks and public offices.',
                afterRemoval: 'A website that needs it asks you to install it again.',
                howToRemove: 'Look for an uninstaller from its maker in Applications.',
                source: 'https://example.com/',
                checked: '2026-12-25',
                nameOnly: true,
              },
            ],
          }),
        ],
      },
    });
    render(<View />);
    fireEvent.click(screen.getByRole('button', { name: 'Look for leftovers' }));

    await screen.findByRole('checkbox', { name: /Veraport/ });
    // Only the name matches, so the row does not say that it is this program.
    expect(screen.queryByText(/^Veraport: /)).not.toBeInTheDocument();
    fireEvent.click(rowOf(/Veraport/).querySelector('summary')!);
    expect(screen.getByRole('region', { name: 'About Veraport' })).toBeVisible();
    fireEvent.click(rowOf(/Something/).querySelector('summary')!);
    expect(screen.getByText('DustFril has no explanation for this item.')).toBeVisible();
    expect(screen.getByRole('checkbox', { name: /Veraport/ })).not.toBeChecked();
  });

  it('shows how far it is, and that a stopped search found nothing out', async () => {
    let reject: ((error: string) => void) | undefined;
    vi.mocked(reviewLeftovers).mockImplementation((_request, _operation, onProgress) => {
      onProgress({ measured: 2, total: 9 });
      return new Promise((_resolve, rejectSearch) => (reject = rejectSearch));
    });
    render(<View />);
    fireEvent.click(screen.getByRole('button', { name: 'Look for leftovers' }));
    expect(await screen.findByText('Checked 2 of 9 items…')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    reject?.('Operation cancelled');
    expect(await screen.findByRole('button', { name: 'Stopped' })).toHaveAccessibleDescription(
      'Stopped before it finished. No new result was produced.',
    );
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('No leftovers were found')).toBeNull();
  });

  it('says so where leftovers cannot be looked for', async () => {
    vi.mocked(reviewLeftovers).mockResolvedValue({
      supported: false,
      review: { ...result.review, candidates: [] },
      unreadable: [],
    });
    render(<View />);
    fireEvent.click(screen.getByRole('button', { name: 'Look for leftovers' }));
    expect(
      await screen.findByText('Leftovers can only be looked for on macOS.'),
    ).toBeVisible();
    expect(screen.queryByText('No leftovers were found')).toBeNull();
  });
});
