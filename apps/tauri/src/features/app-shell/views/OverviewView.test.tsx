import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { OverviewView } from './OverviewView';
import type { DiskLayout } from '../../../types/disk';
import type {
  ActivityRecord,
  ArtifactAnalysis,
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

const artifacts = [
  artifact('dustfril', 'target', 11 * 1000 ** 3, 'Keep'),
  artifact('frilvault', 'target', 3.6 * 1000 ** 3, 'NeedsReview'),
  artifact('portfolio', 'node_modules', 672 * 1000 ** 2, 'NeedsReview'),
  artifact('copc-adapter', 'target', 271 * 1000 ** 2, 'Keep'),
  artifact('viewer-web', 'node_modules', 200 * 1000 ** 2, 'SafeToClean'),
  artifact('small-project', 'target', 10 * 1000 ** 2, 'SafeToClean'),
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
      freed: 1.8 * 1000 ** 3,
      items: [{ path: '/workspace/dustfril/target', project: 'dustfril', status: 'succeeded' }],
    },
  },
};

const newerScan: ActivityRecord = {
  id: 'scan-2',
  timestampMs: Date.UTC(2026, 8, 3),
  kind: 'Scan',
  result: { success: true, details: { path: '/workspace', artifacts: 6, size: 16 * 1000 ** 3 } },
};

const storageSummary: StorageSummary = {
  status: 'available',
  totalBytes: 512 * 1000 ** 3,
  usedBytes: 318 * 1000 ** 3,
  availableBytes: 194 * 1000 ** 3,
  detectedDevelopmentBytes: 34 * 1000 ** 3,
  detectedSharePercent: 10.69182389937107,
  partial: false,
  warnings: [],
  recommendedBytes: 8 * 1000 ** 3,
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
      reclaimableBytes={210 * 1000 ** 2}
      historyEntries={[cleanupEntry, newerScan]}
      error={null}
      onInspectArtifact={vi.fn()}
      onOpenHistory={vi.fn()}
      {...overrides}
    />,
  );
}

const layout: DiskLayout = {
  totalBytes: 500 * 1000 ** 3,
  availableBytes: 50 * 1000 ** 3,
  volumes: [
    { id: 'disk3s1', name: 'Macintosh HD', role: 'system', usedBytes: 14 * 1000 ** 3, current: false },
    { id: 'disk3s5', name: 'Data', role: 'data', usedBytes: 400 * 1000 ** 3, current: true },
    { id: 'disk3s4', name: 'Update', role: 'update', usedBytes: 1000 ** 3, current: false },
  ],
};

const folder: ComponentProps<typeof OverviewView>['folder'] = {
  name: 'dustfril',
  size: { state: 'known', bytes: 100 * 1000 ** 3, atLeast: false },
  onOpen: vi.fn(),
};

describe('OverviewView', () => {
  it('shows the volumes of the disk and what the open folder takes of its own', () => {
    renderOverview({ layout, folder });
    const storage = within(screen.getByRole('region', { name: 'Volume storage' }));

    expect(storage.getByRole('group', { name: '450 GB used of 500 GB' })).toBeInTheDocument();
    expect(storage.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Macintosh HD 14 GBmacOS itself',
      'Data 400 GBMy files and apps',
      // The small volume and what no volume accounts for.
      'Everything else 36 GB',
    ]);
    expect(storage.getByRole('button', { name: /^Data 400 GB/ })).toHaveAccessibleDescription(
      /Cleaning up frees space here/,
    );

    const data = storage.getByRole('button', { name: 'Data: See what takes the space' });
    expect(data).toHaveAccessibleDescription(
      'dustfril 100 GB, 25.0% of Data, Workspace artifacts 34 GB',
    );
    fireEvent.pointerEnter(data);
    expect(document.querySelector('.tooltip')).toHaveTextContent(
      'Data 400 GBdustfril 100 GB25.0% of DataWorkspace artifacts 34 GB',
    );
    fireEvent.pointerLeave(data);
    expect(document.querySelector('.tooltip')).toBeNull();

    fireEvent.click(data);
    expect(folder?.onOpen).toHaveBeenCalledOnce();
  });

  it('never shows a folder that was not measured as empty', () => {
    renderOverview({ layout, folder: { ...folder!, size: { state: 'unknown' } } });

    const data = screen.getByRole('button', { name: 'Data: See what takes the space' });
    expect(data).toHaveAccessibleDescription(
      'dustfril Not measured yet, Workspace artifacts 34 GB',
    );
    expect(document.querySelector('.disk-folder')).toBeNull();
  });

  it('compares the folder with the whole disk where it is not divided', () => {
    renderOverview({
      analysisReady: false,
      storageSummary: null,
      volume: { totalBytes: 500e9, usedBytes: 400e9, availableBytes: 100e9 },
      folder: { ...folder!, size: { state: 'known', bytes: 100e9, atLeast: true } },
    });

    expect(screen.getByRole('progressbar', { name: 'Used storage' })).toBeInTheDocument();
    expect(screen.getByText('100 GB or more')).toBeInTheDocument();
    expect(screen.getByText('25.0% of used storage')).toBeInTheDocument();
  });

  it('says once how much is stored, recommended, and to be reviewed', () => {
    renderOverview();

    expect(
      screen.getByText('6 artifacts · 34 GB · Recommended cleanup 210 MB · Needs review 4.3 GB'),
    ).toBeInTheDocument();
    expect(screen.getByText('Available (194 GB)')).toBeInTheDocument();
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
      reclaimableBytes: 0,
      historyEntries: [],
    });

    expect(screen.getByText('Available storage: Unavailable')).toBeInTheDocument();
    expect(screen.queryByText('Largest artifacts')).not.toBeInTheDocument();
    expect(screen.queryByText(/Recommended cleanup/)).not.toBeInTheDocument();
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

    expect(screen.getByText('Storage unavailable:')).toBeInTheDocument();
    expect(
      screen.getByText(/Failed to read filesystem statistics for \/workspace\/dustfril/),
    ).toBeInTheDocument();
    expect(screen.queryByText('0 B used of 0 B')).not.toBeInTheDocument();
  });
});
