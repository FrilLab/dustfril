import { useEffect, useId, useRef, useState } from 'react';
import { CommandLine } from '../../../components/CommandLine';
import { FolderIcon, PlayIcon } from '../../../components/icons';
import { Hint, IconButton, StopButton } from '../../../components/ui/IconButton';
import { ExportReport } from '../../../components/ExportReport';
import { ItemRow } from '../../../components/ItemRow';
import { PathActions } from '../../../components/PathActions';
import { FoldSection, SectionHeader } from '../../../components/SectionHeader';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import {
  cancelOperation,
  chooseWorkspaceFolder,
  listAnalyzers,
  openWebPage,
  runAnalyzer,
} from '../../../lib/tauri';
import { pathInProject } from '../../../model/presentation';
import type {
  AnalyzerOption,
  AnalyzerPlan,
  AnalyzerReport,
} from '../../../types/dependencyStorage';

export function UnusedDependenciesView({
  root: workspace,
  initialProject,
  busy,
}: {
  root: string;
  /** The project another page asked about. */
  initialProject?: string | null;
  busy: boolean;
}) {
  const t = useTranslate();
  // A workspace often only holds projects, and an analyzer needs one of them.
  const [project, setProject] = useState<{ workspace: string; path: string } | null>(
    initialProject ? { workspace, path: initialProject } : null,
  );
  const root = project?.workspace === workspace ? project.path : workspace;
  const [options, setOptions] = useState<AnalyzerOption[] | null>(null);
  const [reports, setReports] = useState<AnalyzerReport[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const operationRef = useRef<string | null>(null);

  // Commands and reports belong to one project.
  useEffect(() => {
    let current = true;
    setOptions(null);
    setReports([]);
    setError(null);
    if (root) {
      listAnalyzers(root)
        .then((found) => current && setOptions(found))
        .catch((invokeError) => current && setError(String(invokeError)));
    }
    return () => {
      current = false;
      if (operationRef.current) {
        void cancelOperation(operationRef.current).catch(() => undefined);
        operationRef.current = null;
        setRunning(null);
      }
    };
  }, [root]);

  async function chooseProject() {
    try {
      const path = await chooseWorkspaceFolder(workspace || undefined, t('Choose a Project'));
      if (path) {
        setProject({ workspace, path });
      }
    } catch (invokeError) {
      setError(String(invokeError));
    }
  }

  async function run(option: AnalyzerOption, plan: AnalyzerPlan) {
    const operationId = crypto.randomUUID();
    operationRef.current = operationId;
    setRunning(option.name);
    setError(null);
    const isCurrent = () => operationRef.current === operationId;
    try {
      const report = await runAnalyzer(plan.token, true, operationId);
      if (isCurrent()) {
        setReports((known) => [
          report,
          ...known.filter(({ analyzer }) => analyzer !== report.analyzer),
        ]);
      }
    } catch (invokeError) {
      if (isCurrent()) {
        setError(String(invokeError));
      }
    } finally {
      if (isCurrent()) {
        // A command runs once, so the next run needs a new one.
        const next = await listAnalyzers(root).catch(() => null);
        if (isCurrent()) {
          operationRef.current = null;
          setOptions(next);
          setRunning(null);
        }
      }
    }
  }

  return (
    <section className="view-scroll" aria-labelledby="unused-title">
      <header className="view-header scan-header">
        <div className="title-with-hint">
          <h1 id="unused-title">{t('Possibly unused')}</h1>
          <Hint
            text={t(
              'Dependencies this project declares but may not use, as reported by an analyzer you installed. DustFril never changes your manifest or lockfile.',
            )}
          />
          {root !== workspace ? <span className="view-section-meta mono">{root}</span> : null}
        </div>
        {running ? (
          <StopButton
            onStop={() => {
              if (operationRef.current) {
                void cancelOperation(operationRef.current);
              }
            }}
          />
        ) : (
          <IconButton
            label={t('Choose Project…')}
            icon={<FolderIcon />}
            disabled={busy}
            onClick={() => void chooseProject()}
          />
        )}
      </header>

      {error ? (
        <StatusBanner tone="danger" role="alert">
          {translateMessage(t, error)}
        </StatusBanner>
      ) : null}
      {running ? (
        <StatusBanner tone="neutral" role="status">
          {t('Running {name}…', { name: running })}
        </StatusBanner>
      ) : null}
      {!root ? <p className="muted-copy">{t('Choose a workspace first.')}</p> : null}
      {options?.length === 0 ? (
        <p className="muted-copy">
          {t(
            'No analyzer supports this folder. Choose a project that has a package.json or a Cargo.toml.',
          )}
        </p>
      ) : null}

      {options?.length ? (
        <div className="review-table">
          {options.map((option) => (
            <Analyzer
              key={option.plan?.token ?? option.name}
              root={root}
              option={option}
              busy={busy || running !== null}
              onRun={(plan) => void run(option, plan)}
            />
          ))}
        </div>
      ) : null}

      {reports.map((report) => (
        <Findings key={report.analyzer} root={root} report={report} />
      ))}

      <section className="view-section" aria-labelledby="unused-meanings">
        <SectionHeader id="unused-meanings" title="Unused can mean three things" />
        <div className="review-table">
          {meanings.map(({ title, note }) => (
            <ItemRow
              key={title}
              title={<strong>{t(title)}</strong>}
              footer={<p className="muted-copy">{t(note)}</p>}
            />
          ))}
        </div>
      </section>
    </section>
  );
}

const meanings = [
  {
    title: 'Generated folders of old projects',
    note: 'They can be created again. Clean them under Artifacts.',
  },
  {
    title: 'Shared downloads that no known lockfile records',
    note: 'They may still be needed elsewhere. See the caches under Cleanup.',
  },
  {
    title: 'Declared dependencies your code may not use',
    note: 'They are listed here as advice for a code review, not as a way to free space.',
  },
];

function Analyzer({
  root,
  option,
  busy,
  onRun,
}: {
  root: string;
  option: AnalyzerOption;
  busy: boolean;
  onRun: (plan: AnalyzerPlan) => void;
}) {
  const t = useTranslate();
  const titleId = useId();
  const [asking, setAsking] = useState(false);
  const [trusted, setTrusted] = useState(false);
  const { plan } = option;

  return (
    <>
      <ItemRow
        title={<h2>{option.name}</h2>}
        badges={<Badge tone="neutral">{t(plan ? 'Installed' : 'Not installed')}</Badge>}
        meta={
          plan?.restricted ? (
            <IconButton
              label={t('Run {name}…', { name: option.name })}
              icon={<PlayIcon />}
              disabled={busy}
              onClick={() => {
                setTrusted(false);
                setAsking(true);
              }}
            />
          ) : null
        }
        footer={
          plan?.restricted ? null : (
            <div className="manual-action">
              {plan ? (
                <p className="muted-copy">
                  {t(
                    'DustFril does not run it on this system, because nothing would keep it from the network and your files. If you trust the project, run this yourself:',
                  )}
                </p>
              ) : (
                <p className="muted-copy">
                  {t('DustFril does not install it. If you have it elsewhere, run this yourself:')}{' '}
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => void openWebPage(option.documentation)}
                  >
                    {t('Official documentation')}
                  </Button>
                </p>
              )}
              <CommandLine command={option.manualCommand} directory={root} />
            </div>
          )
        }
      />
      {asking && plan?.restricted ? (
        <Dialog labelledBy={titleId} alert onClose={() => setAsking(false)}>
          <h2 id={titleId}>{t('Run {name}?', { name: option.name })}</h2>
          <dl className="kv-grid">
            <div className="kv-item">
              <dt>{t('Folder')}</dt>
              <dd className="mono">{plan.directory}</dd>
            </div>
            <div className="kv-item">
              <dt>{t('Exact command')}</dt>
              <dd className="mono exact-command">{plan.command.join(' ')}</dd>
            </div>
          </dl>
          <p className="muted-copy">
            {t('macOS stops this command from using the network and from changing files.')}{' '}
            {t('It ends after {seconds} seconds at the latest.', {
              seconds: plan.timeoutSeconds,
            })}
          </p>
          <label className="dialog-acknowledge">
            <input
              type="checkbox"
              checked={trusted}
              disabled={busy}
              onChange={(event) => setTrusted(event.currentTarget.checked)}
            />
            <span>
              {t('I trust this project.')}
              {plan.runsProjectCode ? ` ${t('Its configuration files can run code.')}` : ''}
            </span>
          </label>
          <div className="dialog-actions">
            <Button variant="secondary" size="sm" data-autofocus onClick={() => setAsking(false)}>
              {t('Cancel')}
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={busy || !trusted}
              onClick={() => {
                setAsking(false);
                onRun(plan);
              }}
            >
              {t('Run {name}', { name: option.name })}
            </Button>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

function Findings({ root, report }: { root: string; report: AnalyzerReport }) {
  const t = useTranslate();
  const count = report.findings.length;
  return (
    <FoldSection
      id={`unused-${report.analyzer}`}
      title={count ? 'Check before you remove' : 'Nothing was reported'}
      rows={count}
      mark={<ExportReport fileName="dustfril-possibly-unused.json" report={report} />}
      notice={
        <>
          <p className="section-caption">
            {t(
              'Analyzers miss dynamic imports, plugins named in configuration, programs called from scripts, macros, features, and other platforms. Remove a dependency with your package manager, then build and test.',
            )}
          </p>
          {report.warnings.map((warning) => (
            <StatusBanner tone="warning" key={warning}>
              {translateMessage(t, warning)}
            </StatusBanner>
          ))}
        </>
      }
    >
      {count ? (
        <div className="review-table">
          {report.findings.map((finding) => {
            const manifest = pathInProject(root, finding.manifest);
            return (
              <ItemRow
                key={`${finding.manifest}-${finding.table}-${finding.package}`}
                title={<strong className="mono">{finding.package}</strong>}
                facts={[finding.table]}
                note={<span className="mono">{finding.manifest}</span>}
                actions={<PathActions path={manifest} openPath={manifest} />}
                tooltip={manifest}
              />
            );
          })}
        </div>
      ) : null}
    </FoldSection>
  );
}
