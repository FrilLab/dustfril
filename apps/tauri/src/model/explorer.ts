import { english, type Translate } from '../i18n/language';
import { formatCount } from '../lib/format';
import type { Exploration, ExplorerLabel } from '../types/explorer';

export const explorerLabels: Record<ExplorerLabel, string> = {
  projectArtifact: 'Project artifact',
  cargoProfile: 'Cargo profile',
  cargoIncremental: 'Incremental build data',
  gitData: 'Git data',
  installer: 'Installer',
  archive: 'Archive',
};

/** Folders from the explored root down to `path`, for the breadcrumb. */
export function trail(root: string, path: string) {
  const steps = [root];
  const base = root === '/' ? '' : root;
  const relative = path.slice(base.length).split('/').filter(Boolean);
  let current = base;
  for (const part of relative) {
    current = `${current}/${part}`;
    steps.push(current);
  }
  return steps;
}

/** Explains what an exploration does not include, or returns null. */
export function gapNotice(exploration: Exploration, t: Translate = english) {
  const { gaps } = exploration;
  const parts = [
    exploration.cancelled ? t('The scan was stopped, so sizes are minimums.') : null,
    gaps.unreadable ? t('{count} items could not be read.', { count: formatCount(gaps.unreadable) }) : null,
    gaps.otherVolumes ? t('{count} other volumes were not entered.', { count: formatCount(gaps.otherVolumes) }) : null,
    gaps.inCloud ? t('{count} items are stored in the cloud.', { count: formatCount(gaps.inCloud) }) : null,
    gaps.excluded ? t('{count} folders are excluded.', { count: formatCount(gaps.excluded) }) : null,
  ].filter((part) => part !== null);
  return parts.length ? parts.join(' ') : null;
}
