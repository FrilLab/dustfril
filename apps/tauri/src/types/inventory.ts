import type { ExplorerLabel } from './explorer';
import type { StorageFootprint } from './workflow';

/** Shown to the user and never run by DustFril. */
export type NativeCommand = { command: string; effect: string };

export type DockerKind = 'image' | 'container' | 'volume' | 'buildCache';

export type DockerReport = {
  contexts: Array<{ name: string; current: boolean; local: boolean }>;
  usage: {
    context: string;
    totals: Array<{
      kind: DockerKind;
      count: number;
      active: number;
      bytes: number | null;
      reclaimableBytes: number | null;
    }>;
    items: Array<{
      kind: DockerKind;
      name: string;
      bytes: number | null;
      sharedBytes: number | null;
      inUse: boolean;
      detail: string;
    }>;
    omitted: number;
  } | null;
  problem: string | null;
  disks: Array<{ name: string; path: string; footprint: StorageFootprint }>;
  commands: NativeCommand[];
};

export type ToolStores = {
  stores: Array<{
    tool: string;
    path: string;
    footprint: StorageFootprint;
    items: Array<{
      name: string;
      path: string;
      bytes: number;
      sharedBytes: number | null;
      modifiedMs: number | null;
      detail: string;
      remove: NativeCommand;
    }>;
    impact: string;
    documentation: string;
    notes: string[];
  }>;
  notFound: string[];
  cancelled: boolean;
};

export type OldFiles = {
  repositories: Array<{
    path: string;
    worktreeOf: string | null;
    branch: string | null;
    footprint: StorageFootprint | null;
    lastActivityMs: number | null;
    concerns: string[];
    remove: NativeCommand | null;
  }>;
  archives: Array<{
    path: string;
    kind: ExplorerLabel;
    bytes: number;
    modifiedMs: number | null;
  }>;
  archivesOmitted: number;
  warnings: string[];
  cancelled: boolean;
};
