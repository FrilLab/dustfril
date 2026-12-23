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
export function gapNotice(exploration: Exploration) {
  const { gaps } = exploration;
  const parts = [
    exploration.cancelled ? 'The scan was stopped, so sizes are minimums.' : null,
    gaps.unreadable ? `${formatCount(gaps.unreadable)} items could not be read.` : null,
    gaps.otherVolumes ? `${formatCount(gaps.otherVolumes)} other volumes were not entered.` : null,
    gaps.inCloud ? `${formatCount(gaps.inCloud)} items are stored in the cloud.` : null,
    gaps.excluded ? `${formatCount(gaps.excluded)} folders are excluded.` : null,
  ].filter((part) => part !== null);
  return parts.length ? parts.join(' ') : null;
}
