import { describe, expect, it } from 'vitest';
import type { StorageFootprint } from '../types/workflow';
import { differentDiskSize, formatBytes, formatSignedBytes } from './format';

describe('formatBytes', () => {
  it('uses the decimal units of Finder', () => {
    expect(
      [0, 999, 1000, 1_500_000, 1_000_000_000, 1024 ** 3, 25_000_000_000, 1e12].map(formatBytes),
    ).toEqual(['0 B', '999 B', '1.0 KB', '1.5 MB', '1.0 GB', '1.1 GB', '25 GB', '1.0 TB']);
  });
});

describe('formatSignedBytes', () => {
  it('formats positive, negative, and zero raw byte deltas', () => {
    expect(formatSignedBytes(2048)).toBe('+2,048 bytes');
    expect(formatSignedBytes(-4096)).toBe('-4,096 bytes');
    expect(formatSignedBytes(0)).toBe('0 bytes');
  });
});

describe('differentDiskSize', () => {
  const footprint = (allocatedBytes: number | null): StorageFootprint => ({
    logicalBytes: 0,
    allocatedBytes,
    exclusiveBytes: null,
    externallyLinkedBytes: 0,
    files: 1,
    cloudPlaceholders: 0,
    mountsSkipped: 0,
    partial: false,
  });
  const MB = 1000 ** 2;

  it('reports disk use only when it is known and clearly different', () => {
    expect(differentDiskSize(18 * 1024, footprint(70 * MB))).toBe('70 MB');
    expect(differentDiskSize(500 * MB, footprint(2 * MB))).toBe('2.0 MB');
    expect(differentDiskSize(500 * MB, footprint(510 * MB))).toBeNull();
    expect(differentDiskSize(10, footprint(4096))).toBeNull();
    expect(differentDiskSize(18 * 1024, footprint(null))).toBeNull();
    expect(differentDiskSize(18 * 1024)).toBeNull();
  });
});
