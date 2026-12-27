import type { ExplorerLabel } from './explorer';
import type { Ecosystem, StorageFootprint } from './workflow';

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
  label?: ExplorerLabel;
  /** What the project next to generated output is built with. */
  ecosystem?: Ecosystem;
};

/** An entry found somewhere inside the open folder. */
export type FoundEntry = FolderEntry & {
  /** Folders between the open folder and the entry. Empty for a direct child. */
  location: string;
  /** Files inside a folder. Null for a file. */
  files: number | null;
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

/** What opening a file would do. */
export type FileOpener = {
  /** Null when the desktop does not tell. */
  application: string | null;
  /** Opening could run the file, so it is shown in its folder instead. */
  runs: boolean;
};
