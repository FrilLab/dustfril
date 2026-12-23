import { describe, expect, it } from 'vitest';
import { emptyPreferences } from '../types/workspaces';
import { coverageNotice, keptBy, lowVolumes } from './workspaces';

const coverage = {
  roots: ['/a'],
  skipped: [],
  partial: false,
  cancelled: false,
  elapsedMs: 1,
};

describe('workspace scope', () => {
  it('protects a kept folder, its contents, and its parents, but not lookalikes', () => {
    const kept = ['/work/app'];
    expect(keptBy('/work/app', kept)).toBe('/work/app');
    expect(keptBy('/work/app/target', kept)).toBe('/work/app');
    expect(keptBy('/work', kept)).toBe('/work/app');
    expect(keptBy('/work/app-two/target', kept)).toBeNull();
  });

  it('warns only for volumes with a threshold', () => {
    const volume = { path: '/', totalBytes: 100, usedBytes: 95, availableBytes: 5 };
    expect(lowVolumes([volume], emptyPreferences)).toEqual([]);
    expect(
      lowVolumes([volume], {
        ...emptyPreferences,
        thresholds: [{ volume: '/', minimumAvailableBytes: 10 }],
      }),
    ).toEqual([volume]);
  });

  it('explains stopped, partial, and missing scopes', () => {
    expect(coverageNotice(coverage)).toBeNull();
    expect(
      coverageNotice({
        ...coverage,
        skipped: [{ path: '/a/b', reason: 'already included', covered: true }],
      }),
    ).toBeNull();
    expect(coverageNotice({ ...coverage, cancelled: true, partial: true })).toMatch(/stopped/);
    expect(coverageNotice({ ...coverage, partial: true })).toMatch(/minimums/);
    expect(
      coverageNotice({
        ...coverage,
        partial: true,
        skipped: [{ path: '/disk', reason: 'not found', covered: false }],
      }),
    ).toBe('/disk was not scanned: not found');
  });
});
