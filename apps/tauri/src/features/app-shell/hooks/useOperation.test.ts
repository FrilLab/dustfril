import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cancelOperation } from '../../../lib/tauri';
import { useOperation } from './useOperation';

vi.mock('../../../lib/tauri', () => ({ cancelOperation: vi.fn().mockResolvedValue(true) }));

describe('useOperation', () => {
  afterEach(() => vi.clearAllMocks());

  it('keeps the earlier result when a run is stopped', async () => {
    const { result } = renderHook(() => useOperation<string>());
    await act(async () => {
      expect(await result.current.run(async () => 'first')).toBe('success');
    });
    await act(async () => {
      expect(await result.current.run(() => Promise.reject('Operation cancelled'))).toBe('stopped');
    });
    expect(result.current.state).toMatchObject({ status: 'stopped', previous: 'first' });
  });

  it('stops only the running operation', async () => {
    const { result } = renderHook(() => useOperation<string>());
    act(() => result.current.stop());
    expect(cancelOperation).not.toHaveBeenCalled();

    let started = '';
    act(() => {
      void result.current.run((id) => {
        started = id;
        return new Promise(() => undefined);
      });
    });
    act(() => result.current.stop());
    expect(cancelOperation).toHaveBeenCalledWith(started);
    expect(result.current.stopping).toBe(true);
  });

  it('drops the late answer of a run for another folder', async () => {
    const { result } = renderHook(() => useOperation<string>());
    let answer: ((value: string) => void) | undefined;
    let outcome: Promise<string> | undefined;
    act(() => {
      outcome = result.current.run(() => new Promise((resolve) => (answer = resolve)));
    });
    act(() => result.current.invalidate());
    expect(cancelOperation).toHaveBeenCalledOnce();
    await act(async () => {
      answer?.('late');
      expect(await outcome).toBe('outdated');
    });
    expect(result.current.state).toMatchObject({ status: 'idle' });
  });
});
