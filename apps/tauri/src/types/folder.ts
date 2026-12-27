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
  /** Where a searched text is in the file. */
  line?: MatchedLine;
};

export type FolderSearchTarget = 'names' | 'contents';

export type FolderSearchQuery = {
  target: FolderSearchTarget;
  /** Spellings of one text. One of them has to match. */
  texts: string[];
};

/** The first line of a file that matches. */
export type MatchedLine = {
  number: number;
  /** The part of the line around the match. */
  text: string;
  /** How many lines of the file match. */
  count: number;
};

export type FolderMatch = { entry: FolderEntry; line?: MatchedLine };

/** What a search found, and what it did not look at. */
export type FolderSearch = {
  path: string;
  matches: FolderMatch[];
  /** There are more matches than are listed. */
  limited: boolean;
  unreadable: number;
  /** Files too large to be read as text. */
  large: number;
  inCloud: number;
  /** Folders the user excluded, or on another volume. */
  leftOut: number;
  cancelled: boolean;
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
