import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { inspectProject } from '../../../lib/tauri';
import type { ProjectReport } from '../../../types/checks';
import type { VulnerabilityReport } from '../../../types/vulnerability';
import type { ArtifactAnalysis } from '../../../types/workflow';
import { useReviewScan } from '../hooks/useReviewScan';
import { ProjectFacts } from './ProjectFacts';

vi.mock('../../../lib/tauri', () => ({ cancelOperation: vi.fn(), inspectProject: vi.fn() }));

const artifact = (root: string, sizeBytes: number): ArtifactAnalysis => ({
  path: `${root}/node_modules`,
  ecosystem: 'Node',
  project: { root, displayName: 'web', ecosystem: 'Node' },
  sizeBytes,
  lastModifiedMs: null,
  ageDays: 45,
  recommendation: 'SafeToClean',
});

const report = {
  path: '/work/web',
  footprint: { logicalBytes: 7000 },
  artifacts: 1,
  artifactBytes: 2000,
  recommendedBytes: 2000,
  dependencyBytes: 2000,
  lastModifiedMs: null,
  packageManagers: [
    { name: 'npm', lockfile: '/work/web/package-lock.json', status: 'Modified' },
    { name: 'Cargo', lockfile: null, status: 'Missing' },
    { name: 'uv', lockfile: '/work/web/uv.lock', status: null },
  ],
  supplyChainFindings: 2,
  highestRisk: 'High',
  partial: false,
} as ProjectReport;

function Facts(props: Partial<ComponentProps<typeof ProjectFacts>>) {
  return (
    <ProjectFacts
      root="/work/web"
      artifacts={[artifact('/work/web', 2000), artifact('/work/web-old', 5000)]}
      snapshot={undefined}
      vulnerabilities={null}
      scan={useReviewScan(inspectProject)}
      busy={false}
      onOpen={vi.fn()}
      {...props}
    />
  );
}

const fact = (label: string) => screen.getByText(label).nextElementSibling?.textContent;

describe('ProjectFacts', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows what is known at once and never invents the rest', () => {
    const onOpen = vi.fn();
    render(<Facts onOpen={onOpen} />);
    expect(fact('Generated files')).toBe('2.0 KB · 1 item');
    expect(fact('Since the last analysis')).toBe('Nothing to compare yet');
    expect(fact('Known vulnerabilities')).toBe('Not looked up');
    expect(screen.queryByText('Supply Chain')).not.toBeInTheDocument();
    expect(inspectProject).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Check with an analyzer' }));
    expect(onOpen).toHaveBeenCalledWith('unused');
  });

  it('adds the facts of a check to the project it was made for', async () => {
    vi.mocked(inspectProject).mockResolvedValue(report);
    const { rerender } = render(<Facts />);
    fireEvent.click(screen.getByRole('button', { name: 'Check this project' }));

    expect(await screen.findByText('2 findings · High')).toBeInTheDocument();
    expect(screen.getByText('npm · Modified')).toBeInTheDocument();
    expect(screen.getByText('Cargo · Missing')).toBeInTheDocument();
    expect(screen.getByText('uv · Not checked')).toBeInTheDocument();

    rerender(<Facts root="/work/web-old" />);
    expect(screen.queryByText('npm · Modified')).not.toBeInTheDocument();
  });

  it('counts only changes and vulnerabilities inside the project', () => {
    const change = (path: string, deltaBytes: number) => ({
      path,
      ecosystem: 'Node' as const,
      kind: 'sizeIncreased' as const,
      previousSizeBytes: 0,
      currentSizeBytes: deltaBytes,
      deltaBytes,
      percentageChange: null,
    });
    const found = (path: string) => ({ manifestOrLockfilePaths: [path] });
    render(
      <Facts
        snapshot={{
          status: 'compared',
          snapshot: { workspaceId: 'w', timestamp: '', artifacts: [] },
          previousSnapshot: null,
          changes: [change('/work/web/node_modules', 1000), change('/work/web-old/dist', 9000)],
        }}
        vulnerabilities={
          {
            status: 'partial',
            lockfiles: ['/work/web/package-lock.json', '/work/web-old/package-lock.json'],
            vulnerabilities: [
              found('/work/web/package-lock.json'),
              found('/work/web-old/package-lock.json'),
            ],
          } as unknown as VulnerabilityReport
        }
      />,
    );
    expect(fact('Since the last analysis')).toBe('+1.0 KB');
    expect(fact('Known vulnerabilities')).toBe('1 finding · Partial');
  });
});
