import { describe, expect, it } from 'vitest';
import type { StorageFootprint } from '../types/workflow';
import { differentDiskSize, formatSignedBytes } from './format';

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
  const MIB = 1024 ** 2;

  it('reports disk use only when it is known and clearly different', () => {
    expect(differentDiskSize(18 * 1024, footprint(70 * MIB))).toBe('70 MB');
    expect(differentDiskSize(500 * MIB, footprint(2 * MIB))).toBe('2.0 MB');
    expect(differentDiskSize(500 * MIB, footprint(510 * MIB))).toBeNull();
    expect(differentDiskSize(10, footprint(4096))).toBeNull();
    expect(differentDiskSize(18 * 1024, footprint(null))).toBeNull();
    expect(differentDiskSize(18 * 1024)).toBeNull();
  });
});
