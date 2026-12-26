import type { LockfileCheck, RiskLevel, SecurityNotice, StorageFootprint } from './workflow';

export type EnvironmentCheck =
  | 'gitSettings'
  | 'gitHooks'
  | 'searchPath'
  | 'duplicatePrograms'
  | 'secrets'
  | 'credentialFiles';

/** One observation. It never holds a secret or the value of a setting. */
export type EnvironmentFinding = {
  check: EnvironmentCheck;
  riskLevel: RiskLevel;
  path: string;
  line?: number;
  subject: string;
  reason: string;
  advice: string;
  /** Programs with the same name that are not started. */
  others?: string[];
};

export type EnvironmentReport = {
  /** Highest risk first. */
  findings: EnvironmentFinding[];
  omitted: number;
  repositories: number;
  files: number;
  searchPath: string[];
  /** Places that were not checked. */
  notices: SecurityNotice[];
};

export type ProjectPackageManager = {
  name: string;
  lockfile: string | null;
  /** State in Git. Null when DustFril does not check this kind. */
  status: LockfileCheck['status'] | null;
};

export type ProjectReport = {
  path: string;
  footprint: StorageFootprint;
  artifacts: number;
  artifactBytes: number;
  recommendedBytes: number;
  dependencyBytes: number;
  lastModifiedMs: number | null;
  packageManagers: ProjectPackageManager[];
  supplyChainFindings: number;
  highestRisk: RiskLevel | null;
  partial: boolean;
};
