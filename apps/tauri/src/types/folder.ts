import type { StorageFootprint } from './workflow';

export type UnmeasuredReason =
  | 'excluded'
  | 'inCloud'
  | 'otherVolume'
  | 'noContent'
  | 'unavailable';

export type FolderEntry = {
  name: string;
  path: string;
  kind: 'directory' | 'file' | 'symbolicLink' | 'other';
  hidden: boolean;
  modifiedMs: number | null;
  /** Null for a folder, which has no size until it is measured. */
  sizeBytes: number | null;
  /** Why the entry has no size and will not get one. */
  unmeasured?: UnmeasuredReason;
};

export type FolderListing = {
  /** Null for a list of saved workspaces. */
  path: string | null;
  parent: string | null;
  entries: FolderEntry[];
  unreadable: number;
};

export type FolderMeasurement = {
  path: string;
  footprint: StorageFootprint;
};

export type FolderTotal = {
  footprint: StorageFootprint;
  cancelled: boolean;
};
