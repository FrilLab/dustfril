import { english, type Translate } from '../i18n/language';
import { translateMessage } from '../i18n/messages';
import type { MountedVolume, Preferences, ScanCoverage } from '../types/workspaces';

/** Scope value for scanning every saved workspace together. */
export const ALL_WORKSPACES = '*';

function contains(parent: string, child: string) {
  const base = parent.endsWith('/') ? parent : `${parent}/`;
  return child === parent || child.startsWith(base);
}

/** The Keep entry that protects a path, if any. Core enforces the same rule. */
export function keptBy(path: string, kept: string[]) {
  return kept.find((entry) => contains(entry, path) || contains(path, entry)) ?? null;
}

export function lowVolumes(volumes: MountedVolume[], preferences: Preferences) {
  return volumes.filter((volume) => {
    const threshold = preferences.thresholds.find((item) => item.volume === volume.path);
    return threshold !== undefined && volume.availableBytes < threshold.minimumAvailableBytes;
  });
}

/** Explains what a result does not cover, or returns null when it is complete. */
export function coverageNotice(
  coverage: ScanCoverage | null | undefined,
  t: Translate = english,
) {
  if (!coverage) {
    return null;
  }
  const missing = coverage.skipped
    .filter((root) => !root.covered)
    .map((root) => t('{path} was not scanned: {reason}', {
        path: root.path,
        reason: translateMessage(t, root.reason),
      }));
  if (coverage.cancelled) {
    missing.unshift(t('The scan was stopped. Only the items measured until then are shown.'));
  } else if (coverage.partial && !missing.length) {
    missing.push(t('Some folders could not be read, so sizes are minimums.'));
  }
  return missing.length ? missing.join(' ') : null;
}
