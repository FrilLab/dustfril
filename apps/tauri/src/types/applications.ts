export type InstalledApplication = {
  name: string;
  bundleIdentifier: string;
  version?: string;
  path: string;
  /** When it was last installed or updated, as far as its files tell. */
  lastModifiedMs?: number;
};

export type InstalledApplications = {
  /** False where applications cannot be listed, which is not an empty list. */
  supported: boolean;
  applications: InstalledApplication[];
  /** Bundles whose metadata could not be used. */
  unreadable: number;
  unreadableFolders: string[];
};

export type ApplicationSize = {
  path: string;
  logicalBytes: number;
  partial: boolean;
};
