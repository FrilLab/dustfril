import { describe, expect, it } from 'vitest';
import {
  categoryConfig,
  categoryConfigs,
  cleanupSubViews,
  dependencySubViews,
  historySubViews,
  reportSubViews,
  securitySubViews,
} from './categories';

describe('desktop module navigation', () => {
  it('declares the six primary desktop destinations without duplicates', () => {
    expect(categoryConfigs.map((config) => config.title)).toEqual([
      'Overview',
      'Workspace',
      'Cleanup',
      'Security',
      'History',
      'Settings',
    ]);
    expect(new Set(categoryConfigs.map((config) => config.key)).size).toBe(
      categoryConfigs.length,
    );
  });

  it('keeps what the computer shares apart from what the open folder holds', () => {
    expect(cleanupSubViews.map((tab) => tab.label)).toEqual([
      'Caches',
      'Leftovers',
      'Related Files',
      'Disk Usage',
    ]);
    expect(reportSubViews.map((tab) => tab.label)).toEqual([
      'Docker',
      'Models & Browsers',
      'Old Files',
    ]);
    expect(dependencySubViews.map((tab) => tab.label)).toEqual([
      'Installed Size',
      'Project Caches',
      'Possibly Unused',
      'Inventory',
    ]);
  });

  it('preserves Security and History sub-workflows in structured sub-views', () => {
    expect(securitySubViews.map((tab) => tab.label)).toEqual([
      'Supply Chain',
      'Known Vulnerabilities',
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
