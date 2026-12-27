import type { Translate } from '../i18n/language';
import { translateMessage } from '../i18n/messages';
import { OPERATION_CANCELLED } from './async';
import type { LeftoverReview, Review, Verdict } from '../types/review';

/** One of the checks the overview brings together, and the page that shows it. */
export type CleanupCheckId = 'workspace' | 'projectCaches' | 'caches' | 'leftovers';

export type CleanupCheck = {
  id: CleanupCheckId;
  state: 'idle' | 'running' | 'done' | 'incomplete' | 'failed' | 'unsupported';
  /** Why the check failed or what it does not cover. */
  detail?: string;
  /** Only for checks with a result that can be counted. */
  reviewId?: string;
};

export const checkLabels: Record<CleanupCheckId, string> = {
  workspace: 'Workspace artifacts',
  projectCaches: 'Project caches',
  caches: 'Developer caches',
  leftovers: 'Leftovers of removed applications',
};

export const checkStateLabels: Record<CleanupCheck['state'], string> = {
  idle: 'Not checked yet',
  running: 'Checking…',
  done: 'Checked',
  incomplete: 'Not complete',
  failed: 'Failed',
  unsupported: 'Not supported',
};

export const groupDetails: Partial<Record<Verdict, string>> = {
  safe: 'Nothing uses these, and nothing of value is lost.',
  checkFirst: 'These can go, but something may still need them. Read what happens afterwards first.',
  unknown: 'There is not enough evidence. Leave these alone unless you know what they are.',
};

type Scan<Result> = { running: boolean; error: string | null; review: Result | null };

export function cacheCheck(
  id: 'projectCaches' | 'caches',
  scan: Scan<Review>,
  t: Translate,
): CleanupCheck {
  return unfinished(id, scan, t) ?? result(id, scan.review!, scan.review!.warnings, t);
}

export function leftoverCheck(scan: Scan<LeftoverReview>, t: Translate): CleanupCheck {
  const early = unfinished('leftovers', scan, t);
  if (early) {
    return early;
  }
  const { review, supported, unreadable } = scan.review!;
  if (!supported) {
    return {
      id: 'leftovers',
      state: 'unsupported',
      detail: t('Leftovers can only be looked for on macOS.'),
    };
  }
  return result(
    'leftovers',
    review,
    unreadable.length
      ? [...review.warnings, 'macOS did not let DustFril read these folders, so they may hold more.']
      : review.warnings,
    t,
  );
}

export function workspaceCheck({
  running,
  error,
  reviewId,
  notice,
}: {
  running: boolean;
  error: string | null;
  reviewId: string | null;
  /** What the scan did not cover, already translated. */
  notice: string | null;
}): CleanupCheck {
  const id = 'workspace';
  if (running) {
    return { id, state: 'running' };
  }
  if (error !== null) {
    return { id, state: 'failed', detail: error };
  }
  if (reviewId === null) {
    return { id, state: 'idle' };
  }
  return notice
    ? { id, state: 'incomplete', detail: notice, reviewId }
    : { id, state: 'done', reviewId };
}

function unfinished(id: CleanupCheckId, scan: Scan<unknown>, t: Translate): CleanupCheck | null {
  if (scan.running) {
    return { id, state: 'running' };
  }
  // An older result may still be on its own page. It does not count here.
  if (scan.error === OPERATION_CANCELLED) {
    return { id, state: 'incomplete', detail: t('Stopped before it finished. No new result was produced.') };
  }
  if (scan.error !== null) {
    return { id, state: 'failed', detail: translateMessage(t, scan.error) };
  }
  return scan.review ? null : { id, state: 'idle' };
}

function result(
  id: CleanupCheckId,
  review: Review,
  warnings: string[],
  t: Translate,
): CleanupCheck {
  return warnings.length
    ? {
        id,
        state: 'incomplete',
        detail: warnings.map((warning) => translateMessage(t, warning)).join(' '),
        reviewId: review.id,
      }
    : { id, state: 'done', reviewId: review.id };
}
