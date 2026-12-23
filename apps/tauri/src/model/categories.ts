export type SidebarCategory =
  | 'overview'
  | 'workspace'
  | 'explorer'
  | 'dependencies'
  | 'caches'
  | 'security'
  | 'history';

export type SecuritySubView = 'supply-chain' | 'github-actions' | 'executable-integrity';
export type HistorySubView = 'activity' | 'artifact-history';

export type CategoryConfig = {
  key: SidebarCategory;
  title: string;
  description: string;
};

export const categoryConfigs: CategoryConfig[] = [
  {
    key: 'overview',
    title: 'Overview',
    description: 'Storage summary, largest artifacts, and recent activity',
  },
  {
    key: 'workspace',
    title: 'Workspace',
    description: 'Analyzed project artifacts, ecosystem filters, and cleanup controls',
  },
  {
    key: 'explorer',
    title: 'Explorer',
    description: 'Largest folders and files in a folder you choose',
  },
  {
    key: 'dependencies',
    title: 'Dependencies',
    description: 'Manifest and lockfile inventory with explicit baseline comparison',
  },
  {
    key: 'caches',
    title: 'Caches',
    description: 'Review and clean supported global developer caches',
  },
  {
    key: 'security',
    title: 'Security',
    description: 'Offline supply-chain, GitHub Actions, and executable integrity inspection',
  },
  {
    key: 'history',
    title: 'History',
    description: 'Workspace activity log and generated-artifact snapshot history',
  },
];

export const securitySubViews: ReadonlyArray<{ id: SecuritySubView; label: string }> = [
  { id: 'supply-chain', label: 'Supply Chain' },
  { id: 'github-actions', label: 'GitHub Actions' },
  { id: 'executable-integrity', label: 'Executable Integrity' },
];

export const historySubViews: ReadonlyArray<{ id: HistorySubView; label: string }> = [
  { id: 'activity', label: 'Activity' },
  { id: 'artifact-history', label: 'Artifact History' },
];

export function categoryConfig(category: SidebarCategory) {
  return categoryConfigs.find((config) => config.key === category);
}
