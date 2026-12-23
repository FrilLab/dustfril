import type { StorageFootprint } from './workflow';

export type InstalledPackage = {
  name: string;
  version: string;
  alias?: string;
  path: string;
  scope: 'direct' | 'transitive' | 'unknown';
  source?: string;
  inLockfile: boolean | null;
  footprint: StorageFootprint;
};

export type LockfileComparison =
  | {
      state: 'compared';
      detail: { kind: string; notInLockfile: number; notInstalled: number };
    }
  | { state: 'unavailable'; detail: string };

export type NodeInstallation = {
  project: string;
  path: string;
  lockfile: LockfileComparison;
  footprint: StorageFootprint;
  packageCount: number;
  externalLinks: number;
  packages: InstalledPackage[];
  omitted: number;
  omittedBytes: number;
  duplicates: Array<{ name: string; versions: string[]; copies: number; logicalBytes: number }>;
  unidentified: number;
  partial: boolean;
};

export type CachedCrate = {
  name: string;
  version: string;
  source: string;
  archiveBytes: number;
  unpackedBytes: number;
  reference: 'referenced' | 'notObserved' | 'unknown';
};

export type DependencyStorage = {
  installations: NodeInstallation[];
  crates: {
    path: string | null;
    crateCount: number;
    logicalBytes: number;
    lockfilesRead: number;
    notObservedBytes: number | null;
    crates: CachedCrate[];
    omitted: number;
    omittedBytes: number;
  };
  globals: Array<{
    manager: string;
    path: string;
    removeCommand: string;
    packages: InstalledPackage[];
  }>;
  warnings: string[];
  cancelled: boolean;
  elapsedMs: number;
};

export type AnalyzerPlan = {
  token: string;
  command: string[];
  directory: string;
  restricted: boolean;
  runsProjectCode: boolean;
  timeoutSeconds: number;
};

export type AnalyzerOption = {
  analyzer: 'knip' | 'cargoMachete';
  name: string;
  manualCommand: string;
  documentation: string;
  plan?: AnalyzerPlan;
};

export type AnalyzerReport = {
  analyzer: AnalyzerOption['analyzer'];
  command: string[];
  findings: Array<{ package: string; manifest: string; table: string }>;
  warnings: string[];
  elapsedMs: number;
};
