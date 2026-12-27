export type SidebarCategory =
  | 'overview'
  | 'workspace'
  | 'dependencies'
  | 'caches'
  | 'security'
  | 'history'
  | 'settings';

export type SecuritySubView =
  | 'supply-chain'
  | 'github-actions'
  | 'developer-environment'
  | 'executable-integrity';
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
    key: 'dependencies',
    title: 'Dependencies',
    description: 'Lockfile inventory, installed size, and possibly unused dependencies',
  },
  {
    key: 'caches',
    title: 'Cleanup',
    description: 'Developer caches and what belongs to a project, file, or application',
  },
  {
    key: 'security',
    title: 'Security',
    description: 'Offline supply-chain, GitHub Actions, developer environment, and executable integrity inspection',
  },
  {
    key: 'history',
    title: 'History',
    description: 'Workspace activity log and generated-artifact snapshot history',
  },
  {
    key: 'settings',
    title: 'Settings',
    description: 'Language, theme, protected and excluded folders, and low-space warnings',
  },
];

export const securitySubViews: ReadonlyArray<{ id: SecuritySubView; label: string }> = [
  { id: 'supply-chain', label: 'Supply Chain' },
  { id: 'github-actions', label: 'GitHub Actions' },
  { id: 'developer-environment', label: 'Developer Environment' },
  { id: 'executable-integrity', label: 'Executable Integrity' },
];

/**
 * What the Workspace lists: the open folder, its analyzed artifacts, or the
 * largest items of a kind anywhere inside it.
 */
export type WorkspaceSubView = 'folder' | 'artifacts' | 'all' | 'files' | 'installers';

export const workspaceSubViews: ReadonlyArray<{ id: WorkspaceSubView; label: string }> = [
  { id: 'folder', label: 'Folder view' },
  { id: 'artifacts', label: 'Artifacts' },
  { id: 'all', label: 'With subfolders' },
  { id: 'files', label: 'Largest files' },
  { id: 'installers', label: 'Installers and archives' },
];

export type DependencySubView = 'inventory' | 'storage' | 'unused';

export const dependencySubViews: ReadonlyArray<{ id: DependencySubView; label: string }> = [
  { id: 'inventory', label: 'Inventory' },
  { id: 'storage', label: 'Installed Size' },
  { id: 'unused', label: 'Possibly Unused' },
];

export type CleanupSubView = 'caches' | 'related-files' | 'leftovers' | 'docker' | 'models' | 'old-files';

/** The first three offer items for removal. The others only report. */
export const cleanupSubViews: ReadonlyArray<{
  id: CleanupSubView;
  label: string;
  startsGroup?: boolean;
}> = [
  { id: 'caches', label: 'Caches' },
  { id: 'related-files', label: 'Related Files' },
  { id: 'leftovers', label: 'Leftovers' },
  { id: 'docker', label: 'Docker', startsGroup: true },
  { id: 'models', label: 'Models & Browsers' },
  { id: 'old-files', label: 'Old Files' },
];

export const historySubViews: ReadonlyArray<{ id: HistorySubView; label: string }> = [
  { id: 'activity', label: 'Activity' },
  { id: 'artifact-history', label: 'Artifact History' },
];

export function categoryConfig(category: SidebarCategory) {
  return categoryConfigs.find((config) => config.key === category);
}
