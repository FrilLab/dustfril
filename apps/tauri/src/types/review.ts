import type { DeleteMode, StorageFootprint } from './workflow';

export type CandidateCategory =
  | 'primary'
  | 'generatedArtifact'
  | 'cache'
  | 'configuration'
  | 'applicationSupport'
  | 'developerState'
  | 'dustFrilState'
  | 'userData'
  | 'leftover';

export type Confidence = 'low' | 'medium' | 'high';

/** What the user notices after an item is gone, beyond a slower start. */
export type Consequence =
  | 'signsOut'
  | 'losesContent'
  | 'resetsSettings'
  | 'stopsBackgroundWork';

/** Whether a leftover of an application can be removed. */
export type Verdict = 'safe' | 'checkFirst' | 'unknown' | 'keep';

export type LeftoverKind =
  | 'emptyFolder'
  | 'brokenLink'
  | 'missingProgram'
  | 'cache'
  | 'log'
  | 'savedState'
  | 'cookies'
  | 'webData'
  | 'settings'
  | 'support'
  | 'container';

export type Judgement = {
  kind: LeftoverKind;
  verdict: Verdict;
  reason: string;
  /** Suggested words for a web search, without paths or the user name. */
  searchWords?: string;
};

/** An entry of the offline dictionary that fits an item. */
export type Explanation = {
  name: string;
  maker: string;
  what: string;
  usedFor: string;
  afterRemoval: string;
  howToRemove: string;
  source: string;
  checked: string;
  /** Only a name matches, so the item could be something else. */
  nameOnly: boolean;
};

export type Evidence = {
  kind: string;
  detail: string;
};

/** One item Core offers for review. The id is meaningless outside its review. */
export type ReviewCandidate = {
  id: string;
  provider: string;
  name: string;
  path: string;
  owner: string;
  targetType: 'file' | 'directory';
  category: CandidateCategory;
  confidence: Confidence;
  evidence: Evidence[];
  impact: string;
  consequences?: Consequence[];
  shared: boolean;
  action: 'trashOrPermanent' | 'reviewOnly';
  /** The tool's own command or screen for managing the item. */
  manualAction?: string;
  selectedByDefault: boolean;
  footprint: StorageFootprint;
  reclaimableBytes: number | null;
  lastModifiedMs: number | null;
  /** Candidates whose folder includes this one. */
  containedIn?: string[];
  blocked?: string;
  /** Only for a leftover of an application. */
  judgement?: Judgement;
  /** What the item is, when DustFril knows it. */
  explanations?: Explanation[];
  /** Selecting many items at once leaves it out. The user decides about it alone. */
  individualOnly?: boolean;
};

export type Review = {
  id: string;
  scope: string;
  candidates: ReviewCandidate[];
  warnings: string[];
  /** State of each cache provider, for a review of developer caches. */
  providers?: CacheProvider[];
  /** The inspected item, for a review of related files. */
  target?: RelatedTarget;
  /** The review this one brings up to date. Nothing in it is a new recommendation. */
  continues?: string;
};

export type LeftoverReview = {
  /** False where leftovers cannot be looked for. */
  supported: boolean;
  review: Review;
  /** Folders that could not be read. They are not known to be empty. */
  unreadable: string[];
};

export type RelatedTarget = {
  kind:
    | 'projectDirectory'
    | 'ordinaryFile'
    | 'ordinaryDirectory'
    | 'developerCache'
    | 'application'
    | 'unsupported';
  name: string;
  path: string;
  detail: string;
  candidateId?: string;
  bundleIdentifier?: string;
  version?: string;
  /** Its own site. Core opens it, so this address is only shown. */
  website?: string;
  storePage?: string;
};

export type CacheProvider = {
  tool: string;
  state: 'found' | 'notFound' | 'unsupported';
  detail: string;
};

/** What every project shares, or what lies inside the projects of the folders. */
export type ScanScope = 'all' | 'shared' | 'projects';

export type CacheScanRequest = {
  workspaces: string[];
  scope: ScanScope;
};

export type ReviewScanProgress = {
  measured: number;
  total: number;
};

export type UseState =
  | { state: 'active'; detail: string }
  | { state: 'notObserved' }
  | { state: 'unknown'; detail: string };

export type PlanItem = {
  candidate: ReviewCandidate;
  useState: UseState;
  refused?: string;
  coveredBy?: string;
};

export type ReviewPlan = {
  token: string;
  mode: DeleteMode;
  scope: string;
  items: PlanItem[];
  selectedBytes: number;
  reclaimableBytes: number | null;
  unknownEstimates: number;
  acknowledge: CandidateCategory[];
  /** Consequences of the whole plan, which need the same acknowledgement. */
  consequences?: Consequence[];
  warnings: string[];
  expiresInSeconds: number;
};

/** What several reviews found together, grouped by whether it can go. */
export type CleanupSummary = {
  groups: CleanupGroup[];
  /** Reviews that are not kept anymore. Their items are missing here. */
  expired?: string[];
};

export type CleanupGroup = {
  verdict: Verdict;
  bytes: number;
  items: number;
  /** Items that could not be measured completely. */
  incomplete: number;
  parts: Array<{ reviewId: string; bytes: number; items: number }>;
  /** The largest items, in this order. The rest is only counted. */
  largest: CleanupItem[];
};

export type CleanupItem = {
  reviewId: string;
  provider: string;
  owner: string;
  name: string;
  path: string;
  bytes: number;
  /** It could not be measured completely. */
  partial: boolean;
};

/** Everything needed to open the shared cleanup review. */
export type CleanupRequest = {
  reviewId: string;
  candidateIds: string[];
  mode: DeleteMode;
};

export type CleanupProgress = {
  completed: number;
  total: number;
};
