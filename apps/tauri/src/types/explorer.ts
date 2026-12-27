import type { Ecosystem } from './workflow';

export type ExplorerLabel =
  | 'projectArtifact'
  | 'cargoProfile'
  | 'cargoIncremental'
  | 'gitData'
  | 'installer'
  | 'archive';

export type ExplorerEntry = {
  name: string;
  path: string;
  kind: 'directory' | 'package' | 'file';
  logicalBytes: number;
  allocatedBytes: number | null;
  files: number;
  modifiedMs: number | null;
  label?: ExplorerLabel;
  /** What the project next to generated output is built with. */
  ecosystem?: Ecosystem;
  canOpen: boolean;
};

export type Exploration = {
  id: string;
  root: ExplorerEntry;
  gaps: {
    unreadable: number;
    unreadableSamples: string[];
    otherVolumes: number;
    inCloud: number;
    excluded: number;
  };
  cancelled: boolean;
  elapsedMs: number;
};

export type ExplorerListing = {
  folder: ExplorerEntry;
  entries: ExplorerEntry[];
  omitted: number;
  omittedBytes: number;
};

export type ExplorerFilter = 'all' | 'files' | 'folders' | 'installers' | 'artifacts';

export type ExplorerQuery = {
  filter: ExplorerFilter;
  text: string;
  minimumBytes: number;
  unchangedForDays: number | null;
};

export type ExplorerProgress = {
  files: number;
  logicalBytes: number;
  current: string;
  elapsedMs: number;
};
