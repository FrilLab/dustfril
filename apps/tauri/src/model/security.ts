import type { BadgeTone } from '../components/ui/Badge';
import type {
  ExecutionCondition,
  LockfileCheck,
  RecommendedAction,
  RiskLevel,
  ThreatImpact,
} from '../types/workflow';

const order: RiskLevel[] = ['None', 'Low', 'Medium', 'High', 'Critical'];

/** For a list that starts with the worst. */
export const risksFromHighest: readonly RiskLevel[] = [...order].reverse();

export function riskRank(risk: RiskLevel) {
  return order.indexOf(risk);
}

/** Highest risk first. Items of the same risk keep their order. */
export function sortByRisk<T>(items: readonly T[], risk: (item: T) => RiskLevel | null): T[] {
  const rank = (item: T) => {
    const level = risk(item);
    return level ? riskRank(level) : -1;
  };
  return [...items].sort((left, right) => rank(right) - rank(left));
}

export function highestRiskLevel(risks: RiskLevel[]): RiskLevel | null {
  return risks.length ? sortByRisk(risks, (risk) => risk)[0] : null;
}

export function riskBadgeTone(risk: RiskLevel): BadgeTone {
  switch (risk) {
    case 'Critical':
    case 'High':
      return 'danger';
    case 'Medium':
      return 'warning';
    case 'Low':
      return 'info';
    case 'None':
      return 'neutral';
  }
}

/** Matches the risk Core reports for each lockfile state. */
export function lockfileRisk(status: LockfileCheck['status']): RiskLevel {
  switch (status) {
    case 'Missing':
    case 'Modified':
      return 'High';
    case 'Untracked':
      return 'Medium';
    case 'Clean':
      return 'None';
  }
}

export function packageLabel(name: string, version?: string) {
  return version ? `${name}@${version}` : name;
}

export const impactLabels: Record<ThreatImpact, string> = {
  remoteCodeExecution: 'Remote code execution (RCE)',
  fileDeletion: 'File deletion',
  permissionChange: 'Permission change',
  supplyChainCompromise: 'Past supply-chain compromise',
  unverifiedSource: 'Unverified source',
  unreviewedDependencyChange: 'Unreviewed dependency change',
};

export const conditionLabels: Record<ExecutionCondition, string> = {
  dependencyInstall: 'Runs automatically when this package is installed',
  projectInstall: 'Runs automatically when this project is installed or packed',
  gitInstall: 'Runs only when this package is installed from Git',
  publish: 'Runs only when the package is published, not when it is installed',
  packageUse: 'Applies when an affected version is installed or loaded',
  dependencyResolution: 'Applies when dependencies are installed or updated',
};

export const actionLabels: Record<RecommendedAction, string> = {
  ignoreScripts: 'Install with --ignore-scripts until you have checked the script.',
  inspectScript: 'Read the command and every file it runs.',
  reviewLockfileDiff: 'Review the lockfile diff for unexpected packages, versions, and sources.',
  verifySafeVersion: 'Confirm that the installed version is a safe one, and replace it if not.',
  rotateCredentials: 'If an affected version was installed, replace the tokens and passwords used on this computer.',
  pinSource: 'Pin the source to an exact revision, or use a registry release.',
  commitLockfile: 'Create the lockfile and commit it to Git.',
};
