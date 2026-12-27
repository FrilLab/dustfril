import type {
  ArtifactAnalysis,
  CleanupCandidate,
  Recommendation,
} from '../types/workflow';
import { english, type Translate } from '../i18n/language';
import { differentDiskSize, formatAge, formatBytes, formatDate } from '../lib/format';

export type WorkspaceSummary = {
  artifactCount: number;
  reclaimableBytes: number;
  recommendedCount: number;
  reviewCount: number;
};

export function createWorkspaceSummary(
  artifacts: ArtifactAnalysis[] = [],
  reclaimableBytes = 0,
): WorkspaceSummary {
  return {
    artifactCount: artifacts.length,
    reclaimableBytes,
    recommendedCount: artifacts.filter((artifact) => artifact.recommendation === 'SafeToClean')
      .length,
    reviewCount: artifacts.filter((artifact) => artifact.recommendation === 'NeedsReview').length,
  };
}

/**
 * Adds selected artifact sizes without counting an analyzed subtree twice.
 * Core performs the same normalization before execution; keeping the display
 * calculation aligned makes the footer accurate while a selection is being
 * assembled.
 */
export function selectedCandidateBytes(
  candidates: CleanupCandidate[],
  selectedPaths: string[],
) {
  const selected = candidates
    .filter((candidate) => selectedPaths.includes(candidate.path))
    .sort((left, right) => pathDepth(left.path) - pathDepth(right.path));

  return selected.reduce((total, candidate, index) => {
    const covered = selected
      .slice(0, index)
      .some((ancestor) => pathContains(ancestor.path, candidate.path));
    return covered ? total : total + candidate.sizeBytes;
  }, 0);
}

/** Explains why a reclaim estimate is missing instead of showing zero. */
export function reclaimEstimateLabel(artifact: ArtifactAnalysis, t: Translate = english) {
  if (typeof artifact.reclaimableBytes === 'number') {
    return t('About {size}', { size: formatBytes(artifact.reclaimableBytes) });
  }
  if (artifact.footprint?.externallyLinkedBytes) {
    return t('Unknown: files are shared with another location');
  }
  if (artifact.footprint?.partial) {
    return t('Unknown: some content could not be measured');
  }
  return t('Unknown');
}

export function filterArtifacts(artifacts: ArtifactAnalysis[], search: string) {
  const normalizedQuery = search.trim().toLowerCase();

  if (!normalizedQuery) {
    return artifacts;
  }

  return artifacts.filter((artifact) =>
    [
      artifact.project.displayName,
      artifact.project.root,
      leafName(artifact.path),
      artifact.path,
      artifact.ecosystem,
      technologyLabel(artifact),
      ...(artifact.project.technology?.languages ?? []),
      artifact.recommendation,
      kindForArtifact(artifact.ecosystem),
    ].some((value) => value.toLowerCase().includes(normalizedQuery)),
  );
}

export function kindForArtifact(ecosystem: ArtifactAnalysis['ecosystem']) {
  return `${canonicalEcosystemLabel(ecosystem)} artifact`;
}

export function artifactLabel(artifact: ArtifactAnalysis) {
  return `${leafName(artifact.path)} · ${technologyLabel(artifact)}`;
}

export function technologyLabel(artifact: Pick<ArtifactAnalysis, 'project' | 'ecosystem'>) {
  return artifact.project.technology?.displayLabel || canonicalEcosystemLabel(artifact.ecosystem);
}

export function canonicalEcosystemLabel(ecosystem: ArtifactAnalysis['ecosystem']) {
  switch (ecosystem) {
    case 'Node':
      return 'Node.js';
    case 'DotNet':
      return '.NET';
    case 'Php':
      return 'PHP';
    default:
      return ecosystem;
  }
}

export function recommendationLabel(recommendation: Recommendation) {
  switch (recommendation) {
    case 'SafeToClean':
      return 'Recommended';
    case 'NeedsReview':
      return 'Needs Review';
    case 'Keep':
      return 'Keep';
  }
}

export function recommendationClass(recommendation: Recommendation) {
  switch (recommendation) {
    case 'SafeToClean':
      return 'recommendation recommendation-recommended';
    case 'NeedsReview':
      return 'recommendation recommendation-review';
    case 'Keep':
      return 'recommendation recommendation-keep';
  }
}

/** What decides whether an artifact can go. */
export function artifactSummaryLines(artifact: ArtifactAnalysis, t: Translate = english) {
  const diskSize = differentDiskSize(artifact.sizeBytes, artifact.footprint);
  return translated(t, [
    ['Size', formatBytes(artifact.sizeBytes)],
    ...(diskSize ? [['Size on disk', diskSize]] : []),
    ...(artifact.footprint ? [['Expected to free', reclaimEstimateLabel(artifact, t)]] : []),
    [
      'Modified',
      artifact.lastModifiedMs === null
        ? formatAge(artifact.ageDays, t)
        : `${formatDate(artifact.lastModifiedMs, t)} · ${formatAge(artifact.ageDays, t)}`,
    ],
    ['Path', artifact.path],
  ]);
}

/** How the artifact and its project were recognized. */
export function artifactTechnicalLines(artifact: ArtifactAnalysis, t: Translate = english) {
  const { root, technology } = artifact.project;
  return translated(t, [
    ['Project root', root],
    [
      'Kind',
      t('{technology} artifact', { technology: canonicalEcosystemLabel(artifact.ecosystem) }),
    ],
    ['Languages', technology?.languages.join(', ') || technologyLabel(artifact)],
    ...(technology?.runtime ? [['Runtime', technology.runtime]] : []),
    ...(technology?.buildSystem ? [['Build system', technology.buildSystem]] : []),
    ...(technology?.evidence.length
      ? [['Evidence', technology.evidence.map((item) => `${item.path} (${item.detail})`).join('; ')]]
      : []),
  ]);
}

function translated(t: Translate, lines: string[][]) {
  return lines.map(([label, value]): [string, string] => [t(label), value]);
}

export function leafName(path: string) {
  const parts = path.split(/[\\/]/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : path;
}

/** The folder that holds a path, or null for the top of a disk or a share. */
export function parentPath(path: string): string | null {
  const separator = path.startsWith('/') ? '/' : '\\';
  const end = path.endsWith(separator) ? path.length - 1 : path.length;
  const parent = path.slice(0, Math.max(0, path.lastIndexOf(separator, end - 1)));
  if (separator === '/') {
    return end === 0 ? null : parent || '/';
  }
  if (/^[A-Za-z]:$/.test(parent)) {
    return `${parent}\\`;
  }
  // The name of a server alone is not a folder.
  return parent === '' || /^\\+[^\\]*$/.test(parent) ? null : parent;
}

/** Shows the home folder as `~`. The backend accepts the same notation. */
export function abbreviateHome(path: string, home: string | null) {
  if (!home || !path.startsWith(home)) {
    return path;
  }
  const rest = path.slice(home.length);
  return !rest || /^[\\/]/.test(rest) ? `~${rest}` : path;
}

/** Shortens a path below the root. The root itself keeps its full path. */
export function relativePath(root: string, path: string) {
  const base = root.replace(/[\\/]+$/, '');
  return path.startsWith(base) && /^[\\/]./.test(path.slice(base.length))
    ? path.slice(base.length + 1)
    : path;
}

/** Folders from the top down to `path`. The top itself is left out on Unix. */
export function pathTrail(path: string) {
  const steps: string[] = [];
  for (let step: string | null = path; step; step = parentPath(step)) {
    steps.unshift(step);
  }
  return steps.length > 1 && steps[0] === '/' ? steps.slice(1) : steps;
}

function pathDepth(path: string) {
  return pathSegments(path).length;
}

function pathContains(parent: string, child: string) {
  const parentSegments = pathSegments(parent);
  const childSegments = pathSegments(child);

  return (
    parentSegments.length <= childSegments.length &&
    parentSegments.every((segment, index) => segment === childSegments[index])
  );
}

function pathSegments(path: string): string[] {
  return path.replace(/\\/g, '/').split('/').filter(Boolean);
}

/** The file next to a lockfile that says which packages a project asks for. */
export function manifestBeside(lockfile: string) {
  const manifest = leafName(lockfile).toLowerCase() === 'cargo.lock' ? 'Cargo.toml' : 'package.json';
  return lockfile.replace(/[^\\/]*$/, manifest);
}

/** Where a file is that a report names from its project folder. */
export function pathInProject(project: string, file: string) {
  if (/^([\\/]|[a-z]:)/i.test(file)) {
    return file;
  }
  const separator = project.includes('\\') ? '\\' : '/';
  return `${project.replace(/[\\/]+$/, '')}${separator}${file}`;
}
