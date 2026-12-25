import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelOperation, listFolder, measureFolder } from '../../../lib/tauri';
import type { FolderEntry, FolderMeasurement, FolderTotal } from '../../../types/folder';
import type { StorageFootprint } from '../../../types/workflow';
import { FolderBrowser } from './FolderBrowser';

vi.mock('../../../lib/tauri', () => ({
  listFolder: vi.fn(),
  measureFolder: vi.fn(),
  cancelOperation: vi.fn(),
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
  ({ logicalBytes, partial }) as StorageFootprint;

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
  });

  it('hands a file or folder over to the review of related files', async () => {
    const onReviewRelated = vi.fn();
    const props = { path: '/home', onOpen: vi.fn(), onReviewRelated };
    const { rerender } = render(<FolderBrowser {...props} busy={false} />);
    await screen.findByText('projects/');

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

    expect(await screen.findByText('.cache/')).toBeInTheDocument();
    expect(within(row('.cache/')).getByText('Hidden')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show hidden items' }));
    expect(screen.queryByText('.cache/')).not.toBeInTheDocument();
    expect(screen.getByText('projects/')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox', { name: 'Filter by name' }), {
      target: { value: 'NOTES' },
    });
    expect(rowNames()).toEqual(['notes.txt']);
  });

  it('never shows an unmeasured folder as zero and fills sizes in as they arrive', async () => {
    render(<FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />);

    expect(await screen.findByText('projects/')).toBeInTheDocument();
    expect(within(row('projects/')).getByText('Measuring…')).toBeInTheDocument();
    expect(within(row('notes.txt')).getByText('2.0 KB')).toBeInTheDocument();
    expect(within(row('empty.txt')).getByText('0 B')).toBeInTheDocument();
    expect(rowNames()).toEqual(['notes.txt', 'empty.txt', '.cache/', 'projects/']);

    act(() => report({ path: '/home/projects', footprint: footprint(4096) }));
    await waitFor(() => expect(within(row('projects/')).getByText('4.1 KB')).toBeInTheDocument());
    expect(within(row('.cache/')).getByText('Measuring…')).toBeInTheDocument();
    expect(rowNames()[0]).toBe('projects/');

    act(() => report({ path: '/home/.cache', footprint: footprint(0, true) }));
    await act(async () => finish({ cancelled: false, footprint: footprint(6144, true) }));
    expect(within(row('.cache/')).getByText('Unavailable')).toBeInTheDocument();
    expect(screen.getByText(/6\.1 KB or more in total/)).toBeInTheDocument();
  });

  it('opens folders and the parent through the path bar', async () => {
    const onOpen = vi.fn().mockResolvedValue(undefined);
    render(<FolderBrowser path="/home" busy={false} onOpen={onOpen} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Open projects' }));
    expect(onOpen).toHaveBeenLastCalledWith('/home/projects');
    fireEvent.click(screen.getByRole('button', { name: /Parent folder/ }));
    expect(onOpen).toHaveBeenLastCalledWith('/');
    expect(screen.queryByRole('button', { name: 'Open notes.txt' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();

    onOpen.mockRejectedValueOnce('Path does not exist');
    fireEvent.click(screen.getByRole('button', { name: 'Open projects' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Path does not exist');
  });

  it('cancels the measurement on Stop, on another folder, and on leaving', async () => {
    const { rerender, unmount } = render(
      <FolderBrowser path="/home" busy={false} onOpen={vi.fn()} />,
    );
    const operation = (call: number) => vi.mocked(measureFolder).mock.calls[call][1];

    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    expect(cancelOperation).toHaveBeenLastCalledWith(operation(0));
    await act(async () => finish({ cancelled: true, footprint: footprint(0, true) }));
    expect(within(row('projects/')).getByText('Not measured')).toBeInTheDocument();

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
    expect(screen.queryByRole('button', { name: /Parent folder/ })).not.toBeInTheDocument();
  });
});
