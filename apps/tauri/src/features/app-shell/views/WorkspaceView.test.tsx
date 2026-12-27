import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { WorkspaceView } from './WorkspaceView';
import type { ArtifactAnalysis } from '../../../types/workflow';

const rustArtifact: ArtifactAnalysis = {
  path: '/workspace/dustfril/target',
  ecosystem: 'Rust',
  project: {
    root: '/workspace/dustfril',
    displayName: 'dustfril',
    ecosystem: 'Rust',
  },
  sizeBytes: 1024,
  lastModifiedMs: null,
  ageDays: 30,
  recommendation: 'Keep',
};

const nodeArtifact: ArtifactAnalysis = {
  path: '/workspace/web/node_modules',
  ecosystem: 'Node',
  project: {
    root: '/workspace/web',
    displayName: 'web',
    ecosystem: 'Node',
  },
  sizeBytes: 2048,
  lastModifiedMs: null,
  ageDays: 45,
  recommendation: 'SafeToClean',
};

function renderWorkspace(overrides: Partial<ComponentProps<typeof WorkspaceView>> = {}) {
  return render(renderElement(overrides));
}

function renderElement(overrides: Partial<ComponentProps<typeof WorkspaceView>>) {
  const artifacts = overrides.artifacts ?? [rustArtifact];
  return (
    <WorkspaceView
      allArtifacts={overrides.allArtifacts ?? artifacts}
      artifacts={artifacts}
      candidates={artifacts.map((item) => ({
        path: item.path,
        ecosystem: item.ecosystem,
        project: item.project,
        sizeBytes: item.sizeBytes,
        ageDays: item.ageDays,
        recommendation: item.recommendation,
        id: 'item-0',
        selectedByDefault: item.recommendation === 'SafeToClean',
      }))}
      ecosystemFilter="All"
      onEcosystemFilterChange={vi.fn()}
      search=""
      onSearchChange={vi.fn()}
      selectedItemId={rustArtifact.path}
      selectedPaths={[]}
      deleteMode="Trash"
      cleanupAgeDays={30}
      busy={false}
      cleanupBlocked={false}
      analysisReady
      error={null}
      onSelectItem={vi.fn()}
      onCloseInspector={vi.fn()}
      onSelectPaths={vi.fn()}
      onDeleteModeChange={vi.fn()}
      onCleanupAgeChange={vi.fn()}
      onRequestCleanup={vi.fn()}
      {...overrides}
    />
  );
}

describe('WorkspaceView information hierarchy', () => {
  it('hands the project of an artifact over to the review of related files', () => {
    const onReviewRelated = vi.fn();
    renderWorkspace({ onReviewRelated });
    fireEvent.click(screen.getByRole('button', { name: 'Review related files' }));
    expect(onReviewRelated).toHaveBeenCalledWith('/workspace/dustfril');
  });

  it('keeps policy, contextual filters, and cleanup controls without permanent recommendation copy', () => {
    renderWorkspace();

    expect(document.querySelector('.workspace-totals')).toHaveTextContent(
      '1 artifact · 1.0 KB total',
    );
    expect(screen.getByLabelText('AGE')).toHaveValue('30');
    expect(screen.getByRole('group', { name: 'Ecosystem filters' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Filter workspace artifacts' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Project' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Type' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Artifact' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Size' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Modified' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Status' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Size' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    expect(screen.getByRole('button', { name: 'Move to Trash' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete permanently' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Review cleanup' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /for cleanup$/ })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: 'Select all shown' })).toBeEnabled();
    expect(screen.getByText('0 selected · 0 B')).toBeInTheDocument();
    expect(screen.queryByText('Trash is the default cleanup mode.')).not.toBeInTheDocument();
    expect(screen.queryByText(/cannot be undone/)).not.toBeInTheDocument();
  });

  it('shows the artifact inspector only when an item is selected', () => {
    const { rerender } = renderWorkspace({ selectedItemId: null });
    expect(screen.queryByRole('complementary', { name: 'Artifact inspector' })).not.toBeInTheDocument();

    rerender(
      <WorkspaceView
        allArtifacts={[rustArtifact]}
        artifacts={[rustArtifact]}
        candidates={[
          {
            path: rustArtifact.path,
            ecosystem: rustArtifact.ecosystem,
            project: rustArtifact.project,
            sizeBytes: rustArtifact.sizeBytes,
            ageDays: rustArtifact.ageDays,
            recommendation: rustArtifact.recommendation,
            id: 'item-0',
            selectedByDefault: false,
          },
        ]}
        selectedItemId={rustArtifact.path}
        selectedPaths={[]}
        deleteMode="Trash"
        cleanupAgeDays={30}
        busy={false}
        cleanupBlocked={false}
        analysisReady
        error={null}
        onSelectItem={vi.fn()}
        onCloseInspector={vi.fn()}
        onSelectPaths={vi.fn()}
        onDeleteModeChange={vi.fn()}
        onCleanupAgeChange={vi.fn()}
        onRequestCleanup={vi.fn()}
      />,
    );

    expect(screen.getByRole('complementary', { name: 'Artifact inspector' })).toBeInTheDocument();
    expect(screen.getAllByText('/workspace/dustfril/target').length).toBeGreaterThan(0);
  });

  it('exposes contextual ecosystem filters for analyzed artifacts', () => {
    const onEcosystemFilterChange = vi.fn();
    renderWorkspace({
      allArtifacts: [rustArtifact, nodeArtifact],
      artifacts: [rustArtifact, nodeArtifact],
      selectedItemId: null,
      onEcosystemFilterChange,
    });

    fireEvent.click(screen.getByRole('button', { name: /^Node\.js/ }));
    expect(onEcosystemFilterChange).toHaveBeenCalledWith('Node');
  });

  it('toggles the active sort direction and exposes only the active indicator', () => {
    renderWorkspace();

    fireEvent.click(screen.getByRole('button', { name: 'Project' }));
    expect(screen.getByRole('columnheader', { name: 'Project' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    expect(screen.getByRole('columnheader', { name: 'Size' })).toHaveAttribute('aria-sort', 'none');

    fireEvent.click(screen.getByRole('button', { name: 'Project' }));
    expect(screen.getByRole('columnheader', { name: 'Project' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
  });

  it('starts with the folder and lists found artifacts until there is an analysis', () => {
    const onViewChange = vi.fn();
    const folders = (view: string, toolbar: (controls: ReactNode) => ReactNode) => (
      <>
        {toolbar('Folder controls')}
        <p>Listing {view}</p>
      </>
    );
    const props = { folders, onViewChange, selectedItemId: null, onSelectItem: vi.fn() };
    const view = (overrides: Partial<ComponentProps<typeof WorkspaceView>>) =>
      renderElement({ ...props, ...overrides });
    const idle = { analysisReady: false, artifacts: [] };
    const tabs = () => screen.getAllByRole('tab').map((tab) => tab.textContent);
    const { rerender } = render(view({ ...idle, view: 'folder' }));

    expect(tabs()).toEqual([
      'Folder view',
      'Artifacts',
      'With subfolders',
      'Largest files',
      'Installers and archives',
    ]);
    expect(screen.getByText('Listing folder')).toBeInTheDocument();
    // Folders are read-only: nothing here selects or cleans.
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Review cleanup' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Largest files' }));
    expect(onViewChange).toHaveBeenCalledWith('files');

    rerender(view({ ...idle, view: 'artifacts' }));
    expect(screen.getByText('Listing artifacts')).toBeInTheDocument();
    rerender(view({ ...idle, view: 'artifacts', operationStatus: 'loading' }));
    expect(screen.queryByText('Listing artifacts')).not.toBeInTheDocument();
    rerender(view({ view: 'artifacts', operationStatus: 'success' }));
    expect(screen.getByRole('button', { name: 'Review cleanup' })).toBeInTheDocument();
    rerender(view({ view: 'files', operationStatus: 'success' }));
    expect(screen.getByText('Listing files')).toBeInTheDocument();

    // Several folders cannot be looked through as one.
    rerender(view({ view: 'files', severalFolders: true }));
    expect(tabs()).toEqual(['Folder view', 'Artifacts']);
    expect(screen.getByText('Listing folder')).toBeInTheDocument();
  });
});
