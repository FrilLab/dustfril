import { describe, expect, it } from 'vitest';
import {
  categoryConfig,
  categoryConfigs,
  historySubViews,
  securitySubViews,
} from './categories';

describe('desktop module navigation', () => {
  it('declares the eight primary desktop destinations without duplicates', () => {
    expect(categoryConfigs.map((config) => config.title)).toEqual([
      'Overview',
      'Workspace',
      'Explorer',
      'Dependencies',
      'Cleanup',
      'Security',
      'History',
      'Settings',
    ]);
    expect(new Set(categoryConfigs.map((config) => config.key)).size).toBe(
      categoryConfigs.length,
    );
  });

  it('preserves Security and History sub-workflows in structured sub-views', () => {
    expect(securitySubViews.map((tab) => tab.label)).toEqual([
      'Supply Chain',
      'GitHub Actions',
      'Developer Environment',
      'Executable Integrity',
    ]);
    expect(historySubViews.map((tab) => tab.label)).toEqual([
      'Activity',
      'Artifact History',
    ]);
    expect(categoryConfig('workspace')?.title).toBe('Workspace');
    expect(categoryConfig('caches')?.title).toBe('Cleanup');
  });
});
