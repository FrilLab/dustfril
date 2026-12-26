import type { ScanCoverage } from './workspaces';

export type Ecosystem =
  | 'Rust'
  | 'Node'
  | 'Java'
  | 'CMake'
  | 'DotNet'
  | 'Python'
  | 'Swift'
  | 'Dart'
  | 'Flutter'
  | 'Kotlin'
  | 'Php'
  | 'Elixir'
  | 'Zig'
  | 'Go'
  | 'Ruby';
export type Recommendation = 'Keep' | 'NeedsReview' | 'SafeToClean';
export type DeleteMode = 'Trash' | 'Permanent';
export type RiskLevel = 'Low' | 'Medium' | 'High' | 'Critical' | 'None';
export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun' | 'unknown';
export type ScriptType =
  | 'preinstall'
  | 'install'
  | 'postinstall'
  | 'prepare'
  | 'prepublish'
  | 'prepublishOnly';

export type Artifact = {
  path: string;
  ecosystem: Ecosystem;
  project: ProjectIdentity;
};

export type ProjectIdentity = {
  root: string;
  displayName: string;
  ecosystem: Ecosystem;
  technology?: ProjectTechnology;
};

export type ProjectTechnology = {
  languages: string[];
  runtime: string | null;
  buildSystem: string | null;
  displayLabel: string;
  evidence: TechnologyEvidence[];
};

export type TechnologyEvidence = {
  path: string;
  detail: string;
};

export type ArtifactSnapshotStatus = 'baselineCreated' | 'compared' | 'comparisonUnavailable';
export type ArtifactChangeKind =
  | 'new'
  | 'removed'
  | 'sizeIncreased'
  | 'sizeDecreased'
  | 'unchanged';

export type ArtifactSizeChange = {
  path: string;
  ecosystem: Ecosystem;
  kind: ArtifactChangeKind;
  previousSizeBytes: number | null;
  currentSizeBytes: number | null;
  deltaBytes: number;
};

export type ArtifactSnapshot = {
  workspaceId: string;
  timestamp: string;
  artifacts: Array<{
    path: string;
    ecosystem: Ecosystem;
    sizeBytes: number;
    lastModifiedMs: number | null;
    ageDays: number | null;
  }>;
};

export type ArtifactSnapshotResult = {
  status: ArtifactSnapshotStatus;
  snapshot: ArtifactSnapshot;
  previousSnapshot: ArtifactSnapshot | null;
  changes: ArtifactSizeChange[];
};

export type ArtifactSnapshotHistory = {
  entries: ArtifactSnapshotResult[];
  retainedSnapshotCount: number;
  retentionLimit: number;
};

/** Independent measurements. They must never be added together. */
export type StorageFootprint = {
  logicalBytes: number;
  allocatedBytes: number | null;
  exclusiveBytes: number | null;
  externallyLinkedBytes: number;
  files: number;
  cloudPlaceholders: number;
  mountsSkipped: number;
  partial: boolean;
};

export type ArtifactAnalysis = {
  path: string;
  ecosystem: Ecosystem;
  project: ProjectIdentity;
  sizeBytes: number;
  lastModifiedMs: number | null;
  ageDays: number | null;
  recommendation: Recommendation;
  footprint?: StorageFootprint;
  /** Defensible reclaim estimate; null when it is unknown. */
  reclaimableBytes?: number | null;
};

export type AnalysisResponse = {
  artifacts: ArtifactAnalysis[];
  totalSizeBytes: number;
  historyWarning?: string;
};

export type WorkspaceAnalysisResponse = {
  analysis: AnalysisResponse;
  cleanupPlan: CleanupPlanResponse;
  storageSummary: StorageSummary;
  coverage?: ScanCoverage;
  artifactSnapshot?: ArtifactSnapshotResult;
  artifactSnapshotWarning?: string;
};

export type VolumeStorage = {
  totalBytes: number;
  usedBytes: number;
  availableBytes: number;
};

export type StorageSummary =
  | {
      status: 'available';
      totalBytes: number;
      usedBytes: number;
      availableBytes: number;
      detectedDevelopmentBytes: number;
      detectedSharePercent: number | null;
      partial: boolean;
      warnings: string[];
      recommendedBytes: number;
      scopePath: string;
      categories: Ecosystem[];
    }
  | {
      status: 'unavailable';
      reason: string;
    };

export type CleanupCandidate = {
  /** Opaque identity within the review. */
  id: string;
  path: string;
  ecosystem: Ecosystem;
  project: ProjectIdentity;
  sizeBytes: number;
  ageDays: number | null;
  recommendation: Recommendation;
  selectedByDefault: boolean;
  /** Why the item cannot be cleaned, when it cannot. */
  blocked?: string;
  /** Selecting many items at once leaves it out. */
  individualOnly?: boolean;
  /** What removing it should free. Missing or `null` when that is unknown. */
  reclaimableBytes?: number | null;
  /** Something in it could not be measured. */
  partial?: boolean;
};

export type CleanupPlanResponse = {
  reviewId: string;
  candidates: CleanupCandidate[];
  reclaimableSizeBytes: number;
};

export type CleanupFailure = {
  path: string;
  reason: string;
};

/** What to do when an item cannot simply return to its old place. */
export type PutBackChoice = 'oldPlace' | 'keepBoth' | 'createFolder';

/** How an attempt to put an item back ended. Nothing is ever replaced. */
export type PutBackOutcome = {
  status: 'restored' | 'occupied' | 'folderMissing';
  /** Where the item is now, the occupied place, or the missing folder. */
  path: string;
};

export type CleanupItemStatus =
  | 'movedToTrash'
  | 'removed'
  | 'partiallyRemoved'
  | 'coveredByParent'
  | 'missing'
  | 'changed'
  | 'blocked'
  | 'cancelled'
  | 'failed';

export type CleanupItemOutcome = {
  path: string;
  status: CleanupItemStatus;
  plannedBytes: number;
  reason?: string;
  trashPath?: string;
  canPutBack?: boolean;
};

export type VolumeObservation = {
  path: string;
  availableBeforeBytes: number;
  availableAfterBytes: number;
};

export type CleanupResultResponse = {
  deletedPaths: string[];
  failedPaths: CleanupFailure[];
  /** Permanently removed bytes. Zero for Trash operations. */
  freedSizeBytes: number;
  /** Bytes moved to the Trash, which still occupy the volume. */
  trashedSizeBytes?: number;
  items?: CleanupItemOutcome[];
  volumes?: VolumeObservation[];
  cancelled?: boolean;
  historyWarning?: string;
  /** The activity record, from which items can be put back. */
  historyId?: string;
};

export type LifecycleScript = {
  package: string;
  manifestPath: string;
  packageManager: PackageManager;
  scriptType: ScriptType;
  command: string;
  riskLevel: RiskLevel;
  version?: string;
  context?: ScriptContext;
};

export type ExecutionCondition =
  | 'dependencyInstall'
  | 'projectInstall'
  | 'gitInstall'
  | 'publish'
  | 'packageUse'
  | 'dependencyResolution';

export type ScriptContext = {
  condition: ExecutionCondition;
  inNodeModules: boolean;
};

export type ThreatImpact =
  | 'remoteCodeExecution'
  | 'fileDeletion'
  | 'permissionChange'
  | 'supplyChainCompromise'
  | 'unverifiedSource'
  | 'unreviewedDependencyChange';

export type RecommendedAction =
  | 'ignoreScripts'
  | 'inspectScript'
  | 'reviewLockfileDiff'
  | 'verifySafeVersion'
  | 'rotateCredentials'
  | 'pinSource'
  | 'commitLockfile';

export type SecurityGuidance = {
  impact: ThreatImpact;
  condition: ExecutionCondition;
  actions: RecommendedAction[];
  /** No affected versions means that every version is affected. */
  incident?: {
    affectedVersions: string[];
    summary: string;
    exposure?: 'affected' | 'notAffected' | 'versionUnknown';
    /** Date of Core's offline list. */
    checkedUntil?: string;
  };
};

export type SecurityFinding = {
  path: string;
  rule: string;
  package: string | null;
  riskLevel: RiskLevel;
  evidence: string | null;
  reason: string;
  version?: string;
  guidance?: SecurityGuidance;
};

export type SecurityWarning = {
  package: string;
  scriptType: string;
  command: string;
  riskLevel: RiskLevel;
  reason: string;
};

export type LockfileCheck = {
  path: string;
  kind: 'PackageLockJson' | 'PnpmLockYaml' | 'BunLock' | 'CargoLock';
  status: 'Missing' | 'Modified' | 'Untracked' | 'Clean';
};

export type SecurityNotice = {
  path: string;
  kind: 'unreadable' | 'unsupportedLockfile' | 'missingLockfile';
  reason: string;
};

export type SecurityScanResponse = {
  findings: SecurityFinding[];
  lifecycleScripts: LifecycleScript[];
  lifecycleWarnings: SecurityWarning[];
  lockfiles: LockfileCheck[];
  manifests: string[];
  /** Inputs that were not inspected. Any entry makes the result partial. */
  notices?: SecurityNotice[];
  historyWarning?: string;
};

export type IntegrityScanOptions = {
  tools: string[];
};

export type IntegrityStatus =
  | 'newBaseline'
  | 'unchanged'
  | 'contentChanged'
  | 'resolvedPathChanged'
  | 'missing'
  | 'inspectionFailed';

export type IntegrityFailureKind =
  | 'invalidToolName'
  | 'notFound'
  | 'nonRegularFile'
  | 'nonExecutable'
  | 'unreadable'
  | 'brokenSymlink'
  | 'symlinkLoop'
  | 'hashFailed';

export type IntegrityFailure = {
  kind: IntegrityFailureKind;
  message: string;
};

export type ExecutableObservation = {
  requestedTool: string;
  resolvedPath: string;
  canonicalPath: string;
  symlinkTarget?: string;
  sizeBytes: number;
  sha256: string;
  observedAt: string;
  versionMetadata?: string;
};

export type SignatureStatus = 'valid' | 'unsigned' | 'invalid' | 'unsupported' | 'inspectionFailed';
export type SignaturePlatform = 'macos' | 'windows' | 'linux' | 'other';
export type SignatureFailureKind =
  | 'platformUnsupported'
  | 'verifierUnavailable'
  | 'verifierFailed'
  | 'targetMissing'
  | 'targetUnreadable'
  | 'targetNonRegularFile'
  | 'targetChangedDuringVerification';

export type SignatureFailure = {
  kind: SignatureFailureKind;
  message: string;
};

export type SignatureReport = {
  platform: SignaturePlatform;
  status: SignatureStatus;
  signer?: string;
  teamIdentifier?: string;
  verificationMessage?: string;
  verificationCode?: number;
  failure?: SignatureFailure;
};

export type IntegrityCheck = {
  requestedTool: string;
  status: IntegrityStatus;
  observation?: ExecutableObservation;
  previousObservation?: ExecutableObservation;
  failure?: IntegrityFailure;
  signature?: SignatureReport;
};

export type IntegrityScanResponse = {
  checks: IntegrityCheck[];
};

export type DependencyReportStatus = 'complete' | 'missingLockfile' | 'unsupported';
export type DependencyMetricStatus = 'available' | 'unknown' | 'unsupported';
export type DependencyLockfileStatus = 'parsed' | 'missing' | 'unsupported';
export type DependencyScope = 'direct' | 'transitive' | 'unknown';
export type DependencyBaselineStatus = 'baselineCreated' | 'compared' | 'unavailable';
export type DependencyChangeKind = 'added' | 'removed' | 'versionChanged' | 'sourceChanged';

export type DependencyMetric = {
  value: number | null;
  status: DependencyMetricStatus;
  reason: string | null;
};

export type DependencyLockfile = {
  path: string;
  kind: 'PackageLockJson' | 'PnpmLockYaml' | 'BunLock' | 'CargoLock' | null;
  format: string | null;
  status: DependencyLockfileStatus;
  reason: string | null;
};

export type DuplicateDependency = {
  name: string;
  versions: string[];
};

export type DependencyEntry = {
  ecosystem: Ecosystem;
  name: string;
  version: string;
  source: string | null;
  scope: DependencyScope;
};

export type DependencyReport = {
  ecosystem: Ecosystem;
  status: DependencyReportStatus;
  manifest: string;
  manifestFormat: string | null;
  lockfile: DependencyLockfile | null;
  directDependencyCounts: Record<string, number>;
  directDependencyTotal: number;
  resolvedDependencyCount: DependencyMetric;
  transitiveDependencyCount: DependencyMetric;
  duplicateVersions: DuplicateDependency[];
  resolvedDependencies: DependencyEntry[];
  warnings: string[];
};

export type DependencyChange = {
  kind: DependencyChangeKind;
  previous: DependencyEntry | null;
  current: DependencyEntry | null;
};

export type DependencyDiff = {
  workspaceId: string;
  baselineStatus: DependencyBaselineStatus;
  added: DependencyChange[];
  removed: DependencyChange[];
  versionChanges: DependencyChange[];
  sourceChanges: DependencyChange[];
  warnings: string[];
};

export type DependencyInventoryResponse = {
  inventoryFingerprint: string;
  workspacePath: string;
  reports: DependencyReport[];
  diff: DependencyDiff | null;
};

export type WorkflowAnalysisStatus = 'analyzed';
export type WorkflowFindingCategory =
  | 'suspiciousCommand'
  | 'tokenPermissions'
  | 'secretExposure'
  | 'unpinnedAction'
  | 'untrustedCode';
export type WorkflowExposureSink = 'stdout' | 'networkRequest';

export type WorkflowJobSummary = {
  id: string;
  name?: string;
  stepCount: number;
};

export type WorkflowSummary = {
  path: string;
  name?: string;
  analysisStatus: WorkflowAnalysisStatus;
  jobs: WorkflowJobSummary[];
};

export type WorkflowFinding = {
  workflowPath: string;
  jobId?: string;
  stepIndex?: number;
  stepName?: string;
  ruleId: string;
  category: WorkflowFindingCategory;
  riskLevel: RiskLevel;
  evidence?: string;
  reason: string;
  secretReference?: string;
  exposureSink?: WorkflowExposureSink;
};

export type WorkflowScanNotice = {
  workflowPath: string;
  jobId?: string;
  reason: string;
};

export type WorkflowScanResponse = {
  workflows: WorkflowSummary[];
  findings: WorkflowFinding[];
  notices: WorkflowScanNotice[];
};

export type ActivityKind = 'Scan' | 'Cleanup' | 'Security';

export type ActivityFailure = {
  path: string;
  reason?: string;
};

export type CleanupActivityItem = {
  path: string;
  status: 'succeeded' | 'failed';
  project?: string;
  projectRoot?: string;
  ecosystem?: Ecosystem;
  size?: number;
  reason?: string;
  canPutBack?: boolean;
  /** The item is at its old place again. */
  putBack?: boolean;
};

export type ScanAccessFailure = {
  path: string;
  reason: string;
};

export type ScanAccessSummary = {
  root: string;
  directoriesVisited: number;
  filesInspected: number;
  metadataFilesInspected: number;
  artifactCandidates: number;
  symlinksSkipped: number;
  failures: number;
  failureSamples: ScanAccessFailure[];
};

export type ActivityDetails = {
  path?: string;
  target?: string;
  artifacts?: number;
  size?: number;
  accessSummary?: ScanAccessSummary;
  mode?: 'trash' | 'permanent';
  deleted?: string[];
  failed?: ActivityFailure[];
  /** Permanently removed bytes. Older Trash records stored moved bytes here. */
  freed?: number;
  trashed?: number;
  volumes?: VolumeObservation[];
  /** All processed items, of which `items` lists the first ones. */
  itemCount?: number;
  items?: CleanupActivityItem[];
  ecosystems?: Ecosystem[];
  findingCount?: number;
  highestRisk?: RiskLevel;
  findings?: SecurityActivityFinding[];
  manifests?: number;
  lockfiles?: number;
  reason?: string;
  [key: string]: unknown;
};

export type SecurityActivityFinding = {
  rule: string;
  risk: RiskLevel;
  source: string;
  package?: string | null;
  reason: string;
};

export type ActivityResult = {
  success: boolean;
  details: ActivityDetails;
};

export type ActivityRecord = {
  id: string;
  timestampMs: number;
  kind: ActivityKind;
  result: ActivityResult;
};

export type RunOptions = {
  root: string;
  /** Several roots to scan together. Takes precedence over `root`. */
  roots?: string[];
  ecosystems: Ecosystem[];
  recordHistory?: boolean;
  cleanupAgeDays?: number;
  recordArtifactSnapshot?: boolean;
};

export type DependencyBaselineAcceptOptions = {
  root: string;
  ecosystems: Ecosystem[];
  expectedInventoryFingerprint: string;
};

export const ecosystems: Ecosystem[] = [
  'Rust',
  'Node',
  'Java',
  'CMake',
  'DotNet',
  'Python',
  'Swift',
  'Dart',
  'Flutter',
  'Kotlin',
  'Php',
  'Elixir',
  'Zig',
  'Go',
  'Ruby',
];
export const deleteModes: DeleteMode[] = ['Trash', 'Permanent'];
export const cleanupAgeOptions = [7, 14, 30, 60, 90] as const;
export const defaultCleanupAgeDays = cleanupAgeOptions[2];
