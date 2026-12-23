import { describe, expect, it } from 'vitest';
import { cleanupBytes, observedVolumeChange } from './activity';

describe('cleanup accounting', () => {
  it('keeps Trash moves separate from permanently removed bytes', () => {
    expect(cleanupBytes({ mode: 'trash', freed: 0, trashed: 42 })).toBe(42);
    expect(cleanupBytes({ mode: 'permanent', freed: 7, trashed: 0 })).toBe(7);
  });

  it('reads older Trash records that stored moved bytes as freed', () => {
    expect(cleanupBytes({ mode: 'trash', freed: 10 })).toBe(10);
  });

  it('reports an observed change only when capacity was recorded', () => {
    expect(observedVolumeChange(undefined)).toBeNull();
    expect(observedVolumeChange([])).toBeNull();
    expect(
      observedVolumeChange([
        { path: '/a', availableBeforeBytes: 10, availableAfterBytes: 7 },
        { path: '/b', availableBeforeBytes: 1, availableAfterBytes: 5 },
      ]),
    ).toBe(1);
  });
});
