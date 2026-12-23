import { useState, type ReactNode } from 'react';
import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { ExportReport } from '../../../components/ExportReport';
import { PathActions } from '../../../components/PathActions';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { formatBytes, formatCount, formatDate } from '../../../lib/format';
import { chooseWorkspaceFolder, openWebPage } from '../../../lib/tauri';
import type {
  DockerKind,
  DockerReport,
  NativeCommand,
  OldFiles,
  ToolStores,
} from '../../../types/inventory';
import type { ReviewScan } from '../hooks/useReviewScan';

type InventoryPageProps = {
  title: string;
  description: string;
  action: string;
  empty: string;
  scan: Omit<ReviewScan<never, unknown>, 'reviewed'>;
  disabled: boolean;
  onScan: () => void;
  extraAction?: ReactNode;
  children: ReactNode;
};

/** Frame of a report that is made on request and offers nothing for removal. */
function InventoryPage(props: InventoryPageProps) {
  const t = useTranslate();
  const { scan } = props;
  return (
    <section className="view-scroll" aria-labelledby="inventory-title">
      <header className="view-header">
        <div className="view-header-copy">
          <h1 id="inventory-title">{t(props.title)}</h1>
          <p className="view-subtitle">
            {props.description}
            {scan.scannedAt ? ` Scanned ${formatDate(scan.scannedAt)}.` : ''}
          </p>
        </div>
        <div className="view-header-actions">
          {scan.running ? (
            <Button variant="secondary" size="sm" onClick={scan.stop} disabled={scan.stopping}>
              {t(scan.stopping ? 'Stopping…' : 'Stop')}
            </Button>
          ) : (
            <>
              {props.extraAction}
              <Button
                variant={scan.review ? 'secondary' : 'primary'}
                size="sm"
                disabled={props.disabled}
                onClick={props.onScan}
              >
                {t(scan.review ? 'Scan again' : props.action)}
              </Button>
            </>
          )}
        </div>
      </header>
      {scan.error ? (
        <StatusBanner tone="danger" role="alert">
          {scan.error}
        </StatusBanner>
      ) : null}
      {scan.running ? (
        <StatusBanner tone="neutral" role="status">
          {scan.progress?.total
            ? `Checked ${formatCount(scan.progress.measured)} of ${formatCount(scan.progress.total)}…`
            : 'Measuring…'}
        </StatusBanner>
      ) : null}
      {scan.review ? (
        props.children
      ) : scan.running ? null : (
        <AsyncStatePanel
          status="empty"
          title="Measured only when you ask"
          description={props.empty}
        />
      )}
    </section>
  );
}

function CommandLine({ command }: { command: NativeCommand }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="inventory-command">
      <code className="command-line">{command.command}</code>
      <Button
        variant="ghost"
        size="xs"
        aria-label={`Copy command ${command.command}`}
        onClick={() =>
          void navigator.clipboard
            .writeText(command.command)
            .then(() => setCopied(true))
            .catch(() => setCopied(false))
        }
      >
        {copied ? 'Copied' : 'Copy'}
      </Button>
      <p className="muted-copy">{command.effect}</p>
    </div>
  );
}

type RowProps = {
  name: string;
  size: string;
  badges?: Array<string | null>;
  children?: ReactNode;
};

function Row({ name, size, badges = [], children }: RowProps) {
  return (
    <li className="inventory-row">
      <div className="inventory-row-main">
        <strong className="mono">{name}</strong>
        {badges.filter(Boolean).map((badge) => (
          <Badge tone="neutral" key={badge}>
            {badge}
          </Badge>
        ))}
        <span className="inventory-size">{size}</span>
      </div>
      {children}
    </li>
  );
}

function sizeOf(bytes: number | null | undefined) {
  return bytes === null || bytes === undefined ? 'Unknown size' : formatBytes(bytes);
}

const dockerKinds: Record<DockerKind, string> = {
  image: 'Images',
  container: 'Containers',
  volume: 'Volumes',
  buildCache: 'Build cache',
};

export function DockerView({
  scan,
  busy,
}: {
  scan: ReviewScan<string | null, DockerReport>;
  busy: boolean;
}) {
  const report = scan.review;
  const usage = report?.usage;
  const [context, setContext] = useState<string | null>(null);

  return (
    <InventoryPage
      title="Docker"
      description="What a running Docker on this computer says it uses. DustFril never starts Docker and removes nothing from it."
      action="Measure Docker"
      empty="Docker is asked two read-only questions. Containers are not started."
      scan={scan}
      disabled={busy}
      onScan={() => void scan.scan(context)}
      extraAction={
        report && report.contexts.length > 1 ? (
          <label className="scope-meta">
            Context{' '}
            <select
              value={context ?? report.contexts.find(({ current }) => current)?.name ?? ''}
              onChange={(event) => setContext(event.currentTarget.value)}
            >
              {report.contexts.map(({ name, local }) => (
                <option key={name} value={name} disabled={!local}>
                  {local ? name : `${name} (not on this computer)`}
                </option>
              ))}
            </select>
          </label>
        ) : null
      }
    >
      {report?.problem ? (
        <StatusBanner tone="warning" role="status">
          {report.problem}
        </StatusBanner>
      ) : null}
      {report ? <ExportReport fileName="dustfril-docker.json" report={report} /> : null}

      {report?.disks.length ? (
        <section className="view-section" aria-label="On this Mac">
          <div className="view-section-header">
            <h2>On this Mac</h2>
          </div>
          <p className="section-caption">
            Docker keeps its data in a virtual disk. Space you free inside Docker is not always
            given back to macOS. Never delete the disk itself: it holds all images and volumes.
          </p>
          <ul className="inventory-list">
            {report.disks.map((disk) => (
              <Row
                key={disk.path}
                name={disk.name}
                size={sizeOf(disk.footprint.allocatedBytes ?? disk.footprint.logicalBytes)}
              >
                <PathActions path={disk.path} />
              </Row>
            ))}
          </ul>
        </section>
      ) : null}

      {usage ? (
        <>
          <section className="view-section" aria-label="Inside Docker">
            <div className="view-section-header">
              <h2>Inside Docker</h2>
              <span className="view-section-meta">{usage.context}</span>
            </div>
            <p className="section-caption">
              Rounded by Docker. &ldquo;Reclaimable&rdquo; is Docker&rsquo;s word for data that no
              container uses now. For volumes that can be a database you need.
            </p>
            <ul className="inventory-list">
              {usage.totals.map((total) => (
                <Row key={total.kind} name={dockerKinds[total.kind]} size={sizeOf(total.bytes)}>
                  <span className="scope-meta">
                    {formatCount(total.count)} in total, {formatCount(total.active)} in use,{' '}
                    {sizeOf(total.reclaimableBytes)} reclaimable
                  </span>
                </Row>
              ))}
            </ul>
          </section>
          <section className="view-section" aria-label="Largest items in Docker">
            <div className="view-section-header">
              <h2>Largest items</h2>
            </div>
            <ul className="inventory-list">
              {usage.items.map((item, index) => (
                <Row
                  key={`${item.kind}-${item.name}-${index}`}
                  name={item.name}
                  size={sizeOf(item.bytes)}
                  badges={[dockerKinds[item.kind], item.inUse ? 'In use' : null]}
                >
                  <span className="scope-meta">
                    {[
                      item.detail,
                      item.sharedBytes
                        ? `${formatBytes(item.sharedBytes)} shared with other images`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </Row>
              ))}
            </ul>
            {usage.omitted ? (
              <p className="muted-copy">{formatCount(usage.omitted)} smaller items are not listed.</p>
            ) : null}
          </section>
          <section className="view-section" aria-label="Commands to run yourself">
            <div className="view-section-header">
              <h2>Commands to run yourself</h2>
            </div>
            {report.commands.map((command) => (
              <CommandLine key={command.command} command={command} />
            ))}
          </section>
        </>
      ) : null}
    </InventoryPage>
  );
}

export function ToolStoresView({
  scan,
  busy,
}: {
  scan: ReviewScan<undefined, ToolStores>;
  busy: boolean;
}) {
  const report = scan.review;
  return (
    <InventoryPage
      title="Models and browsers"
      description="Downloads of Hugging Face, Ollama, and Playwright. They are large and slow to get back, so remove them with their own tool."
      action="Measure Models and Browsers"
      empty="Only the folders of these tools are read. No tool is started."
      scan={scan}
      disabled={busy}
      onScan={() => void scan.scan(undefined)}
    >
      {report?.cancelled ? <Stopped /> : null}
      {report ? <ExportReport fileName="dustfril-models.json" report={report} /> : null}
      {report?.stores.map((store) => (
        <section className="view-section" key={store.tool} aria-label={store.tool}>
          <div className="view-section-header">
            <h2>{store.tool}</h2>
            <span className="view-section-meta">
              {formatBytes(store.footprint.logicalBytes)}
              {store.footprint.partial ? ' or more' : ''}
            </span>
          </div>
          <p className="section-caption">
            {store.impact}{' '}
            <Button
              variant="ghost"
              size="xs"
              onClick={() => void openWebPage(store.documentation)}
            >
              Official documentation
            </Button>
          </p>
          {store.notes.map((note) => (
            <p className="muted-copy" key={note}>
              {note}
            </p>
          ))}
          <ul className="inventory-list">
            {store.items.map((item) => (
              <Row key={item.path} name={item.name} size={formatBytes(item.bytes)}>
                <span className="scope-meta">
                  {[
                    item.detail,
                    item.sharedBytes
                      ? `${formatBytes(item.sharedBytes)} shared with other models`
                      : null,
                    `changed ${formatDate(item.modifiedMs)}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <PathActions path={item.path} />
                <CommandLine command={item.remove} />
              </Row>
            ))}
          </ul>
        </section>
      ))}
      {report?.notFound.map((missing) => (
        <p className="muted-copy" key={missing}>
          {missing}
        </p>
      ))}
    </InventoryPage>
  );
}

export function OldFilesView({
  scan,
  workspaces,
  busy,
}: {
  scan: ReviewScan<string[], OldFiles>;
  workspaces: string[];
  busy: boolean;
}) {
  const t = useTranslate();
  const report = scan.review;
  const [chooserError, setChooserError] = useState<string | null>(null);
  // "Scan again" repeats the shown scan, so the workspaces need their own way back.
  const otherFolders =
    workspaces.length > 0 &&
    scan.reviewed !== null &&
    scan.reviewed.join('\n') !== workspaces.join('\n');

  async function chooseFolder() {
    try {
      setChooserError(null);
      const folder = await chooseWorkspaceFolder(undefined, 'Choose Folder');
      if (folder) {
        await scan.scan([folder]);
      }
    } catch (error) {
      setChooserError(String(error));
    }
  }

  return (
    <InventoryPage
      title="Old files"
      description="Repositories, Git worktrees, large archives, and installers. DustFril cannot know whether you still need them, so it only lists them."
      action="Scan Workspaces"
      empty="Scan your workspaces, or choose another folder such as Downloads."
      scan={scan}
      disabled={busy || !(scan.reviewed ?? workspaces).length}
      onScan={() => void scan.scan(scan.reviewed ?? workspaces)}
      extraAction={
        <>
          {otherFolders ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => void scan.scan(workspaces)}
            >
              {t('Scan Workspaces')}
            </Button>
          ) : null}
          <Button
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => void chooseFolder()}
          >
            {t('Choose Folder…')}
          </Button>
        </>
      }
    >
      {chooserError ? (
        <StatusBanner tone="danger" role="alert">
          {chooserError}
        </StatusBanner>
      ) : null}
      {report?.cancelled ? <Stopped /> : null}
      {report?.warnings.map((warning) => (
        <StatusBanner tone="warning" role="status" key={warning}>
          {warning}
        </StatusBanner>
      ))}
      {report ? <ExportReport fileName="dustfril-old-files.json" report={report} /> : null}
      {report ? (
        <section className="view-section" aria-label="Repositories and worktrees">
          <div className="view-section-header">
            <h2>Repositories and worktrees</h2>
            <span className="view-section-meta">{formatCount(report.repositories.length)}</span>
          </div>
          <p className="section-caption">
            Sizes include everything in the folder. To free space without losing work, clean the
            generated folders on the Workspace page first.
          </p>
          <ul className="inventory-list">
            {report.repositories.map((repository) => (
              <Row
                key={repository.path}
                name={repository.path}
                size={
                  repository.footprint
                    ? formatBytes(repository.footprint.logicalBytes)
                    : 'Folder is gone'
                }
                badges={[repository.worktreeOf ? 'Worktree' : 'Repository', repository.branch]}
              >
                <span className="scope-meta">
                  Last Git activity {formatDate(repository.lastActivityMs)}
                  {repository.worktreeOf ? ` · belongs to ${repository.worktreeOf}` : ''}
                </span>
                <ul className="warning-list">
                  {repository.concerns.map((concern) => (
                    <li key={concern}>{concern}</li>
                  ))}
                </ul>
                {repository.footprint ? <PathActions path={repository.path} /> : null}
                {repository.remove ? <CommandLine command={repository.remove} /> : null}
              </Row>
            ))}
          </ul>
        </section>
      ) : null}
      {report ? (
        <section className="view-section" aria-label="Large archives and installers">
          <div className="view-section-header">
            <h2>Large archives and installers</h2>
            <span className="view-section-meta">
              {formatCount(report.archives.length + report.archivesOmitted)}
            </span>
          </div>
          <p className="section-caption">
            Files over 20 MB. An archive can be the only copy of its contents. Reveal it in Finder
            to check it.
          </p>
          <ul className="inventory-list">
            {report.archives.map((archive) => (
              <Row
                key={archive.path}
                name={archive.path}
                size={formatBytes(archive.bytes)}
                badges={[archive.kind === 'installer' ? 'Installer' : 'Archive']}
              >
                <span className="scope-meta">changed {formatDate(archive.modifiedMs)}</span>
                <PathActions path={archive.path} />
              </Row>
            ))}
          </ul>
          {report.archivesOmitted ? (
            <p className="muted-copy">
              {formatCount(report.archivesOmitted)} smaller ones are not listed.
            </p>
          ) : null}
        </section>
      ) : null}
    </InventoryPage>
  );
}

function Stopped() {
  return (
    <StatusBanner tone="warning" role="status">
      The scan was stopped, so this list is incomplete.
    </StatusBanner>
  );
}
