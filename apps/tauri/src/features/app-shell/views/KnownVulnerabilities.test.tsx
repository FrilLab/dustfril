import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageContext, translatorFor, type Language } from '../../../i18n/language';
import { openWebPage } from '../../../lib/tauri';
import type { Vulnerability, VulnerabilityReport } from '../../../types/vulnerability';
import { KnownVulnerabilities, type VulnerabilityLookup } from './KnownVulnerabilities';

vi.mock('../../../lib/tauri', () => ({ openWebPage: vi.fn().mockResolvedValue(undefined) }));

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
  { language = 'en', root = '/workspace' }: { language?: Language; root?: string } = {},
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
      <KnownVulnerabilities root={root} lookup={lookup} />
    </LanguageContext.Provider>,
  );
}

describe('KnownVulnerabilities', () => {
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

    // Closed, the line still says how many there are and how severe they are.
    const heading = screen.getByRole('button', { name: /^Known vulnerabilities/ });
    expect(heading).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/@4\.17\.15$/)).toBeNull();
    expect(heading.closest('.view-section-header')).toHaveTextContent(
      /6Critical 1High 1Medium 1Low 1Unknown 2/,
    );
    fireEvent.click(heading);

    expect(screen.getAllByText(/@4\.17\.15$/).map((item) => item.textContent)).toEqual(
      ['malware', 'critical', 'high', 'medium', 'low', 'unknown'].map((id) => `${id}@4.17.15`),
    );
    expect(screen.getAllByText('General vulnerability')).toHaveLength(5);
    expect(screen.getAllByText('No patched version is known')).toHaveLength(6);
  });

  it('joins the vulnerabilities of one installed version and names the update', () => {
    const spawn = (id: string, severity: Vulnerability['severity'], version: string) => ({
      ...lodash,
      id,
      severity,
      package: 'cross-spawn',
      installedVersion: '7.0.6',
      summary: `Problem ${id}`,
      recommendedUpgrade: version,
    });
    show({
      review: {
        ...report,
        vulnerabilities: [
          spawn('one', 'High', '>= 7.0.7'),
          lodash,
          spawn('two', 'Critical', '>= 7.0.10'),
        ],
      },
    });

    // The heading counts vulnerabilities, not rows.
    expect(
      screen
        .getByRole('button', { name: /^Known vulnerabilities/ })
        .closest('.view-section-header'),
    ).toHaveTextContent(/3Critical 1High 2/);
    const row = within(screen.getByText('cross-spawn@7.0.6').closest('article')!);
    expect(row.getByText('2 vulnerabilities')).toBeInTheDocument();
    expect(row.getByText('Update that fixes all of them: >= 7.0.10')).toBeInTheDocument();
    expect(row.getByText('Critical 1')).toBeInTheDocument();
    expect(row.getByText('Problem one')).toBeInTheDocument();
    expect(row.getAllByRole('button', { name: /Official advisory/ })).toHaveLength(2);
    expect(screen.getByText('lodash@4.17.15')).toBeInTheDocument();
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

  it('says that it is partial while the list is closed', () => {
    show({
      review: {
        ...report,
        status: 'partial',
        unsentPackages: 1,
        vulnerabilities: ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ ...lodash, id })),
      },
    });
    expect(screen.queryByText('lodash@4.17.15')).toBeNull();
    expect(screen.getByText('Not checked (partial result): 1')).toBeVisible();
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

  it('shows nothing before a lookup and hides the result of another folder', () => {
    const { container, unmount } = show({});
    expect(container).toBeEmptyDOMElement();
    unmount();
    expect(show({ review: report }, { root: '/other' }).container).toBeEmptyDOMElement();
  });

  it('is translated', () => {
    show({ review: { ...report, status: 'partial', unsentPackages: 1 } }, { language: 'ko' });
    for (const text of [
      '알려진 취약점 (CVE / GHSA)',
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
