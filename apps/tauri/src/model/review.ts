import type { CleanupItemStatus, CleanupResultResponse } from '../types/workflow';
import type { CandidateCategory, ReviewCandidate } from '../types/review';
import { formatBytes } from '../lib/format';

export function categoryLabel(category: CandidateCategory) {
  switch (category) {
    case 'primary':
      return 'Selected item';
    case 'generatedArtifact':
      return 'Generated files';
    case 'cache':
      return 'Cache';
    case 'configuration':
      return 'Settings';
    case 'applicationSupport':
      return 'Application support';
    case 'developerState':
      return 'Developer state';
    case 'dustFrilState':
      return 'DustFril state';
    case 'userData':
      return 'User data';
  }
}

export function outcomeLabel(status: CleanupItemStatus) {
  switch (status) {
    case 'movedToTrash':
      return 'Moved to Trash';
    case 'removed':
      return 'Deleted';
    case 'partiallyRemoved':
      return 'Partly deleted';
    case 'coveredByParent':
      return 'Included in its parent';
    case 'missing':
      return 'No longer there';
    case 'changed':
      return 'Changed since the review';
    case 'blocked':
      return 'Not allowed';
    case 'cancelled':
      return 'Cancelled';
    case 'failed':
      return 'Failed';
  }
}

export function reclaimLabel(bytes: number | null) {
  return bytes === null ? 'Unknown' : `About ${formatBytes(bytes)}`;
}

export function isSelectable(candidate: ReviewCandidate) {
  return candidate.action !== 'reviewOnly' && !candidate.blocked;
}

/** Whether the listing no longer matches the disk for reasons beyond success. */
export function needsRescan(result: CleanupResultResponse) {
  return (result.items ?? []).some((item) =>
    ['partiallyRemoved', 'changed', 'missing'].includes(item.status),
  );
}

export function observedChangeLabel(result: CleanupResultResponse) {
  const volumes = result.volumes ?? [];
  if (!volumes.length) {
    return null;
  }
  const change = volumes.reduce(
    (total, volume) => total + volume.availableAfterBytes - volume.availableBeforeBytes,
    0,
  );
  return `Free space ${change < 0 ? 'fell' : 'rose'} by ${formatBytes(Math.abs(change))} during the cleanup. Other activity on the disk also affects this.`;
}
