import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { cancelOperation, measureFolder } from '../../../lib/tauri';
import type { FolderTotal } from '../../../types/folder';
import { useFolderSize } from './useFolderSize';

vi.mock('../../../lib/tauri', () => ({
  cancelOperation: vi.fn().mockResolvedValue(true),
  measureFolder: vi.fn(),
}));

const total = (allocatedBytes: number, partial = false): FolderTotal => ({
  cancelled: false,
  footprint: {
    logicalBytes: 1,
    allocatedBytes,
    exclusiveBytes: null,
    externallyLinkedBytes: 0,
    files: 1,
    cloudPlaceholders: 0,
    mountsSkipped: 0,
    partial,
  },
});

type Props = { folder: string | null; active: boolean; automatic: boolean };
const render = (initialProps: Props) =>
  renderHook(
    ({ folder, ...options }: Props) => useFolderSize(folder, { ...options, explored: null }),
    { initialProps },
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(measureFolder).mockResolvedValue(total(70));
});

it('measures the open folder once and keeps the size across pages', async () => {
  const { result, rerender } = render({ folder: '/a', active: true, automatic: true });
  await waitFor(() =>
    expect(result.current.size).toEqual({ state: 'known', bytes: 70, atLeast: false }),
  );

  rerender({ folder: '/a', active: false, automatic: true });
  rerender({ folder: '/a', active: true, automatic: true });
  expect(measureFolder).toHaveBeenCalledOnce();

  act(() => result.current.clear());
  await waitFor(() => expect(result.current.size.state).toBe('known'));
  expect(measureFolder).toHaveBeenCalledTimes(2);
});

it('leaves a large folder alone and takes what another page measured', async () => {
  const { result } = render({ folder: '/home', active: true, automatic: false });
  expect(result.current.size).toEqual({ state: 'unknown' });
  expect(measureFolder).not.toHaveBeenCalled();

  act(() => result.current.keep('/home', total(90, true)));
  expect(result.current.size).toEqual({ state: 'known', bytes: 90, atLeast: true });

  act(() => result.current.clear());
  expect(result.current.size).toEqual({ state: 'unknown' });
  expect(measureFolder).not.toHaveBeenCalled();
});

it('stops when the page closes and never shows the size of another folder', async () => {
  vi.mocked(measureFolder).mockReturnValue(new Promise(() => undefined));
  const { result, rerender } = render({ folder: '/a', active: true, automatic: true });
  expect(result.current.size.state).toBe('measuring');
  const operation = vi.mocked(measureFolder).mock.calls[0][1];

  act(() => result.current.keep('/b', total(5)));
  expect(result.current.size.state).toBe('measuring');

  rerender({ folder: '/a', active: false, automatic: true });
  await waitFor(() => expect(cancelOperation).toHaveBeenCalledWith(operation));
  expect(result.current.size).toEqual({ state: 'unknown' });
});

it('says when it failed and takes a later result', async () => {
  vi.mocked(measureFolder).mockRejectedValueOnce('gone');
  const { result } = render({ folder: '/a', active: true, automatic: true });
  await waitFor(() => expect(result.current.size).toEqual({ state: 'failed' }));

  expect(measureFolder).toHaveBeenCalledOnce();
  act(() => result.current.keep('/a', total(8)));
  expect(result.current.size.state).toBe('known');
});

it('knows each saved folder, and forgets one that changed inside another', async () => {
  vi.mocked(measureFolder).mockImplementation(async (_folder, _id, onMeasured) => {
    onMeasured({ path: '/a', footprint: total(30).footprint });
    await Promise.resolve();
    onMeasured({ path: '/b', footprint: total(40).footprint });
    return total(70);
  });
  const { result, rerender } = render({ folder: null, active: true, automatic: true });
  expect(result.current.sizeOf('/b')).toEqual({ state: 'measuring' });
  await waitFor(() => expect(result.current.size.state).toBe('known'));
  expect(result.current.sizeOf('/a')).toEqual({ state: 'known', bytes: 30, atLeast: false });
  expect(result.current.sizeOf('/c')).toEqual({ state: 'unknown' });

  rerender({ folder: '/b/project', active: false, automatic: true });
  act(() => result.current.keep('/b/project', total(5)));
  expect(result.current.sizeOf('/b/project')).toMatchObject({ bytes: 5 });
  expect(result.current.sizeOf('/a')).toMatchObject({ bytes: 30 });
  expect(result.current.sizeOf('/b')).toEqual({ state: 'unknown' });

  act(() => result.current.clear());
  expect(result.current.sizeOf('/a')).toEqual({ state: 'unknown' });
});
