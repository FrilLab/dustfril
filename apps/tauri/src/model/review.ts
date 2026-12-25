import type { CleanupItemStatus, CleanupResultResponse } from '../types/workflow';
import type {
  CandidateCategory,
  Confidence,
  Consequence,
  LeftoverKind,
  RelatedTarget,
  ReviewCandidate,
  ReviewPlan,
  Verdict,
} from '../types/review';
import type { BadgeTone } from '../components/ui/Badge';
import { english, type Translate } from '../i18n/language';
import { translateMessage } from '../i18n/messages';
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
    case 'leftover':
      return 'Leftover';
  }
}

export const confidenceLabels: Record<Confidence, string> = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence',
};

const leftoverLabels: Record<LeftoverKind, string> = {
  emptyFolder: 'Empty folder',
  brokenLink: 'Broken link',
  missingProgram: 'Background item without its program',
  cache: 'Cache',
  log: 'Logs',
  savedState: 'Saved windows',
  cookies: 'Cookies',
  webData: 'Web content data',
  settings: 'Settings',
  support: 'Application support',
  container: 'Sandbox container',
};

/** Verdicts in the order they are shown, with what they mean. */
export const verdicts: ReadonlyArray<{ verdict: Verdict; title: string; detail: string }> = [
  {
    verdict: 'safe',
    title: 'Safe to remove',
    detail: 'Nothing uses these, and nothing of value is lost.',
  },
  {
    verdict: 'checkFirst',
    title: 'Check first',
    detail: 'These belong to something that is gone, but may hold something you want to keep.',
  },
  {
    verdict: 'unknown',
    title: 'Unknown',
    detail: 'There is not enough evidence. Leave these alone unless you know what they are.',
  },
  {
    verdict: 'keep',
    title: 'Keep',
    detail: 'Something uses these now.',
  },
];

/** What the item is, more exactly than its category where that matters. */
export function kindLabel(
  candidate: Pick<ReviewCandidate, 'category' | 'provider' | 'judgement'>,
  target?: RelatedTarget['kind'],
) {
  if (candidate.judgement) {
    return leftoverLabels[candidate.judgement.kind];
  }
  if (candidate.provider === 'applicationLaunchAgents') {
    return 'LaunchAgent';
  }
  if (candidate.provider === 'applicationCookies') {
    return 'Cookies';
  }
  return candidate.category === 'primary' && target === 'application'
    ? 'Application itself'
    : categoryLabel(candidate.category);
}

export const consequenceTexts: Record<Consequence, { label: string; detail: string }> = {
  signsOut: {
    label: 'May sign you out',
    detail:
      'You may have to sign in again to the application and to websites opened in it. Have your password and two-step verification ready. Your account and passwords saved in Keychain are not deleted.',
  },
  losesContent: {
    label: 'May hold your own content',
    detail: 'Content saved only here is gone. Back up what you need first.',
  },
  resetsSettings: {
    label: 'Resets settings',
    detail: 'The application starts with its default settings again.',
  },
  stopsBackgroundWork: {
    label: 'Stops background work',
    detail: 'What the application does at login and in the background no longer runs.',
  },
};

/** Name shown for an item. Names from the disk are not translated. */
export function candidateTitle(candidate: ReviewCandidate, t: Translate) {
  // Core names the parts of applications and caches, such as "Package cache".
  const name =
    candidate.provider.startsWith('application') || candidate.provider === 'developerCaches'
      ? translateMessage(t, candidate.name)
      : candidate.name;
  return candidate.owner === candidate.name ? name : `${candidate.owner} · ${name}`;
}

/** Kinds of the items that need an acknowledgement, each named once. */
export function acknowledgedKinds(plan: ReviewPlan) {
  return [
    ...new Set(
      plan.acknowledge.flatMap((category) => {
        const kinds = plan.items
          .filter(({ candidate, refused }) => !refused && candidate.category === category)
          .map(({ candidate }) => kindLabel(candidate));
        return kinds.length ? kinds : [categoryLabel(category)];
      }),
    ),
  ];
}

/** How sure the relationship is, and for applications what it rests on. */
export function confidenceLabel({ confidence, evidence }: ReviewCandidate) {
  const has = (kind: string) => evidence.some((item) => item.kind === kind);
  if (confidence === 'high' && has('bundleIdentifierMatch')) {
    return 'High confidence (bundle ID match)';
  }
  if (confidence === 'medium' && has('applicationNameMatch')) {
    return 'Medium confidence (app name match · check first)';
  }
  return confidenceLabels[confidence];
}

export const confidenceTones: Record<Confidence, BadgeTone> = {
  high: 'info',
  medium: 'warning',
  low: 'warning',
};

export const targetKindLabels: Record<RelatedTarget['kind'], string> = {
  projectDirectory: 'Project',
  ordinaryFile: 'File',
  ordinaryDirectory: 'Folder',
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

/** Whether the user has to find out more: no clear verdict and no explanation. */
export function canLookUp({ judgement, explanations }: ReviewCandidate) {
  return (
    (judgement?.verdict === 'unknown' || judgement?.verdict === 'checkFirst') &&
    !explanations?.length
  );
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

export function observedChangeLabel(result: CleanupResultResponse, t: Translate) {
  const volumes = result.volumes ?? [];
  if (!volumes.length) {
    return null;
  }
  const change = volumes.reduce(
    (total, volume) => total + volume.availableAfterBytes - volume.availableBeforeBytes,
    0,
  );
  return t(
    change < 0
      ? 'Free space fell by {size} during the cleanup. Other activity on the disk also affects this.'
      : 'Free space rose by {size} during the cleanup. Other activity on the disk also affects this.',
    { size: formatBytes(Math.abs(change)) },
  );
}
