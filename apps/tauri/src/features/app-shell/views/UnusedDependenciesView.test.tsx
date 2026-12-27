import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chooseWorkspaceFolder, listAnalyzers, runAnalyzer } from '../../../lib/tauri';
import type { AnalyzerOption } from '../../../types/dependencyStorage';
import { UnusedDependenciesView } from './UnusedDependenciesView';

vi.mock('../../../lib/tauri', () => ({
  cancelOperation: vi.fn().mockResolvedValue(undefined),
  chooseWorkspaceFolder: vi.fn(),
  exportReport: vi.fn(),
  listAnalyzers: vi.fn(),
  openWebPage: vi.fn(),
  runAnalyzer: vi.fn(),
}));

function options(token: string): AnalyzerOption[] {
  return [
    {
      analyzer: 'knip',
      name: 'Knip',
      manualCommand: 'knip --include dependencies',
      documentation: 'https://knip.dev/',
      plan: {
        token,
        command: ['/bin/knip', '--reporter', 'json'],
        directory: '/work',
        restricted: true,
        runsProjectCode: true,
        timeoutSeconds: 120,
      },
    },
    {
      analyzer: 'cargoMachete',
      name: 'cargo-machete',
      manualCommand: 'cargo machete',
      documentation: 'https://github.com/bnjbvr/cargo-machete',
    },
  ];
}

describe('UnusedDependenciesView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listAnalyzers)
      .mockResolvedValueOnce(options('first'))
      .mockResolvedValue(options('second'));
  });

  it('checks a project inside a workspace that only holds projects', async () => {
    vi.mocked(listAnalyzers).mockReset();
    vi.mocked(listAnalyzers).mockResolvedValueOnce([]).mockResolvedValue(options('project'));
    vi.mocked(chooseWorkspaceFolder).mockResolvedValue('/work/web');
    const { rerender } = render(<UnusedDependenciesView root="/work" busy={false} />);
    expect(await screen.findByText(/No analyzer supports this folder/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Choose Project…' }));
    expect(await screen.findByRole('button', { name: 'Run Knip…' })).toBeEnabled();
    expect(listAnalyzers).toHaveBeenLastCalledWith('/work/web');

    // Another workspace starts from its own folder again.
    rerender(<UnusedDependenciesView root="/other" busy={false} />);
    await waitFor(() => expect(listAnalyzers).toHaveBeenLastCalledWith('/other'));
  });

  it('shows the exact command and runs it only for a trusted project', async () => {
    vi.mocked(runAnalyzer).mockResolvedValue({
      analyzer: 'knip',
      command: ['/bin/knip'],
      findings: [{ package: 'lodash', manifest: 'package.json', table: 'dependencies' }],
      warnings: [],
      elapsedMs: 5,
    });
    render(<UnusedDependenciesView root="/work" busy={false} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Run Knip…' }));
    expect(screen.getByRole('alertdialog', { name: 'Run Knip?' })).toBeInTheDocument();
    expect(screen.getByText('/bin/knip --reporter json')).toBeInTheDocument();
    expect(screen.getByText('cargo machete')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Run cargo-machete/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run Knip' })).toBeDisabled();
    expect(runAnalyzer).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('checkbox', { name: /I trust this project/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Run Knip' }));

    expect(await screen.findByText('lodash')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Open package.json /work/package.json' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Analyzers miss dynamic imports/)).toBeInTheDocument();
    expect(runAnalyzer).toHaveBeenCalledWith('first', true, expect.any(String));
    // The next run has a new command and asks for trust again.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Run Knip…' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Run Knip…' }));
    expect(screen.getByRole('checkbox', { name: /I trust this project/ })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Run Knip' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(runAnalyzer).toHaveBeenCalledOnce();
    // The title of the list opens and closes it.
    expect(screen.getByRole('button', { name: 'Check before you remove' })).toHaveAttribute(
      'aria-expanded',
    );
    expect(
      screen.queryByRole('button', { name: /^(?!Check before you remove$).*(remove|fix|delete)/i }),
    ).not.toBeInTheDocument();
  });

  it('does not turn a failure into an empty result', async () => {
    vi.mocked(runAnalyzer).mockRejectedValue('Analysis failed: Knip failed: bad config');
    render(<UnusedDependenciesView root="/work" busy={false} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Run Knip…' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /I trust this project/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Run Knip' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('bad config');
    expect(screen.queryByText('Nothing was reported')).not.toBeInTheDocument();
  });
});
