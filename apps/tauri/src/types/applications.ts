export type InstalledApplication = {
  name: string;
  bundleIdentifier: string;
  version?: string;
  path: string;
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
