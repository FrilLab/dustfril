import { useState, type ComponentProps } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cancelOperation,
  exploreFolder,
  listFolder,
  listExploredFolder,
  measureFolder,
  prepareCleanup,
  executeCleanup,
  fileOpener,
  openFile,
  putBackFromTrash,
  reviewRelated,
  searchExplored,
  searchFolder,
} from '../../../lib/tauri';
import type { Exploration, ExplorerEntry } from '../../../types/explorer';
import type { FolderEntry, FolderMeasurement, FolderSearch, FolderTotal } from '../../../types/folder';
import type { RelatedTarget, Review, ReviewPlan } from '../../../types/review';
import type { StorageFootprint } from '../../../types/workflow';
import type { FolderSubView } from '../../../model/categories';
import { folderLayoutPreference } from '../../../model/folder';
import { useExplorations } from '../hooks/useExplorations';
import { reviewCandidate } from '../../../test/review';
import { ToastMessage } from '../../../components/ToastMessage';
import { FolderBrowser as Browser } from './FolderBrowser';

vi.mock('../../../lib/tauri', () => ({
  listFolder: vi.fn(),
  measureFolder: vi.fn(),
  cancelOperation: vi.fn(),
  exploreFolder: vi.fn(),
  listExploredFolder: vi.fn(),
  prepareCleanup: vi.fn(),
  executeCleanup: vi.fn(),
  fileOpener: vi.fn(),
  openFile: vi.fn(),
  putBackFromTrash: vi.fn(),
  reviewRelated: vi.fn(),
  searchExplored: vi.fn(),
  searchFolder: vi.fn(),
}));

const entry = (name: string, overrides: Partial<FolderEntry> = {}): FolderEntry => ({
  name,
  path: `/home/${name}`,
  kind: 'directory',
  hidden: name.startsWith('.'),
  modifiedMs: 0,
  sizeBytes: null,
  ...overrides,
});

const footprint = (logicalBytes: number, partial = false) =>
  ({ logicalBytes, partial, files: 7 }) as StorageFootprint;

const found = (path: string, overrides: Partial<ExplorerEntry> = {}): ExplorerEntry => ({
  name: path.split('/').pop()!,
  path,
  kind: 'file',
  logicalBytes: 4096,
  allocatedBytes: 4096,
  files: 1,
  modifiedMs: 0,
  canOpen: false,
  ...overrides,
});
/** Core answers with the resolved folder, which can differ from the open one. */
const exploration: Exploration = {
  id: 'tree-1',
  root: found('/real/home', { kind: 'directory', logicalBytes: 9000 }),
  gaps: { unreadable: 3, unreadableSamples: [], otherVolumes: 0, inCloud: 0, excluded: 0 },
  cancelled: false,
  elapsedMs: 5,
};

type BrowserProps = ComponentProps<typeof Browser>;
type Props = Omit<
  BrowserProps,
  'view' | 'onViewChange' | 'explorations' | 'onTrashRunning' | 'onTrashed'
> & {
  onTrashRunning?: BrowserProps['onTrashRunning'];
  onTrashed?: BrowserProps['onTrashed'];
  start?: FolderSubView;
  /** Another page is open. */
  away?: boolean;
};

/** Stands for the shell, which holds the view and what was read. */
function FolderBrowser({
  start = 'folder',
  away,
  onTrashRunning = () => undefined,
  onTrashed = () => undefined,
  ...props
}: Props) {
  const [view, setView] = useState(start);
  const explorations = useExplorations();
  return (
    <>
      <output>{view}</output>
      {(['folder', 'artifacts', 'all', 'files', 'installers'] as const).map((id) => (
        <button key={id} onClick={() => setView(id)}>{`view ${id}`}</button>
      ))}
      <button onClick={explorations.clear}>changed</button>
      {away ? null : (
        <Browser
          {...props}
          onTrashRunning={onTrashRunning}
          onTrashed={onTrashed}
          view={view}
          onViewChange={setView}
          explorations={explorations}
        />
      )}
    </>
  );
}
const show = (view: FolderSubView) => fireEvent.click(screen.getByText(`view ${view}`));

let report: (measurement: FolderMeasurement) => void;
let finish: (total: FolderTotal) => void;

const rowNames = () =>
  [...document.querySelectorAll('.workspace-table-body .folder-name strong')].map(
    (item) => item.textContent,
  );
const row = (name: string) => screen.getByText(name).closest<HTMLElement>('[role="row"]')!;

describe('FolderBrowser', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listFolder).mockImplementation((path) =>
      Promise.resolve({
        path,
        parent: '/',
        entries: [
          entry('projects'),
          entry('.cache'),
          entry('notes.txt', { kind: 'file', sizeBytes: 2048 }),
          entry('empty.txt', { kind: 'file', sizeBytes: 0 }),
        ],
        unreadable: 0,
      }),
    );
    vi.mocked(measureFolder).mockImplementation((_path, _id, onMeasured) => {
      report = onMeasured;
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    vi.mocked(cancelOperation).mockResolvedValue(true);
    vi.mocked(exploreFolder).mockResolvedValue(exploration);
    vi.mocked(listExploredFolder).mockRejectedValue('not kept');
    vi.mocked(searchExplored).mockResolvedValue([
      found('/real/home/old/tool.dmg', { label: 'installer' }),
    ]);
  });

  it('hands a file or folder over to the review of related files', async () => {
    const onReviewRelated = vi.fn();
    const props = { path: '/home', onOpen: vi.fn(), onReviewRelated };
    const { rerender } = render(<FolderBrowser {...props} busy={false} />);
    await screen.findByText('projects');

    for (const name of ['projects', 'notes.txt']) {
      fireEvent.click(
        screen.getByRole('button', { name: `Review related files /home/${name}` }),
      );
      expect(onReviewRelated).toHaveBeenLastCalledWith(`/home/${name}`);
    }
    expect(props.onOpen).not.toHaveBeenCalled();
    rerender(<FolderBrowser {...props} busy />);
    expect(
      screen.getByRole('button', { name: 'Review related files /home/projects' }),
    ).toBeDisabled();
  });

  it('lists hidden items and hides them on request', async () => {
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />);

    expect(await screen.findByText('.cache')).toBeInTheDocument();
    expect(within(row('.cache')).getByText('Hidden')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show hidden items' }));
    expect(screen.queryByText('.cache')).not.toBeInTheDocument();
    expect(screen.getByText('projects')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox', { name: 'Find in this folder' }), {
      target: { value: 'NOTES' },
    });
    expect(rowNames()).toEqual(['notes.txt']);
  });

  it('never shows an unmeasured folder as zero and fills sizes in as they arrive', async () => {
    const onStatus = vi.fn();
    const { unmount } = render(
      <FolderBrowser path="/home" busy={false} onOpen={vi.fn()} onStatus={onStatus} />,
    );

    expect(await screen.findByText('projects')).toBeInTheDocument();
    expect(onStatus).toHaveBeenLastCalledWith('4 items · Measuring…');
    expect(within(row('projects')).getByText('Measuring…')).toBeInTheDocument();
    expect(within(row('notes.txt')).getByText('2.0 KB')).toBeInTheDocument();
    expect(within(row('empty.txt')).getByText('0 B')).toBeInTheDocument();
    expect(rowNames()).toEqual(['notes.txt', 'empty.txt', '.cache', 'projects']);

    act(() => report({ path: '/home/projects', footprint: footprint(4096) }));
    await waitFor(() => expect(within(row('projects')).getByText('4.1 KB')).toBeInTheDocument());
    expect(within(row('.cache')).getByText('Measuring…')).toBeInTheDocument();
    expect(rowNames()[0]).toBe('projects');

    act(() => report({ path: '/home/.cache', footprint: footprint(0, true) }));
    await act(async () => finish({ cancelled: false, footprint: footprint(6144, true) }));
    expect(within(row('.cache')).getByText('Unavailable')).toBeInTheDocument();
    expect(onStatus).toHaveBeenLastCalledWith('4 items · 7 files · 6.1 KB or more in total');
    unmount();
    expect(onStatus).toHaveBeenLastCalledWith(null);
  });

  it('changes the column widths, keeps them, and resets them', async () => {
    const bounds = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ width: 300 } as DOMRect);
    // There is no real pointer here that could be captured.
    const capture = vi
      .spyOn(HTMLElement.prototype, 'setPointerCapture')
      .mockImplementation(() => undefined);
    const view = render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />);
    const bar = () => screen.getByRole('separator', { name: 'Resize Modified' });
    const width = () => Number(bar().getAttribute('aria-valuenow'));
    await screen.findByText('projects');
    expect(width()).toBe(144);

    // The bar is the left edge, so moving it left makes the column wider.
    fireEvent.pointerDown(bar(), { button: 0, clientX: 500 });
    fireEvent.pointerMove(bar(), { clientX: 460 });
    expect(width()).toBe(184);
    // The names keep the room they need.
    fireEvent.pointerMove(bar(), { clientX: 0 });
    expect(width()).toBe(294);
    fireEvent.pointerMove(bar(), { clientX: 2000 });
    expect(width()).toBe(80);
    fireEvent.pointerUp(bar());
    fireEvent.pointerMove(bar(), { clientX: 400 });
    expect(width()).toBe(80);
    fireEvent.keyDown(bar(), { key: 'ArrowLeft' });
    expect(width()).toBe(96);

    view.unmount();
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />);
    await screen.findByText('projects');
    expect(width()).toBe(96);
    fireEvent.doubleClick(bar());
    expect(width()).toBe(144);
    bounds.mockRestore();
    capture.mockRestore();
  });

  it('counts the files in each folder and sorts by them', async () => {
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />);
    await screen.findByText('projects');
    const count = (name: string) => row(name).querySelector('.result-files')!.textContent;
    expect(['projects', 'notes.txt'].map(count)).toEqual(['—', '—']);

    act(() => {
      report({ path: '/home/projects', footprint: { ...footprint(1), files: 1234 } });
      report({ path: '/home/.cache', footprint: { ...footprint(9000, true), files: 5000 } });
    });
    await act(async () => finish({ cancelled: false, footprint: footprint(9001) }));
    expect(['projects', '.cache', 'notes.txt'].map(count)).toEqual(['1,234', '5,000+', '—']);
    fireEvent.click(screen.getByRole('button', { name: 'File count' }));
    expect(rowNames().slice(0, 2)).toEqual(['.cache', 'projects']);
    fireEvent.click(screen.getByRole('button', { name: 'File count' }));
    expect(rowNames().slice(0, 2)).toEqual(['projects', '.cache']);

    // A list of files has nothing to count.
    show('installers');
    await screen.findByText('tool.dmg');
    expect(screen.queryByRole('button', { name: 'File count' })).not.toBeInTheDocument();
  });

  it('opens folders through the path bar', async () => {
    const onOpen = vi.fn().mockResolvedValue(undefined);
    render(<FolderBrowser path="/home" busy={false} onOpen={onOpen} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Open projects' }));
    expect(onOpen).toHaveBeenLastCalledWith('/home/projects');
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();

    onOpen.mockRejectedValueOnce('Path does not exist');
    fireEvent.click(screen.getByRole('button', { name: 'Open projects' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Path does not exist');
  });

  it('opens a file with its application, which it names on hover', async () => {
    vi.mocked(fileOpener).mockResolvedValue({ application: 'TextEdit', runs: false });
    vi.mocked(openFile).mockResolvedValue('opened');
    const onOpen = vi.fn();
    render(<FolderBrowser path="/home" busy={false} onOpen={onOpen} />);

    const file = await screen.findByRole('button', { name: 'Open notes.txt' });
    expect(fileOpener).not.toHaveBeenCalled();
    fireEvent.pointerEnter(file);
    expect(await screen.findByText('Open with TextEdit')).toBeInTheDocument();
    expect(file).toHaveAccessibleDescription('Open with TextEdit');

    fireEvent.click(file, { detail: 1 });
    fireEvent.click(file, { detail: 2 });
    expect(openFile).toHaveBeenCalledExactlyOnceWith('/home/notes.txt');
    expect(onOpen).not.toHaveBeenCalled();

    vi.mocked(openFile).mockRejectedValueOnce('No application on this computer opens this file.');
    fireEvent.click(file, { detail: 1 });
    expect(await screen.findByRole('alert')).toHaveTextContent('No application');
  });

  it('says why a file that could run was only shown in its folder', async () => {
    vi.mocked(fileOpener).mockResolvedValue({ application: 'Terminal', runs: true });
    vi.mocked(openFile).mockResolvedValue('revealed');
    render(
      <>
        <FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />
        <ToastMessage />
      </>,
    );

    const file = await screen.findByRole('button', { name: 'Open notes.txt' });
    fireEvent.pointerEnter(file);
    expect(await screen.findByText(/Opening it could run a program/)).toBeInTheDocument();
    expect(screen.queryByText(/Terminal/)).not.toBeInTheDocument();
    fireEvent.click(file, { detail: 1 });
    expect(await screen.findByText(/notes.txt could run a program/)).toBeInTheDocument();
  });

  it('cancels the measurement on Stop, on another folder, and on leaving', async () => {
    const { rerender, unmount } = render(
      <FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />,
    );
    const operation = (call: number) => vi.mocked(measureFolder).mock.calls[call][1];

    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    expect(cancelOperation).toHaveBeenLastCalledWith(operation(0));
    await act(async () => finish({ cancelled: true, footprint: footprint(0, true) }));
    expect(within(row('projects')).getByText('Not measured')).toBeInTheDocument();

    rerender(<FolderBrowser path="/home/a" busy={false} onOpen={vi.fn()} />);
    await waitFor(() => expect(measureFolder).toHaveBeenCalledTimes(2));
    rerender(<FolderBrowser path="/home/b" busy={false} onOpen={vi.fn()} />);
    expect(cancelOperation).toHaveBeenLastCalledWith(operation(1));
    await waitFor(() => expect(measureFolder).toHaveBeenCalledTimes(3));
    unmount();
    expect(cancelOperation).toHaveBeenLastCalledWith(operation(2));
  });

  it('asks again when the measurement was not registered yet', async () => {
    vi.mocked(cancelOperation).mockResolvedValueOnce(false);
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    await waitFor(() => expect(cancelOperation).toHaveBeenCalledTimes(2));
  });

  it('lists saved workspaces with their location when no single folder is open', async () => {
    const onOpen = vi.fn().mockResolvedValue(undefined);
    render(<FolderBrowser path={null} busy={false} onOpen={onOpen} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Open projects' }));
    expect(onOpen).toHaveBeenCalledWith('/home/projects');
    expect(screen.getByText('/home/projects')).toBeInTheDocument();
  });

  it('looks through subfolders only on request and says where an item is', async () => {
    const onStatus = vi.fn();
    const onReviewRelated = vi.fn();
    render(
      <FolderBrowser
        path="/home"
        busy={false}
        onOpen={vi.fn()}
        onStatus={onStatus}
        onReviewRelated={onReviewRelated}
      />,
    );
    await screen.findByText('projects');
    expect(exploreFolder).not.toHaveBeenCalled();

    show('installers');
    expect(await screen.findByText('tool.dmg')).toBeInTheDocument();
    expect(rowNames()).toEqual(['tool.dmg']);
    expect(within(row('tool.dmg')).getByText('old')).toBeInTheDocument();
    expect(within(row('tool.dmg')).getByText('Installer')).toBeInTheDocument();
    expect(screen.getByText('3 items could not be read.')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    // Reported in an effect, which can follow the first paint of the list.
    await waitFor(() =>
      expect(onStatus).toHaveBeenLastCalledWith('1 items · 1 files · 9.0 KB or more in total'),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Review related files /home/old/tool.dmg' }),
    );
    expect(onReviewRelated).toHaveBeenCalledWith('/home/old/tool.dmg');

    fireEvent.change(screen.getByRole('combobox', { name: 'Unchanged for' }), {
      target: { value: '365' },
    });
    await waitFor(() =>
      expect(searchExplored).toHaveBeenLastCalledWith('tree-1', {
        filter: 'installers',
        text: '',
        minimumBytes: 0,
        unchangedForDays: 365,
      }),
    );

    // The folder was read once for every way to look at it.
    show('folder');
    expect(screen.getByText('projects')).toBeInTheDocument();
    show('files');
    await waitFor(() =>
      expect(vi.mocked(searchExplored).mock.lastCall![1].filter).toBe('files'),
    );
    expect(exploreFolder).toHaveBeenCalledTimes(1);
  });

  it('opens a found folder and lists what is in it', async () => {
    vi.mocked(searchExplored).mockResolvedValue([
      found('/real/home/a/deep', { kind: 'directory', files: 42 }),
    ]);
    const onOpen = vi.fn().mockResolvedValue(undefined);
    render(<FolderBrowser path="/home" busy={false} onOpen={onOpen} />);
    await screen.findByText('projects');
    show('all');
    await screen.findByText('deep');
    expect(within(row('deep')).getByText('42')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open deep' }));

    expect(onOpen).toHaveBeenCalledWith('/home/a/deep');
    expect(document.querySelector('output')).toHaveTextContent('folder');
  });

  it('finds a Korean name however it is stored', async () => {
    const stored = '사진'.normalize('NFD');
    vi.mocked(searchExplored).mockImplementation((_id, { text }) =>
      Promise.resolve([found(`/real/home/${stored}`)].filter(({ name }) => name.includes(text))),
    );
    render(
      <FolderBrowser
        path="/home"
        busy={false}
        onOpen={vi.fn()}
        start="all"
      />,
    );
    fireEvent.change(await screen.findByRole('textbox', { name: 'Search names' }), {
      target: { value: '사진' },
    });
    await waitFor(() => expect(rowNames()).toEqual([stored]));
  });

  it('keeps what was read while another page is open, and until the disk changes', async () => {
    const props = { path: '/home', busy: false, onOpen: vi.fn() };
    const { rerender } = render(<FolderBrowser {...props} start="files" />);
    await screen.findByText('tool.dmg');
    rerender(<FolderBrowser {...props} away />);
    rerender(<FolderBrowser {...props} />);
    await screen.findByText('tool.dmg');
    expect(exploreFolder).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('changed'));
    await waitFor(() => expect(exploreFolder).toHaveBeenCalledTimes(2));
    await screen.findByText('tool.dmg');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(exploreFolder).toHaveBeenCalledTimes(3));
  });

  it('shows the sizes of a folder that was already read at once', async () => {
    vi.mocked(listExploredFolder).mockImplementation((_id, path) =>
      Promise.resolve({
        folder: found(path, { kind: 'directory' }),
        entries: [
          found(`${path}/projects`, {
            kind: 'directory',
            logicalBytes: 3000,
            files: 12,
            label: 'projectArtifact',
            ecosystem: 'Node',
          }),
        ],
        omitted: 0,
        omittedBytes: 0,
      }),
    );
    // The listing answers with the paths of the folder that is open.
    vi.mocked(listFolder).mockImplementation((path) =>
      Promise.resolve({
        path,
        parent: '/',
        entries: [
          entry('projects', { path: `${path}/projects` }),
          entry('new', { path: `${path}/new` }),
        ],
        unreadable: 0,
      }),
    );
    const props = { busy: false, onOpen: vi.fn() };
    const { rerender } = render(<FolderBrowser {...props} path="/home" start="all" />);
    await screen.findByText('tool.dmg');
    show('folder');
    rerender(<FolderBrowser {...props} path="/home/inner" />);

    await waitFor(() => expect(within(row('projects')).getByText('3.0 KB')).toBeInTheDocument());
    expect(listExploredFolder).toHaveBeenLastCalledWith('tree-1', '/real/home/inner');
    expect(within(row('projects')).getByText('12')).toBeInTheDocument();
    expect(within(row('new')).getByText('Measuring…')).toBeInTheDocument();
    // A size that is measured now counts more than the earlier one.
    act(() => report({ path: '/home/inner/projects', footprint: footprint(5000) }));
    await waitFor(() => expect(within(row('projects')).getByText('5.0 KB')).toBeInTheDocument());
  });

  it('says what each item is in its own column, beside a name that keeps its width', async () => {
    vi.mocked(listFolder).mockResolvedValue({
      path: '/home',
      parent: '/',
      entries: [
        entry('node_modules', { label: 'projectArtifact', ecosystem: 'Node' }),
        entry('build', { label: 'projectArtifact', ecosystem: 'Java' }),
        entry('src'),
        entry('report.final.pdf', { kind: 'file', sizeBytes: 1 }),
        entry('.env', { kind: 'file', sizeBytes: 1 }),
      ],
      unreadable: 0,
    });
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />);
    await screen.findByText('node_modules');
    const kind = (name: string) => row(name).querySelector('.result-kind');

    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Name',
      'File count',
      'Size↓',
      'Modified',
      'Kind',
    ]);
    expect(kind('node_modules')).toHaveTextContent(/^Node\.js$/);
    expect(kind('node_modules')).toHaveAttribute('title', 'Node.js artifact');
    expect(kind('build')).toHaveTextContent(/^Java$/);
    expect(kind('src')).toHaveTextContent(/^Folder$/);
    expect(kind('report.final.pdf')).toHaveTextContent(/^PDF$/);
    expect(kind('.env')).toHaveTextContent(/^File$/);
    expect(row('node_modules').querySelector('.folder-name')).toHaveTextContent(/^node_modules$/);

    fireEvent.click(screen.getByRole('button', { name: /^Kind/ }));
    expect(rowNames()).toEqual(['.env', 'src', 'build', 'node_modules', 'report.final.pdf']);
  });

  it('reads a folder once, for the tab that is open', async () => {
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} start="all" />);
    await screen.findByText('tool.dmg');
    expect(listFolder).not.toHaveBeenCalled();
    expect(measureFolder).not.toHaveBeenCalled();

    show('folder');
    await screen.findByText('projects');
    const operation = vi.mocked(measureFolder).mock.calls[0][1];
    show('files');
    await waitFor(() => expect(cancelOperation).toHaveBeenCalledWith(operation));
    show('folder');
    await waitFor(() => expect(measureFolder).toHaveBeenCalledTimes(2));

    await act(async () => finish({ cancelled: false, footprint: footprint(9000) }));
    show('files');
    show('folder');
    expect(measureFolder).toHaveBeenCalledTimes(2);
    expect(rowNames()).toContain('projects');
  });

  it('shows how much of the folder each row takes', async () => {
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />);
    await screen.findByText('projects');
    const share = (name: string) =>
      row(name).querySelector<HTMLElement>('.folder-share > span')!.style.width;
    act(() => report({ path: '/home/projects', footprint: footprint(6144) }));
    await waitFor(() => expect(share('projects')).toBe('75%'));
    expect(share('notes.txt')).toBe('25%');
    expect(share('.cache')).toBe('0%');
  });

  it('stops reading a folder on Stop and for another folder', async () => {
    vi.mocked(exploreFolder).mockReturnValue(new Promise(() => {}));
    const { rerender } = render(
      <FolderBrowser path="/home/a" busy={false} onOpen={vi.fn()} />,
    );
    await act(async () => finish({ cancelled: false, footprint: footprint(1) }));
    show('files');
    const operation = (call: number) => vi.mocked(exploreFolder).mock.calls[call][1];
    expect(screen.getByText('Reading the folder…')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(cancelOperation).toHaveBeenLastCalledWith(operation(0));

    vi.mocked(cancelOperation).mockClear();
    rerender(<FolderBrowser path="/home/b" busy={false} onOpen={vi.fn()} />);
    expect(cancelOperation).toHaveBeenCalledWith(operation(0));
    expect(vi.mocked(exploreFolder).mock.calls[1][0]).toBe('/home/b');
  });
});

const searched = (overrides: Partial<FolderSearch> = {}): FolderSearch => ({
  path: '/home',
  matches: [],
  limited: false,
  unreadable: 0,
  large: 0,
  inCloud: 0,
  leftOut: 0,
  cancelled: false,
  ...overrides,
});

describe('looking for something below the folder', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listFolder).mockResolvedValue({
      path: '/home',
      parent: '/',
      entries: [entry('projects')],
      unreadable: 0,
    });
    vi.mocked(measureFolder).mockReturnValue(new Promise(() => undefined));
    vi.mocked(cancelOperation).mockResolvedValue(true);
    vi.mocked(listExploredFolder).mockRejectedValue('not kept');
  });

  const type = (value: string) =>
    fireEvent.change(screen.getByRole('textbox', { name: 'Find in this folder' }), {
      target: { value },
    });

  it('shows the line of a file that matches, and what was not searched', async () => {
    vi.mocked(searchFolder).mockResolvedValue(
      searched({
        matches: [
          {
            entry: entry('app.ts', { path: '/home/projects/web/app.ts', kind: 'file', sizeBytes: 9 }),
            line: { number: 12, text: 'const Token = read();', count: 3 },
          },
        ],
        large: 2,
      }),
    );
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />);
    await screen.findByText('projects');
    // Nothing is read below the folder until it is asked for.
    expect(screen.queryByRole('button', { name: 'Text in files' })).not.toBeInTheDocument();
    type('token');
    expect(searchFolder).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Text in files' }));
    expect(screen.getByText('Searching…')).toBeInTheDocument();
    expect(await screen.findByText('app.ts')).toBeInTheDocument();
    expect(searchFolder).toHaveBeenCalledExactlyOnceWith(
      '/home',
      { target: 'contents', texts: ['token'] },
      expect.any(String),
    );
    expect(within(row('app.ts')).getByText('projects/web')).toBeInTheDocument();
    expect(within(row('app.ts')).getByText('Token').tagName).toBe('MARK');
    expect(within(row('app.ts')).getByText('2 more lines')).toBeInTheDocument();
    expect(screen.getByText(/Not searched: 2 files over 10 MB/)).toBeInTheDocument();
    expect(screen.getByText(/node_modules.*are not searched/)).toBeInTheDocument();

    // Without a text, the folder itself is listed again.
    type('');
    expect(rowNames()).toEqual(['projects']);
  });

  it('asks for both spellings of a Korean name and says when the list is cut', async () => {
    vi.mocked(searchFolder).mockResolvedValue(
      searched({ matches: [{ entry: entry('보고서') }], limited: true }),
    );
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />);
    await screen.findByText('projects');
    type('보고');
    fireEvent.click(screen.getByRole('button', { name: 'Names in subfolders' }));

    expect(await screen.findByText(/Only the first 1 matches/)).toBeInTheDocument();
    expect(vi.mocked(searchFolder).mock.calls[0][1]).toEqual({
      target: 'names',
      texts: ['보고'.normalize('NFC'), '보고'.normalize('NFD')],
    });
  });

  it('can be stopped, and does not call that an empty result', async () => {
    let finishSearch: (result: FolderSearch) => void = () => undefined;
    vi.mocked(searchFolder).mockImplementation(
      () => new Promise((resolve) => (finishSearch = resolve)),
    );
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />);
    await screen.findByText('projects');
    type('x');
    fireEvent.click(screen.getByRole('button', { name: 'Names in subfolders' }));
    await waitFor(() => expect(searchFolder).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(cancelOperation).toHaveBeenCalledWith(vi.mocked(searchFolder).mock.calls[0][2]);

    await act(async () => finishSearch(searched({ cancelled: true })));
    expect(screen.getByText(/There can be more matches/)).toBeInTheDocument();
    expect(
      screen.getByText('Nothing was found before the search was stopped.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Nothing was found.')).not.toBeInTheDocument();
  });

  it('ends the search before it when the text changes', async () => {
    vi.mocked(searchFolder).mockReturnValue(new Promise(() => undefined));
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />);
    await screen.findByText('projects');
    type('one');
    fireEvent.click(screen.getByRole('button', { name: 'Names in subfolders' }));
    await waitFor(() => expect(searchFolder).toHaveBeenCalledOnce());
    type('other');
    expect(cancelOperation).toHaveBeenCalledWith(vi.mocked(searchFolder).mock.calls[0][2]);
    await waitFor(() => expect(searchFolder).toHaveBeenCalledTimes(2));
  });
});

describe('the icon view', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listFolder).mockResolvedValue({
      path: '/home',
      parent: '/',
      entries: [entry('projects'), entry('a.txt', { kind: 'file', sizeBytes: 2048 })],
      unreadable: 0,
    });
    vi.mocked(measureFolder).mockReturnValue(new Promise(() => undefined));
    vi.mocked(listExploredFolder).mockRejectedValue('not kept');
  });
  afterEach(() => folderLayoutPreference.set('list'));

  it('shows the same items with their sizes and actions, and is remembered', async () => {
    const onOpen = vi.fn().mockResolvedValue(undefined);
    render(<FolderBrowser path="/home" busy={false} onOpen={onOpen} />);
    await screen.findByText('projects');
    fireEvent.click(screen.getByRole('button', { name: 'View as icons' }));

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    const names = () =>
      screen.getAllByRole('listitem').map((item) => item.querySelector('strong')?.textContent);
    // Unknown sizes come last, and are not zero.
    expect(names()).toEqual(['a.txt', 'projects']);
    const [file, folder] = screen.getAllByRole('listitem');
    expect(within(file).getByText('2.0 KB')).toBeInTheDocument();
    expect(within(folder).getByText('Measuring…')).toBeInTheDocument();
    expect(
      within(file).getByRole('button', { name: 'Move to Trash /home/a.txt' }),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Sort by' }), {
      target: { value: 'kind' },
    });
    expect(names()).toEqual(['projects', 'a.txt']);
    expect(folderLayoutPreference.get()).toBe('icons');

    fireEvent.click(screen.getByRole('button', { name: 'Open projects' }));
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith('/home/projects'));
  });
});

describe('moving one item to the Trash', () => {
  /** What Core says about the item that was picked. */
  function offer(
    path: string,
    { kind = 'ordinaryFile', plan = {}, refused }: {
      kind?: RelatedTarget['kind'];
      plan?: Partial<ReviewPlan>;
      refused?: string;
    } = {},
  ) {
    const candidate = reviewCandidate({
      id: 'item-0',
      name: path.split('/').pop()!,
      path,
      category: 'primary',
      footprint: { ...footprint(2048), allocatedBytes: 4096, files: 1 },
    });
    vi.mocked(reviewRelated).mockResolvedValue({
      id: 'review-1',
      scope: path,
      warnings: [],
      candidates: [candidate],
      target: { kind, name: candidate.name, path, detail: '', candidateId: 'item-0' },
    } as Review);
    vi.mocked(prepareCleanup).mockResolvedValue({
      token: 'plan-1',
      mode: 'Trash',
      scope: path,
      items: [{ candidate, useState: { state: 'notObserved' }, refused }],
      selectedBytes: 2048,
      reclaimableBytes: 2048,
      unknownEstimates: 0,
      acknowledge: ['primary'],
      warnings: [],
      expiresInSeconds: 60,
      ...plan,
    });
    vi.mocked(executeCleanup).mockResolvedValue({
      deletedPaths: [path],
      failedPaths: [],
      freedSizeBytes: 0,
      trashedSizeBytes: 2048,
      historyId: 'record-1',
      items: [{ path, status: 'movedToTrash', plannedBytes: 2048, canPutBack: true }],
    });
  }
  const trash = (path: string) => screen.getByRole('button', { name: `Move to Trash ${path}` });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listExploredFolder).mockRejectedValue('not kept');
    vi.mocked(exploreFolder).mockResolvedValue(exploration);
    vi.mocked(listFolder).mockResolvedValue({
      path: '/home',
      parent: '/',
      entries: [
        entry('projects'),
        entry('notes.txt', { kind: 'file', sizeBytes: 2048 }),
        entry('link', { kind: 'symbolicLink', unmeasured: 'noContent' }),
      ],
      unreadable: 0,
    });
    vi.mocked(measureFolder).mockImplementation((_path, _id, onMeasured) => {
      onMeasured({ path: '/home/projects', footprint: footprint(8192) });
      return Promise.resolve({ cancelled: false, footprint: footprint(10240) });
    });
    vi.mocked(cancelOperation).mockResolvedValue(true);
  });

  it('moves an ordinary item at once, takes only its row away, and can put it back', async () => {
    offer('/home/notes.txt');
    const onStatus = vi.fn();
    const onTrashed = vi.fn();
    const onTrashRunning = vi.fn();
    render(
      <FolderBrowser
        path="/home"
        busy={false}
        onOpen={vi.fn()}
        {...{ onStatus, onTrashed, onTrashRunning }}
      />,
    );
    await screen.findByText('notes.txt');
    expect(screen.queryByRole('button', { name: 'Move to Trash /home/link' })).toBeNull();
    // The second press of a double click does nothing.
    fireEvent.click(trash('/home/notes.txt'), { detail: 2 });
    expect(reviewRelated).not.toHaveBeenCalled();
    fireEvent.click(trash('/home/notes.txt'), { detail: 1 });

    expect(
      await screen.findByText('notes.txt is in the Trash. Emptying the Trash frees 2.0 KB.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(prepareCleanup).toHaveBeenCalledWith({
      reviewId: 'review-1',
      candidateIds: ['item-0'],
      mode: 'Trash',
    });
    expect(onTrashRunning.mock.calls).toEqual([[true], [false]]);
    expect(onTrashed).toHaveBeenCalledTimes(1);
    expect(rowNames()).toEqual(['projects', 'link']);
    expect(onStatus).toHaveBeenLastCalledWith('2 items · 6 files · 8.2 KB in total');
    expect(listFolder).toHaveBeenCalledTimes(1);

    vi.mocked(putBackFromTrash).mockResolvedValue({ status: 'restored', path: '/home/notes.txt' });
    fireEvent.click(screen.getByRole('button', { name: 'Put back /home/notes.txt' }));
    await waitFor(() => expect(listFolder).toHaveBeenCalledTimes(2));
    expect(putBackFromTrash).toHaveBeenCalledWith('record-1', 0, undefined);
  });

  it('searches again after an item it found was put back', async () => {
    offer('/home/projects/notes.txt');
    vi.mocked(searchFolder).mockResolvedValue(
      searched({
        matches: [
          { entry: entry('notes.txt', { path: '/home/projects/notes.txt', kind: 'file', sizeBytes: 9 }) },
        ],
      }),
    );
    vi.mocked(putBackFromTrash).mockResolvedValue({
      status: 'restored',
      path: '/home/projects/notes.txt',
    });
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />);
    await screen.findByText('projects');
    fireEvent.change(screen.getByRole('textbox', { name: 'Find in this folder' }), {
      target: { value: 'notes' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Names in subfolders' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Move to Trash /home/projects/notes.txt' }),
      { detail: 1 },
    );
    await waitFor(() => expect(rowNames()).toEqual([]));
    expect(searchFolder).toHaveBeenCalledOnce();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Put back /home/projects/notes.txt' }),
    );
    await waitFor(() => expect(rowNames()).toEqual(['notes.txt']));
    expect(searchFolder).toHaveBeenCalledTimes(2);
  });

  it('lists an item again that was put back from the confirmation', async () => {
    offer('/home/projects', { plan: { warnings: ['Uncommitted work'] } });
    vi.mocked(putBackFromTrash).mockResolvedValue({ status: 'restored', path: '/home/projects' });
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />);
    await screen.findByText('projects');
    fireEvent.click(trash('/home/projects'));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(await within(dialog).findByRole('checkbox'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move to Trash' }));
    await waitFor(() => expect(rowNames()).not.toContain('projects'));

    fireEvent.click(
      await within(dialog).findByRole('button', { name: 'Put back /home/projects' }),
    );

    await waitFor(() => expect(rowNames()).toContain('projects'));
    expect(listFolder).toHaveBeenCalledTimes(2);
  });

  it('takes what was removed off the space on the disk as well', async () => {
    offer('/home/notes.txt');
    const onMeasured = vi.fn();
    vi.mocked(measureFolder).mockResolvedValue({
      cancelled: false,
      footprint: { ...footprint(10240), allocatedBytes: 20480 },
    });
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} onMeasured={onMeasured} />);
    await waitFor(() => expect(onMeasured).toHaveBeenCalledOnce());
    fireEvent.click(trash('/home/notes.txt'));

    await waitFor(() => expect(onMeasured).toHaveBeenCalledTimes(2));
    expect(onMeasured.mock.lastCall![1].footprint).toMatchObject({
      logicalBytes: 8192,
      allocatedBytes: 16384,
    });
  });

  it('keeps what was read, with smaller folders around a found item', async () => {
    // The row has the path that is open, and Core answers with the resolved one.
    offer('/real/home/old/tool.dmg');
    vi.mocked(searchExplored).mockResolvedValue([
      found('/real/home/old', { kind: 'directory', logicalBytes: 6144, files: 3 }),
      found('/real/home/old/tool.dmg', { logicalBytes: 2048 }),
    ]);
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} start="all" />);
    await screen.findByText('tool.dmg');
    fireEvent.click(trash('/home/old/tool.dmg'));

    await waitFor(() => expect(rowNames()).toEqual(['old']));
    const cells = within(document.querySelector<HTMLElement>('.workspace-table-body')!);
    expect(cells.getByText('4.1 KB')).toBeInTheDocument();
    expect(cells.getByText('2')).toBeInTheDocument();
    expect(exploreFolder).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a project', { kind: 'projectDirectory' as const }],
    ['an item with a warning', { plan: { warnings: ['Uncommitted work'] } }],
    ['an item with consequences', { plan: { consequences: ['signsOut' as const] } }],
  ])('asks first for %s', async (_name, options) => {
    offer('/home/projects', options);
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />);
    await screen.findByText('projects');
    fireEvent.click(trash('/home/projects'));

    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(executeCleanup).not.toHaveBeenCalled();
    expect(rowNames()).toContain('projects');
  });

  it('leaves a protected item where it is and says why', async () => {
    offer('/home/notes.txt', { refused: 'it may contain credentials or keys' });
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />);
    await screen.findByText('notes.txt');
    fireEvent.click(trash('/home/notes.txt'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'notes.txt was not moved: it may contain credentials or keys',
    );
    expect(executeCleanup).not.toHaveBeenCalled();
    expect(rowNames()).toContain('notes.txt');
  });

  it('explains what to use instead for an item that its own tool manages', async () => {
    offer('/home/projects', { kind: 'developerCache' });
    const review = await reviewRelated('', '');
    Object.assign(review.candidates[0], {
      action: 'reviewOnly',
      impact: 'uv asks not to change its cache directly. Its own commands remove entries safely.',
      manualAction: 'uv cache prune',
    });
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />);
    await screen.findByText('projects');
    fireEvent.click(trash('/home/projects'));

    expect(await screen.findByText('projects was not moved')).toBeInTheDocument();
    expect(screen.getByText(/uv asks not to change its cache directly/)).toBeInTheDocument();
    expect(screen.getByText('uv cache prune')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy command uv cache prune' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(prepareCleanup).not.toHaveBeenCalled();
    expect(rowNames()).toContain('projects');

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText('uv cache prune')).not.toBeInTheDocument();
  });

  it('moves nothing once the check is cancelled or another folder is open', async () => {
    offer('/home/notes.txt');
    const review = await reviewRelated('', '');
    let answer = (_: Review) => {};
    vi.mocked(reviewRelated).mockImplementation(
      () => new Promise((resolve) => (answer = resolve)),
    );
    const props = { busy: false, onOpen: vi.fn() };
    const { rerender } = render(<FolderBrowser {...props} path="/home" />);
    await screen.findByText('notes.txt');
    fireEvent.click(trash('/home/notes.txt'));
    expect(trash('/home/projects')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await act(async () => answer(review));

    fireEvent.click(trash('/home/notes.txt'));
    rerender(<FolderBrowser {...props} path="/home/other" />);
    await act(async () => answer(review));
    expect(prepareCleanup).not.toHaveBeenCalled();
    expect(executeCleanup).not.toHaveBeenCalled();
  });
});
