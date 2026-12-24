import type {
  ArtifactAnalysis,
  CleanupCandidate,
  Recommendation,
} from '../types/workflow';
import { english, type Translate } from '../i18n/language';
import { formatAge, formatBytes, formatDate } from '../lib/format';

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

export function artifactDetailLines(
  artifact: ArtifactAnalysis,
  candidate: CleanupCandidate | undefined,
  selected: boolean,
  t: Translate = english,
) {
  const lines = [
    ['Project', artifact.project.displayName],
    ['Project root', artifact.project.root],
    ['Type', technologyLabel(artifact)],
    ['Languages', artifact.project.technology?.languages.join(', ') || technologyLabel(artifact)],
    ...(artifact.project.technology?.runtime
      ? [['Runtime', artifact.project.technology.runtime]]
      : []),
    ...(artifact.project.technology?.buildSystem
      ? [['Build system', artifact.project.technology.buildSystem]]
      : []),
    ...(artifact.project.technology?.evidence.length
      ? [['Evidence', artifact.project.technology.evidence.map((item) => `${item.path} (${item.detail})`).join('; ')]]
      : []),
    ['Artifact', leafName(artifact.path)],
    ['Path', artifact.path],
    [
      'Kind',
      t('{technology} artifact', { technology: canonicalEcosystemLabel(artifact.ecosystem) }),
    ],
    ['Size', formatBytes(artifact.sizeBytes)],
    ...(typeof artifact.footprint?.allocatedBytes === 'number'
      ? [['Size on disk', formatBytes(artifact.footprint.allocatedBytes)]]
      : []),
    ...(artifact.footprint
      ? [['Expected to free', reclaimEstimateLabel(artifact, t)]]
      : []),
    ['Modified', formatDate(artifact.lastModifiedMs, t)],
    ['Age', formatAge(artifact.ageDays, t)],
    ['Recommendation', t(recommendationLabel(artifact.recommendation))],
    ...(candidate
      ? [['Cleanup selection', t(selected ? 'Selected for review' : 'Not selected')]]
      : []),
  ] as Array<[string, string]>;
  return lines.map(([label, value]): [string, string] => [t(label), value]);
}

export function leafName(path: string) {
  const parts = path.split(/[\\/]/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : path;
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

export function pathBreadcrumb(path: string) {
  return path.split(/[\\/]/).filter(Boolean);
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
