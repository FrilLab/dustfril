import { describe, expect, it, vi } from 'vitest';
import type { StorageFootprint } from '../types/workflow';
import { translatorFor } from '../i18n/language';
import { differentDiskSize, formatBytes, formatDate, formatDay, formatSignedBytes } from './format';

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

describe('dates', () => {
  const noon = new Date(2026, 0, 5, 12).getTime();

  it('use the language of the window, not of the system', () => {
    expect(formatDate(noon, translatorFor('ko'))).toContain('오후');
    expect(formatDate(noon, translatorFor('en'))).toContain('PM');
    expect(formatDay(noon, translatorFor('ko'))).toBe('2026년 1월 5일');
    expect(formatDay(noon, translatorFor('ja'))).toBe('2026年1月5日');
  });

  it('keep the format of the region when the system has one for the language', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['ko-KR', 'en-GB']);
    expect(formatDay(noon, translatorFor('en'))).toBe('5 Jan 2026');
    vi.restoreAllMocks();
  });

  it('say so when a time is unknown', () => {
    expect(formatDate(null, translatorFor('ko'))).toBe('알 수 없음');
  });
});
