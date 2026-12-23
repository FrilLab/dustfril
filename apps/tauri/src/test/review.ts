import type { ReviewCandidate, ReviewPlan } from '../types/review';

export function reviewCandidate(overrides: Partial<ReviewCandidate> = {}): ReviewCandidate {
  return {
    id: 'item-0',
    provider: 'projectArtifacts',
    name: 'target',
    path: '/workspace/app/target',
    owner: 'app',
    targetType: 'directory',
    category: 'generatedArtifact',
    confidence: 'high',
    evidence: [{ kind: 'projectArtifact', detail: 'Cargo.toml' }],
    impact: 'The next build takes longer.',
    shared: false,
    action: 'trashOrPermanent',
    selectedByDefault: true,
    footprint: {
      logicalBytes: 4096,
      allocatedBytes: 4096,
      exclusiveBytes: 4096,
      externallyLinkedBytes: 0,
      files: 1,
      cloudPlaceholders: 0,
      mountsSkipped: 0,
      partial: false,
    },
    reclaimableBytes: 4096,
    lastModifiedMs: null,
    ...overrides,
  };
}

export function reviewPlan(overrides: Partial<ReviewPlan> = {}): ReviewPlan {
  return {
    token: 'token-1',
    mode: 'Trash',
    scope: '/workspace',
    items: [{ candidate: reviewCandidate(), useState: { state: 'notObserved' } }],
    selectedBytes: 4096,
    reclaimableBytes: 4096,
    unknownEstimates: 0,
    acknowledge: [],
    warnings: [],
    expiresInSeconds: 600,
    ...overrides,
  };
}
