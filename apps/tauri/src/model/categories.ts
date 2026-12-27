import { relatedFilesLabel } from '../lib/platform';

export type SidebarCategory =
  | 'overview'
  | 'workspace'
  | 'caches'
  | 'security'
  | 'history'
  | 'settings';

export type SecuritySubView =
  | 'supply-chain'
  | 'vulnerabilities'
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
    description: 'The open folder: its files, artifacts, and dependencies',
  },
  {
    key: 'caches',
    title: 'Cleanup',
    description: 'For the whole computer: caches, leftovers, and applications',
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
  { id: 'vulnerabilities', label: 'Known Vulnerabilities' },
  { id: 'github-actions', label: 'GitHub Actions' },
  { id: 'developer-environment', label: 'Developer Environment' },
  { id: 'executable-integrity', label: 'Executable Integrity' },
];

/** What the folder view can list: a folder, or the largest of a kind inside it. */
export type FolderSubView = 'folder' | 'artifacts' | 'all' | 'files' | 'installers';

/** Everything the Workspace shows is about the open folder. */
export type WorkspaceSubView = FolderSubView | 'dependencies';

export const workspaceSubViews: ReadonlyArray<{
  id: WorkspaceSubView;
  label: string;
  startsGroup?: boolean;
}> = [
  { id: 'folder', label: 'Folder view' },
  { id: 'artifacts', label: 'Artifacts' },
  { id: 'all', label: 'With subfolders' },
  { id: 'files', label: 'Largest files' },
  { id: 'installers', label: 'Installers and archives' },
  { id: 'dependencies', label: 'Dependencies & Caches', startsGroup: true },
];

/** What the projects in the open folder installed, cached, and declare. */
export type DependencySubView = 'storage' | 'caches' | 'unused' | 'inventory';

export const dependencySubViews: ReadonlyArray<{ id: DependencySubView; label: string }> = [
  { id: 'storage', label: 'Installed Size' },
  { id: 'caches', label: 'Project Caches' },
  { id: 'unused', label: 'Possibly Unused' },
  { id: 'inventory', label: 'Inventory' },
];

/** What the whole computer shares, whichever folder is open. */
export type CleanupSubView = 'caches' | 'leftovers' | 'related-files' | 'other';

export const cleanupSubViews: ReadonlyArray<{ id: CleanupSubView; label: string }> = [
  { id: 'caches', label: 'Caches' },
  { id: 'leftovers', label: 'Leftovers' },
  { id: 'related-files', label: relatedFilesLabel() },
  { id: 'other', label: 'Disk Usage' },
];

/** These only report. Their tools, or the user, remove what is listed. */
export type ReportSubView = 'docker' | 'models' | 'old-files';

export const reportSubViews: ReadonlyArray<{ id: ReportSubView; label: string }> = [
  { id: 'docker', label: 'Docker' },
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
