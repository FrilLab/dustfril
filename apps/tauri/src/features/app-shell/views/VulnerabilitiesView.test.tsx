import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageContext, translatorFor, type Language } from '../../../i18n/language';
import { openFile, openWebPage } from '../../../lib/tauri';
import type { Vulnerability, VulnerabilityReport } from '../../../types/vulnerability';
import { VulnerabilitiesView, type VulnerabilityLookup } from './VulnerabilitiesView';

vi.mock('../../../lib/tauri', () => ({
  openWebPage: vi.fn().mockResolvedValue(undefined),
  openFile: vi.fn().mockResolvedValue('opened'),
  revealInFileManager: vi.fn(),
  cancelOperation: vi.fn(async () => true),
  previewVulnerabilityLookup: vi.fn(async () => ({
    packages: [
      { ecosystem: 'npm', name: 'lodash', version: '4.17.15', lockfiles: [] },
      { ecosystem: 'npm', name: '@types/node', version: '22.0.0', lockfiles: [] },
    ],
    withheld: [{ ecosystem: 'npm', name: '@acme/ui', version: '2.0.0', reason: 'ownScope' }],
    lockfiles: [],
    unchecked: [],
    fingerprint: 'list-1',
  })),
}));

const lodash: Vulnerability = {
  id: 'GHSA-35jh-r3h4-6jhm',
  aliases: ['CVE-2021-23337'],
  package: 'lodash',
  ecosystem: 'npm',
  installedVersion: '4.17.15',
  fixedVersions: ['4.17.21'],
  recommendedUpgrade: '>= 4.17.21',
  severity: 'High',
  cvssScore: 7.2,
  summary: 'Command Injection in lodash',
  details: 'The template function runs commands.',
  threats: ['remoteCodeExecution'],
  advisoryUrl: 'https://github.com/advisories/GHSA-35jh-r3h4-6jhm',
  detailsAvailable: true,
  manifestOrLockfilePaths: ['/workspace/web/package-lock.json'],
};

const report: VulnerabilityReport = {
  status: 'complete',
  vulnerabilities: [lodash],
  checkedPackages: 12,
  totalPackages: 12,
  unsentPackages: 0,
  lockfiles: ['/workspace/web/package-lock.json'],
  unchecked: [],
  errors: [],
};

function show(
  state: Partial<VulnerabilityLookup>,
  {
    language = 'en',
    root = '/workspace',
    onLookup = vi.fn(),
  }: { language?: Language; root?: string; onLookup?: () => void } = {},
) {
  const lookup: VulnerabilityLookup = {
    review: null,
    reviewed: state.review
      ? {
          root: '/workspace',
          ecosystems: [],
          consent: { fingerprint: 'list-1', leaveOut: [] },
        }
      : null,
    scannedAt: null,
    progress: null,
    running: false,
    stopping: false,
    error: null,
    scan: vi.fn(),
    stop: vi.fn(),
    clear: vi.fn(),
    ...state,
  };
  return render(
    <LanguageContext.Provider
      value={{
        preference: language,
        language,
        setPreference: () => {},
        t: translatorFor(language),
      }}
    >
      <VulnerabilitiesView
        root={root}
        lookup={lookup}
        options={{ root, ecosystems: [] }}
        canScan
        onLookup={onLookup}
      />
    </LanguageContext.Provider>,
  );
}

describe('VulnerabilitiesView', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows versions, threat, projects, and the official advisory', () => {
    show({ review: report });

    const row = screen.getByText('lodash@4.17.15').closest('article')!;
    const text = within(row);
    expect(text.getByText('CVE-2021-23337 · GHSA-35jh-r3h4-6jhm')).toBeInTheDocument();
    expect(text.getByText('High')).toBeInTheDocument();
    expect(text.getByText('Remote code execution (RCE)')).toBeInTheDocument();
    expect(text.getByText('Command Injection in lodash')).toBeInTheDocument();
    expect(text.getByText('4.17.15')).toBeInTheDocument();
    expect(text.getByText('>= 4.17.21')).toBeInTheDocument();
    expect(text.getByText('7.2')).toBeInTheDocument();
    expect(text.getByText('web/package-lock.json')).toBeInTheDocument();

    fireEvent.click(text.getByRole('button', { name: /Official advisory/ }));
    expect(openWebPage).toHaveBeenCalledWith(lodash.advisoryUrl);
  });

  it('lists the most severe first and does not guess a threat or a patch', () => {
    const variant = (id: string, severity: Vulnerability['severity']): Vulnerability => ({
      ...lodash,
      id,
      severity,
      package: id,
      threats: [],
      recommendedUpgrade: null,
    });
    show({
      review: {
        ...report,
        vulnerabilities: [
          variant('unknown', 'Unknown'),
          variant('low', 'Low'),
          variant('critical', 'Critical'),
          variant('medium', 'Medium'),
          variant('high', 'High'),
          { ...variant('malware', 'Unknown'), threats: ['maliciousCode'] },
        ],
      },
    });

    expect(screen.getByRole('banner')).toHaveTextContent(
      /Vulnerabilities6.*Critical 1High 1Medium 1Low 1Unknown 2/,
    );
    expect(screen.getAllByText(/@4\.17\.15$/).map((item) => item.textContent)).toEqual(
      ['malware', 'critical', 'high', 'medium', 'low', 'unknown'].map((id) => `${id}@4.17.15`),
    );
    expect(screen.getAllByText('General vulnerability')).toHaveLength(5);
    expect(screen.getAllByText('No patched version is known')).toHaveLength(6);
  });

  it('explains itself first, and sends only the list that was agreed to', async () => {
    const onLookup = vi.fn();
    show({}, { onLookup });
    expect(screen.getByText(/Only names and versions are sent, after you agree/)).toBeVisible();
    const check = screen.getByRole('button', { name: 'Check for Vulnerabilities' });

    fireEvent.click(check);
    // The list comes first, and closing it sends nothing.
    expect(await screen.findByRole('checkbox', { name: 'npm' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onLookup).not.toHaveBeenCalled();

    fireEvent.click(check);
    fireEvent.click(await screen.findByRole('checkbox', { name: '@types/…' }));
    fireEvent.click(screen.getByText('Never sent: 1'));
    expect(screen.getByText('@acme/ui@2.0.0')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Agree and send (1)' }));
    expect(onLookup).toHaveBeenCalledExactlyOnceWith({
      fingerprint: 'list-1',
      leaveOut: [{ ecosystem: 'npm', name: '@types/node' }],
    });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('lets the user stop, and asks for the list again before another lookup', async () => {
    const stop = vi.fn();
    const { unmount } = show({ running: true, stop });
    expect(screen.queryByText(/after you agree/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(stop).toHaveBeenCalledOnce();
    unmount();

    const onLookup = vi.fn();
    show({ review: report }, { onLookup });
    fireEvent.click(screen.getByRole('button', { name: 'Scan again' }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(onLookup).not.toHaveBeenCalled();
  });

  it('opens the file to edit, for each project that has the package', () => {
    const { unmount } = show({ review: report });
    fireEvent.click(screen.getByRole('button', { name: /^Open package\.json/ }), { detail: 1 });
    expect(openFile).toHaveBeenCalledExactlyOnceWith('/workspace/web/package.json');
    unmount();

    show({
      review: {
        ...report,
        vulnerabilities: [
          {
            ...lodash,
            manifestOrLockfilePaths: ['/workspace/a/pnpm-lock.yaml', '/workspace/b/yarn.lock'],
          },
        ],
      },
    });
    expect(
      screen
        .getAllByRole('button', { name: /^Open package\.json/ })
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual([
      'Open package.json /workspace/a/package.json',
      'Open package.json /workspace/b/package.json',
    ]);
  });

  it('never presents a partial or empty lookup as clean', () => {
    const clean = 'OSV.dev knows no vulnerability for the checked packages.';
    const partial: VulnerabilityReport = {
      ...report,
      status: 'partial',
      vulnerabilities: [],
      checkedPackages: 10,
      unsentPackages: 3,
      unchecked: [
        { path: '/workspace/old/yarn.lock', kind: 'unsupportedLockfile', reason: 'Yarn' },
        { path: '/workspace/new/package.json', kind: 'missingLockfile', reason: 'None' },
      ],
      errors: ['OSV.dev did not answer in time'],
    };
    const { unmount } = show({ review: partial });
    expect(screen.getByText('Not checked (partial result): 5')).toBeInTheDocument();
    expect(screen.getByText('old/yarn.lock')).toBeInTheDocument();
    expect(screen.getByText('new/package.json')).toBeInTheDocument();
    expect(screen.getByText('Packages without an answer: 2')).toBeInTheDocument();
    expect(screen.getByText('OSV.dev did not answer in time')).toBeInTheDocument();
    expect(screen.queryByText(clean)).not.toBeInTheDocument();
    unmount();

    const empty = show({
      review: { ...partial, status: 'nothingChecked', unchecked: [], errors: [] },
    });
    expect(screen.getByText(/^Not checked: no package/)).toBeInTheDocument();
    expect(screen.queryByText(clean)).not.toBeInTheDocument();
    empty.unmount();

    show({ review: { ...report, vulnerabilities: [] } });
    expect(screen.getByText(clean)).toBeInTheDocument();
  });

  it('tells a failure from a stopped lookup', () => {
    const { unmount } = show({ error: 'Vulnerability lookup failed: no connection' });
    expect(screen.getByRole('alert')).toHaveTextContent('This is not a clean result.');
    expect(screen.getByRole('alert')).toHaveTextContent('no connection');
    unmount();

    show({ error: 'Operation cancelled' });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stopped' })).toHaveAccessibleDescription(
      /No new result was produced/,
    );
  });

  it('keeps a match whose details could not be loaded', () => {
    show({
      review: {
        ...report,
        status: 'partial',
        vulnerabilities: [{ ...lodash, detailsAvailable: false, severity: 'Unknown' }],
      },
    });
    expect(screen.getByText('lodash@4.17.15')).toBeInTheDocument();
    expect(screen.getByText(/details could not be loaded/)).toBeInTheDocument();
  });

  it('hides the result of another folder', () => {
    show({ review: report }, { root: '/other' });
    expect(screen.queryByText('lodash@4.17.15')).toBeNull();
    expect(screen.getByText(/after you agree/)).toBeInTheDocument();
  });

  it('is translated', () => {
    show({ review: { ...report, status: 'partial', unsentPackages: 1 } }, { language: 'ko' });
    for (const text of [
      '알려진 취약점',
      '해결된 버전 >= 4.17.21',
      '높음',
      '원격 코드 실행(RCE)',
      'lockfile에 기록된 버전',
      '권장 패치 버전',
      '영향받는 프로젝트',
      '공식 권고',
      '미검사(부분 결과): 1',
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });
});
