import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { OverviewView } from './OverviewView';
import type {
  ActivityRecord,
  ArtifactAnalysis,
  CleanupCandidate,
  StorageSummary,
} from '../../../types/workflow';

function artifact(
  project: string,
  name: string,
  sizeBytes: number,
  recommendation: ArtifactAnalysis['recommendation'],
): ArtifactAnalysis {
  return {
    path: `/workspace/${project}/${name}`,
    ecosystem: name === 'node_modules' ? 'Node' : 'Rust',
    project: {
      root: `/workspace/${project}`,
      displayName: project,
      ecosystem: name === 'node_modules' ? 'Node' : 'Rust',
    },
    sizeBytes,
    lastModifiedMs: Date.UTC(2026, 8, 1),
    ageDays: 30,
    recommendation,
  };
}

function candidate(item: ArtifactAnalysis): CleanupCandidate {
  return {
    path: item.path,
    ecosystem: item.ecosystem,
    project: item.project,
    sizeBytes: item.sizeBytes,
    ageDays: item.ageDays,
    recommendation: item.recommendation,
    id: 'item-0',
    selectedByDefault: item.recommendation === 'SafeToClean',
  };
}

const artifacts = [
  artifact('dustfril', 'target', 11 * 1024 ** 3, 'Keep'),
  artifact('frilvault', 'target', 3.6 * 1024 ** 3, 'NeedsReview'),
  artifact('portfolio', 'node_modules', 672 * 1024 ** 2, 'NeedsReview'),
  artifact('copc-adapter', 'target', 271 * 1024 ** 2, 'Keep'),
  artifact('viewer-web', 'node_modules', 200 * 1024 ** 2, 'SafeToClean'),
  artifact('small-project', 'target', 10 * 1024 ** 2, 'SafeToClean'),
];

const cleanupEntry: ActivityRecord = {
  id: 'cleanup-1',
  timestampMs: Date.UTC(2026, 8, 2, 11, 42),
  kind: 'Cleanup',
  result: {
    success: true,
    details: {
      target: '/workspace',
      mode: 'trash',
      freed: 1.8 * 1024 ** 3,
      items: [{ path: '/workspace/dustfril/target', project: 'dustfril', status: 'succeeded' }],
    },
  },
};

const newerScan: ActivityRecord = {
  id: 'scan-2',
  timestampMs: Date.UTC(2026, 8, 3),
  kind: 'Scan',
  result: { success: true, details: { path: '/workspace', artifacts: 6, size: 16 * 1024 ** 3 } },
};

const storageSummary: StorageSummary = {
  status: 'available',
  totalBytes: 512 * 1024 ** 3,
  usedBytes: 318 * 1024 ** 3,
  availableBytes: 194 * 1024 ** 3,
  detectedDevelopmentBytes: 34 * 1024 ** 3,
  detectedSharePercent: 10.69182389937107,
  partial: false,
  warnings: [],
  recommendedBytes: 8 * 1024 ** 3,
  scopePath: '/workspace/dustfril',
  categories: ['Rust', 'Node', 'Java'],
};

function renderOverview(overrides: Partial<ComponentProps<typeof OverviewView>> = {}) {
  return render(
    <OverviewView
      root="/workspace/dustfril"
      analysisReady
      storageSummary={storageSummary}
      artifacts={artifacts}
      candidates={artifacts.map(candidate)}
      reclaimableBytes={210 * 1024 ** 2}
      historyEntries={[cleanupEntry, newerScan]}
      error={null}
      onInspectArtifact={vi.fn()}
      onOpenHistory={vi.fn()}
      {...overrides}
    />,
  );
}

describe('OverviewView', () => {
  it('projects storage and cleanup state into a non-duplicated summary strip', () => {
    renderOverview();

    expect(screen.getByText('Detected storage')).toBeInTheDocument();
    expect(screen.getByText('34 GB')).toBeInTheDocument();
    expect(screen.getByText('Recommended cleanup')).toBeInTheDocument();
    expect(screen.getByText('210 MB')).toBeInTheDocument();
    expect(screen.getByText('Needs review')).toBeInTheDocument();
    expect(screen.getByText('4.3 GB')).toBeInTheDocument();
    expect(screen.getByText('Available storage')).toBeInTheDocument();
    expect(screen.getByText('194 GB')).toBeInTheDocument();
    expect(screen.getByText('318 GB used of 512 GB')).toBeInTheDocument();
    expect(screen.getByText('10.7% of used storage')).toBeInTheDocument();
    expect(screen.queryByText('Recommended cleanup: 8.0 GB')).not.toBeInTheDocument();
  });

  it('shows the five largest artifacts and navigates with the stable path identity', () => {
    const onInspectArtifact = vi.fn();
    renderOverview({ onInspectArtifact });

    expect(screen.getByText('Largest artifacts')).toBeInTheDocument();
    expect(screen.getByText('11 GB')).toBeInTheDocument();
    expect(screen.getByText('3.6 GB')).toBeInTheDocument();
    expect(screen.queryByText('10 MB')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Inspect dustfril target' }));
    expect(onInspectArtifact).toHaveBeenCalledWith('/workspace/dustfril/target');
  });

  it('uses the latest cleanup rather than a newer scan and offers History entry navigation', () => {
    const onOpenHistory = vi.fn();
    renderOverview({ onOpenHistory });

    expect(screen.getByText(/Move to Trash · Success/)).toBeInTheDocument();
    expect(screen.getByText(/1 artifact · 1.8 GB/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View history' }));
    expect(onOpenHistory).toHaveBeenCalledOnce();
  });

  it('does not present zeroes as analysis when the workspace has not been scanned', () => {
    renderOverview({
      analysisReady: false,
      storageSummary: null,
      artifacts: [],
      candidates: [],
      reclaimableBytes: 0,
      historyEntries: [],
    });

    expect(screen.getAllByText('Not analyzed')).toHaveLength(3);
    expect(screen.getByText('Unavailable')).toBeInTheDocument();
    expect(
      screen.getByText('Analyze this workspace to see storage and cleanup insights.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('0 B')).not.toBeInTheDocument();
    expect(screen.getByText('No cleanup operations yet.')).toBeInTheDocument();
  });

  it('does not present zero capacity when filesystem statistics are unavailable', () => {
    renderOverview({
      storageSummary: {
        status: 'unavailable',
        reason: 'Failed to read filesystem statistics for /workspace/dustfril',
      },
    });

    expect(screen.getByText('Unavailable')).toBeInTheDocument();
    expect(
      screen.getByText(/Failed to read filesystem statistics for \/workspace\/dustfril/),
    ).toBeInTheDocument();
    expect(screen.queryByText('0 B used of 0 B')).not.toBeInTheDocument();
  });
});
