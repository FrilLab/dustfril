import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelOperation, checkEnvironment } from '../../../lib/tauri';
import type { EnvironmentReport } from '../../../types/checks';
import { useReviewScan } from '../hooks/useReviewScan';
import { DeveloperEnvironmentView } from './DeveloperEnvironmentView';

vi.mock('../../../lib/tauri', () => ({
  cancelOperation: vi.fn().mockResolvedValue(true),
  checkEnvironment: vi.fn(),
  chooseWorkspaceFolder: vi.fn(),
  exportReport: vi.fn(),
  openWebPage: vi.fn(),
  revealInFileManager: vi.fn(),
}));

const report: EnvironmentReport = {
  findings: [
    {
      check: 'secrets',
      riskLevel: 'High',
      path: '/home/me/work/web/config.ts',
      line: 12,
      subject: 'GitHub token',
      reason: 'It is tracked.',
      advice: 'Replace it.',
    },
    {
      check: 'duplicatePrograms',
      riskLevel: 'Low',
      path: '/opt/bin/node',
      subject: 'node',
      reason: 'Several.',
      advice: 'Check the order.',
      others: ['/usr/local/bin/node'],
    },
  ],
  omitted: 0,
  repositories: 1,
  files: 40,
  searchPath: ['/opt/bin', '/usr/local/bin'],
  notices: [],
};

function View() {
  return (
    <DeveloperEnvironmentView
      scan={useReviewScan(checkEnvironment)}
      folders={['/home/me/work']}
      home="/home/me"
      busy={false}
    />
  );
}

describe('DeveloperEnvironmentView', () => {
  beforeEach(() => vi.clearAllMocks());

  it('checks only on request and shows the place of a secret', async () => {
    vi.mocked(checkEnvironment).mockResolvedValue(report);
    render(<View />);
    expect(checkEnvironment).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    const secrets = await screen.findByRole('region', { name: 'Secrets in files' });
    expect(checkEnvironment).toHaveBeenCalledWith(
      ['/home/me/work'],
      expect.any(String),
      expect.any(Function),
    );
    expect(within(secrets).getByText('~/work/web/config.ts:12')).toBeInTheDocument();
    expect(within(secrets).getByText('High')).toBeInTheDocument();
    expect(within(secrets).getByRole('group')).toHaveAttribute('open');

    const programs = screen.getByRole('region', { name: 'Programs with the same name' });
    expect(within(programs).getByRole('group')).not.toHaveAttribute('open');
    expect(within(programs).getByText('/usr/local/bin/node')).toBeInTheDocument();
  });

  it('never calls an incomplete check clean', async () => {
    vi.mocked(checkEnvironment).mockResolvedValue({
      ...report,
      findings: [],
      notices: [{ path: '/home/me/work/x', kind: 'unreadable', reason: 'Permission denied' }],
    });
    render(<View />);
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));

    expect(await screen.findByText('Not everything was checked: 1')).toBeInTheDocument();
    expect(screen.getByText('Partial')).toBeInTheDocument();
    expect(screen.queryByText('Complete')).not.toBeInTheDocument();
  });

  it('can be stopped', async () => {
    vi.mocked(checkEnvironment).mockReturnValue(new Promise(() => undefined));
    render(<View />);
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    await waitFor(() => expect(cancelOperation).toHaveBeenCalled());
  });
});
