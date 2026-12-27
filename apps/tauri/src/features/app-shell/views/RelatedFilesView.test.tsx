import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageContext, translatorFor, type Language } from '../../../i18n/language';
import {
  cancelOperation,
  chooseFile,
  chooseWorkspaceFolder,
  executeCleanup,
  listInstalledApplications,
  measureInstalledApplications,
  onFileDrag,
  openApplicationWebsite,
  openWebPage,
  prepareCleanup,
  reviewRelated,
} from '../../../lib/tauri';
import type { Review, ReviewCandidate } from '../../../types/review';
import { useCleanableScan } from '../hooks/useReviewScan';
import { RelatedFilesView } from './RelatedFilesView';

vi.mock('../../../lib/tauri', () => ({
  cancelOperation: vi.fn().mockResolvedValue(undefined),
  chooseFile: vi.fn(),
  chooseWorkspaceFolder: vi.fn(),
  executeCleanup: vi.fn(),
  listInstalledApplications: vi.fn(),
  measureInstalledApplications: vi.fn(),
  onFileDrag: vi.fn(),
  openApplicationWebsite: vi.fn(),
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

const application: Review = {
  id: 'review-app',
  scope: '/Applications/Slack.app',
  warnings: [],
  target: {
    kind: 'application',
    name: 'Slack',
    path: '/Applications/Slack.app',
    detail: 'Only exact names are listed.',
    candidateId: 'app',
    bundleIdentifier: 'com.example.slack',
    version: '4.1',
  },
  candidates: [
    candidate('app', {
      owner: 'Slack.app',
      name: 'Slack.app',
      path: '/Applications/Slack.app',
      category: 'primary',
      provider: 'userSelection',
      evidence: [
        { kind: 'bundleIdentifierMatch', detail: 'Its metadata names it com.example.slack' },
      ],
    }),
    candidate('cache', {
      owner: 'Slack',
      name: 'Cache',
      category: 'cache',
      provider: 'applicationFiles',
      selectedByDefault: true,
      evidence: [{ kind: 'bundleIdentifierMatch', detail: 'Named exactly com.example.slack' }],
    }),
    candidate('agent', {
      owner: 'Slack',
      name: 'LaunchAgent',
      category: 'configuration',
      provider: 'applicationLaunchAgents',
      impact:
        'A LaunchAgent, which runs automatically in the background. Removing it stops what the application does at login and in the background.',
      evidence: [{ kind: 'bundleIdentifierMatch', detail: 'Named exactly com.example.slack' }],
    }),
    candidate('support', {
      owner: 'Slack',
      name: 'Application support',
      category: 'applicationSupport',
      confidence: 'medium',
      provider: 'applicationFiles',
      impact:
        "Matches only the application's name. Check that it is not data of another application. May contain content you created.",
      evidence: [
        { kind: 'applicationNameMatch', detail: 'Named exactly like the application, Slack' },
      ],
    }),
    candidate('container', {
      owner: 'Slack',
      name: 'Sandbox container',
      category: 'userData',
      action: 'reviewOnly',
      provider: 'applicationFiles',
      evidence: [{ kind: 'bundleIdentifierMatch', detail: 'Named exactly com.example.slack' }],
    }),
  ],
};

const installed = {
  supported: true,
  applications: [
    {
      name: 'Code',
      bundleIdentifier: 'com.example.vscode',
      version: '1.9',
      path: '/Applications/Code.app',
    },
    { name: 'Slack', bundleIdentifier: 'com.example.slack', path: '/Applications/Slack.app' },
  ],
  unreadable: 0,
  unreadableFolders: [],
};

type Drag = Parameters<Parameters<typeof onFileDrag>[0]>[0];
let drag: (event: Drag) => void = () => undefined;
const stopListening = vi.fn();
const position = {} as Extract<Drag, { type: 'drop' }>['position'];
const drop = (...paths: string[]) => act(() => drag({ type: 'drop', paths, position }));

function View({ busy = false }: { busy?: boolean }) {
  return (
    <RelatedFilesView
      scan={useCleanableScan(reviewRelated)}
      busy={busy}
      onRunningChange={() => undefined}
      onCleanupFinished={() => undefined}
    />
  );
}

function renderIn(language: Language) {
  return render(
    <LanguageContext.Provider
      value={{
        preference: language,
        language,
        setPreference: () => undefined,
        t: translatorFor(language),
      }}
    >
      <View />
    </LanguageContext.Provider>,
  );
}

const box = (name: string) => screen.getByRole('checkbox', { name });

async function open(review: Review) {
  vi.mocked(chooseWorkspaceFolder).mockResolvedValue('/work/app');
  vi.mocked(reviewRelated).mockResolvedValue(review);
  fireEvent.click(screen.getByRole('button', { name: 'Choose Folder' }));
  // What was not looked at is behind the question mark of the target.
  await screen.findByRole('button', { name: review.target!.detail }).catch(() =>
    screen.findByText(review.target!.detail),
  );
}

describe('RelatedFilesView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listInstalledApplications).mockResolvedValue(installed);
    vi.mocked(onFileDrag).mockImplementation((handler) => {
      drag = handler;
      return Promise.resolve(stopListening);
    });
  });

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
      const scan = useCleanableScan(reviewRelated);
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
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Move to Trash' }),
    );

    expect(await screen.findByText('Moved to Trash')).toBeInTheDocument();
    expect(reviewRelated).toHaveBeenCalledTimes(1);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
    await waitFor(() =>
      expect(screen.getByText(/^Pick the app to delete/)).toBeInTheDocument(),
    );
  });

  it('lets the user choose cookies and says what happens afterwards', async () => {
    const cookies = candidate('cookies', {
      owner: 'Slack',
      name: 'Cookies',
      category: 'configuration',
      provider: 'applicationCookies',
      consequences: ['signsOut'],
      path: '/Users/me/Library/HTTPStorages/com.example.slack.binarycookies',
    });
    const review = { ...application, candidates: [...application.candidates, cookies] };
    vi.mocked(prepareCleanup).mockResolvedValue({
      token: 'token',
      mode: 'Trash',
      scope: '/Applications/Slack.app',
      items: [{ candidate: cookies, useState: { state: 'notObserved' } }],
      selectedBytes: 1024,
      reclaimableBytes: 1024,
      unknownEstimates: 0,
      acknowledge: ['configuration'],
      consequences: ['signsOut'],
      warnings: [],
      expiresInSeconds: 600,
    });
    vi.mocked(reviewRelated).mockResolvedValue(review);
    renderIn('ko');
    fireEvent.click(await screen.findByRole('button', { name: /^Slack/ }));

    const group = await screen.findByRole('group', { name: '쿠키' });
    const choice = within(group).getByRole('checkbox');
    expect(choice).toBeEnabled();
    expect(choice).not.toBeChecked();
    expect(within(group).getByText('로그아웃될 수 있음')).toBeInTheDocument();
    expect(within(group).queryByText(/다시 로그인해야/)).not.toBeInTheDocument();
    fireEvent.click(choice);
    expect(within(group).getByText(/다시 로그인해야/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '정리 검토' }));
    const dialog = screen.getByRole('dialog');
    const afterwards = await within(dialog).findByRole('region', { name: '지우면 생기는 일' });
    expect(within(afterwards).getByText(/2단계 인증/)).toBeInTheDocument();
    expect(within(afterwards).getByText('Slack · 쿠키')).toBeInTheDocument();
    const confirm = within(dialog).getByRole('button', { name: '휴지통으로 이동' });
    expect(confirm).toBeDisabled();
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /\(쿠키\).*로그아웃될 수 있음/ }));
    expect(confirm).toBeEnabled();
  });

  it('finds an installed application and reviews it at once', async () => {
    vi.mocked(reviewRelated).mockResolvedValue(application);
    render(<View />);
    const list = await screen.findByRole('list', { name: 'Installed applications' });
    expect(within(list).getAllByRole('button')).toHaveLength(2);
    expect(within(list).getByText('version 1.9')).toBeInTheDocument();
    expect(within(list).getByText(/ · com\.example\.vscode$/)).toBeInTheDocument();

    const search = screen.getByRole('textbox', { name: 'Search applications' });
    fireEvent.change(search, { target: { value: 'nothing' } });
    expect(screen.getByText('No application matches.')).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'EXAMPLE.SL' } });
    expect(screen.queryByRole('button', { name: /^Code/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Slack/ }));

    expect(await screen.findByRole('button', { name: 'Only exact names are listed.' })).toBeInTheDocument();
    expect(reviewRelated).toHaveBeenCalledWith(
      '/Applications/Slack.app',
      expect.any(String),
      expect.any(Function),
    );
    fireEvent.click(screen.getByRole('button', { name: 'All applications' }));
    expect(screen.getByRole('button', { name: /^Code/ })).toBeInTheDocument();
  });

  it('measures applications on its own and sorts by size when all are known', async () => {
    let finish: () => void = () => undefined;
    vi.mocked(measureInstalledApplications).mockImplementation((_id, onSize) => {
      onSize({ path: '/Applications/Slack.app', logicalBytes: 2048, partial: true });
      return new Promise((resolve) => (finish = resolve));
    });
    const names = () =>
      within(screen.getByRole('list', { name: 'Installed applications' }))
        .getAllByRole('button')
        .map((button) => button.querySelector('strong')?.textContent);
    const { unmount } = render(<View />);

    expect(await screen.findByText('2.0 KB or more')).toBeInTheDocument();
    expect(screen.getByText('Measuring…')).toBeInTheDocument();
    expect(names()).toEqual(['Code', 'Slack']);
    await act(async () => finish());
    expect(screen.getByText('Not measured')).toBeInTheDocument();
    expect(names()).toEqual(['Slack', 'Code']);

    unmount();
    expect(stopListening).toHaveBeenCalled();
  });

  it('stops measuring when the page is left', async () => {
    vi.mocked(measureInstalledApplications).mockReturnValue(new Promise(() => undefined));
    const { unmount } = render(<View />);
    await screen.findByRole('list', { name: 'Installed applications' });
    expect(cancelOperation).not.toHaveBeenCalled();
    unmount();
    expect(cancelOperation).toHaveBeenCalledTimes(1);
  });

  it('sorts by the last change, and keeps the choice after a review', async () => {
    vi.mocked(measureInstalledApplications).mockResolvedValue(undefined);
    vi.mocked(listInstalledApplications).mockResolvedValue({
      ...installed,
      applications: [
        { ...installed.applications[0], lastModifiedMs: 2_000 },
        { ...installed.applications[1], lastModifiedMs: 1_000 },
        { name: 'Undated', bundleIdentifier: 'com.example.undated', path: '/Applications/U.app' },
      ],
    });
    vi.mocked(reviewRelated).mockResolvedValue(application);
    const names = () =>
      within(screen.getByRole('list', { name: 'Installed applications' }))
        .getAllByRole('button')
        .map((button) => button.querySelector('strong')?.textContent);
    const order = () => screen.getByRole('combobox', { name: 'Sort order' });
    render(<View />);
    await screen.findByRole('list', { name: 'Installed applications' });

    fireEvent.change(order(), { target: { value: 'recent' } });
    expect(names()).toEqual(['Code', 'Slack', 'Undated']);
    fireEvent.change(order(), { target: { value: 'oldest' } });
    expect(names()).toEqual(['Slack', 'Code', 'Undated']);

    fireEvent.click(screen.getByRole('button', { name: /^Slack/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'All applications' }));
    expect(order()).toHaveValue('oldest');
  });

  it('does not show an unsupported platform as an empty list', async () => {
    vi.mocked(listInstalledApplications).mockResolvedValue({
      supported: false,
      applications: [],
      unreadable: 0,
      unreadableFolders: [],
    });
    render(<View />);
    expect(
      await screen.findByText('Applications can only be listed on macOS.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('No applications were found.')).not.toBeInTheDocument();
  });

  it('reviews one dropped item and nothing while a cleanup is open', async () => {
    vi.mocked(reviewRelated).mockResolvedValue(application);
    vi.mocked(prepareCleanup).mockReturnValue(new Promise(() => undefined));
    render(<View />);
    await screen.findByRole('list', { name: 'Installed applications' });

    act(() => drag({ type: 'enter', paths: ['/a'], position }));
    expect(screen.getByText('Drop the item to review its related files.')).toBeInTheDocument();
    act(() => drag({ type: 'leave' }));
    expect(
      screen.queryByText('Drop the item to review its related files.'),
    ).not.toBeInTheDocument();

    drop('/a', '/b');
    expect(screen.getByRole('alert')).toHaveTextContent('Drop one item at a time.');
    expect(reviewRelated).not.toHaveBeenCalled();

    drop('/Users/me/Documents/old');
    expect(await screen.findByRole('button', { name: 'Only exact names are listed.' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(vi.mocked(reviewRelated).mock.calls[0][0]).toBe('/Users/me/Documents/old');

    fireEvent.click(screen.getByRole('button', { name: 'Review cleanup' }));
    drop('/other');
    expect(reviewRelated).toHaveBeenCalledTimes(1);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    drop('/other');
    await waitFor(() => expect(reviewRelated).toHaveBeenCalledTimes(2));
  });

  it('ignores drops while another operation runs', async () => {
    render(<View busy />);
    await screen.findByRole('list', { name: 'Installed applications' });
    drop('/a');
    expect(reviewRelated).not.toHaveBeenCalled();
  });

  it('tells strong and weak evidence apart and preselects only strong evidence', async () => {
    render(<View />);
    await open(application);

    const row = (name: string) => within(box(name).closest('article')!);
    expect(row('Select Slack.app Slack.app').getByText('Application itself')).toBeInTheDocument();
    expect(
      row('Select Slack Cache').getByText('High confidence (bundle ID match)'),
    ).toBeInTheDocument();
    expect(box('Select Slack Cache')).toBeChecked();
    expect(
      row('Select Slack Application support').getByText(
        'Medium confidence (app name match · check first)',
      ),
    ).toBeInTheDocument();
    expect(box('Select Slack Application support')).not.toBeChecked();
    expect(box('Select Slack LaunchAgent')).not.toBeChecked();
    expect(screen.getByRole('group', { name: 'LaunchAgent' })).toBeInTheDocument();
    expect(row('Select Slack Sandbox container').getByText('Protected area')).toBeInTheDocument();
    expect(box('Select Slack Sandbox container')).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Select recommended' }));
    expect(box('Select Slack Application support')).not.toBeChecked();
  });

  it('selects at once what provably belongs to the picked application', async () => {
    render(<View />);
    const [app, cache, agent, support, container] = application.candidates;
    await open({
      ...application,
      candidates: [
        { ...app, individualOnly: true },
        { ...cache, selectedByDefault: false },
        { ...agent, individualOnly: true, consequences: ['stopsBackgroundWork'] },
        { ...support, individualOnly: true, consequences: ['losesContent'] },
        container,
      ],
    });
    const all = box('Select all');
    expect(all).toBeEnabled();
    fireEvent.click(all);
    expect(all).toBeChecked();
    for (const name of ['Slack.app Slack.app', 'Slack Cache', 'Slack LaunchAgent']) {
      expect(box(`Select ${name}`)).toBeChecked();
    }
    // Only its name matches, so it may belong to something else.
    expect(box('Select Slack Application support')).not.toBeChecked();
    expect(box('Select Slack Sandbox container')).not.toBeChecked();

    const group = box('Select all in LaunchAgent');
    fireEvent.click(group);
    expect(box('Select Slack LaunchAgent')).not.toBeChecked();
    fireEvent.click(group);
    expect(box('Select Slack LaunchAgent')).toBeChecked();
    // A checkbox that could never select anything is not there.
    expect(screen.getAllByRole('checkbox', { name: /^Select all in/ })).toHaveLength(3);
  });

  it('keeps a project out of a selection of everything', async () => {
    render(<View />);
    await open({
      ...project,
      candidates: project.candidates.slice(0, 2).map((item, index) => ({
        ...item,
        selectedByDefault: false,
        individualOnly: index === 0,
      })),
    });
    fireEvent.click(box('Select all'));
    expect(box('Select app node_modules')).toBeChecked();
    expect(box('Select app app')).not.toBeChecked();
  });

  it('leads to the pages of the application, and lets Core open its own site', async () => {
    render(<View />);
    await open({
      ...application,
      target: {
        ...application.target!,
        website: 'https://slack.example/',
        storePage: 'https://apps.apple.com/app/id42',
      },
    });
    const target = within(
      screen.getByText('/Applications/Slack.app · com.example.slack').closest<HTMLElement>(
        '.related-target',
      )!,
    );
    expect(target.getByRole('button', { name: /^Copy path/ })).toBeInTheDocument();
    fireEvent.click(target.getByRole('button', { name: /^Look it up on the web/ }));
    expect(openWebPage).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Official website slack.example' }));
    expect(openApplicationWebsite).toHaveBeenCalledExactlyOnceWith('/Applications/Slack.app');
    expect(openWebPage).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'App Store' }));
    expect(openWebPage).toHaveBeenLastCalledWith('https://apps.apple.com/app/id42');
    expect(screen.getByRole('textbox', { name: 'Search words' })).toHaveValue(
      'Slack official website',
    );
  });

  it('explains applications in Korean', async () => {
    renderIn('ko');
    expect(await screen.findByRole('heading', { name: /설치된 앱/ })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: '앱 검색' })).toBeInTheDocument();
    vi.mocked(reviewRelated).mockResolvedValue(application);
    drop('/Applications/Slack.app');

    expect(await screen.findByText('앱 본체')).toBeInTheDocument();
    for (const text of [
      '중간 신뢰도 (앱 이름 일치 · 확인 필요)',
      '보호 영역',
      '앱 이름 Slack와(과) 정확히 일치합니다',
      '앱 이름 기준 일치 — 다른 앱 데이터인지 확인이 필요합니다. 직접 만든 내용이 들어 있을 수 있습니다.',
      '백그라운드 자동 실행 항목(LaunchAgent)입니다. 제거하면 로그인 시 실행과 백그라운드 동작이 중단됩니다.',
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    expect(screen.getAllByText('높은 신뢰도 (Bundle ID 일치)')).toHaveLength(4);
    expect(screen.getAllByText('앱 지원 데이터')).not.toHaveLength(0);
  });

  it('sends only fixed public words to a web page', async () => {
    render(<View />);
    await open(project);
    fireEvent.click(screen.getAllByRole('button', { name: /Look it up on the web.*node_modules/ })[0]);
    expect(openWebPage).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Search in the browser' }));
    expect(openWebPage).toHaveBeenCalledWith(
      'https://duckduckgo.com/?q=What%20is%20node_modules&kl=us-en',
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
