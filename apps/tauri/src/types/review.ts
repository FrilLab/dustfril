import type { DeleteMode, StorageFootprint } from './workflow';

export type CandidateCategory =
  | 'primary'
  | 'generatedArtifact'
  | 'cache'
  | 'configuration'
  | 'applicationSupport'
  | 'developerState'
  | 'dustFrilState'
  | 'userData';

export type Confidence = 'low' | 'medium' | 'high';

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
  shared: boolean;
  action: 'trashOrPermanent' | 'reviewOnly';
  selectedByDefault: boolean;
  footprint: StorageFootprint;
  reclaimableBytes: number | null;
  lastModifiedMs: number | null;
  blocked?: string;
};

export type Review = {
  id: string;
  scope: string;
  candidates: ReviewCandidate[];
  warnings: string[];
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
  warnings: string[];
  expiresInSeconds: number;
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
