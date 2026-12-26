import type { ArtifactAnalysis, VolumeStorage } from './workflow';

export type LastScan = {
  finishedMs: number;
  artifacts: number;
  logicalBytes: number;
  partial: boolean;
};

export type SavedWorkspace = {
  path: string;
  lastScan?: LastScan;
};

export type VolumeThreshold = {
  volume: string;
  minimumAvailableBytes: number;
};

export type Preferences = {
  workspaces: SavedWorkspace[];
  /** Never scanned. */
  exclusions: string[];
  /** Scanned, but never cleaned. */
  kept: string[];
  thresholds: VolumeThreshold[];
  /** Older activity is forgotten. */
  historyDays?: number;
};

export type PreferenceChange =
  | {
      type:
        | 'addWorkspace'
        | 'removeWorkspace'
        | 'addExclusion'
        | 'removeExclusion'
        | 'keep'
        | 'stopKeeping';
      path: string;
    }
  | ({ type: 'setThreshold' } & VolumeThreshold)
  | { type: 'clearThreshold'; volume: string }
  | { type: 'keepHistory'; days: number | null };

export type MountedVolume = VolumeStorage & { path: string };

export type ScanProgress = {
  phase: 'discovering' | 'measuring';
  directories: number;
  artifactsFound: number;
  artifactsMeasured: number;
  measuredBytes: number;
  current: string;
  elapsedMs: number;
  /** Artifacts measured since the previous update. */
  measured: ArtifactAnalysis[];
};

export type SkippedRoot = {
  path: string;
  reason: string;
  covered: boolean;
};

export type ScanCoverage = {
  roots: string[];
  skipped: SkippedRoot[];
  partial: boolean;
  cancelled: boolean;
  elapsedMs: number;
};

export const emptyPreferences: Preferences = {
  workspaces: [],
  exclusions: [],
  kept: [],
  thresholds: [],
};
