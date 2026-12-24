import type { CleanupItemStatus, CleanupResultResponse } from '../types/workflow';
import type { CandidateCategory, Confidence, RelatedTarget, ReviewCandidate } from '../types/review';
import { english, type Translate } from '../i18n/language';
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

export const confidenceLabels: Record<Confidence, string> = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence',
};

export const targetKindLabels: Record<RelatedTarget['kind'], string> = {
  projectDirectory: 'Project',
  ordinaryFile: 'File',
  developerCache: 'Developer cache',
  application: 'Application',
  unsupported: 'Not supported',
};

/** Measured size, or that there is none. A missing size is never zero. */
export function sizeLabel({ footprint }: ReviewCandidate, t: Translate = english) {
  if (footprint.partial && !footprint.logicalBytes) {
    return t('Not measured');
  }
  const size = formatBytes(footprint.logicalBytes);
  return footprint.partial ? t('{size} or more', { size }) : size;
}

/** Total of a selection, counting items inside a selected folder once. */
export function selectedTotal(selected: ReviewCandidate[]) {
  const ids = new Set(selected.map((candidate) => candidate.id));
  const outermost = selected.filter(
    (candidate) => !candidate.containedIn?.some((id) => ids.has(id)),
  );
  return {
    bytes: outermost.reduce((total, { footprint }) => total + footprint.logicalBytes, 0),
    incomplete: outermost.filter(({ footprint }) => footprint.partial).length,
  };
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

export function reclaimLabel(bytes: number | null, t: Translate = english) {
  return bytes === null ? t('Unknown') : t('About {size}', { size: formatBytes(bytes) });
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
