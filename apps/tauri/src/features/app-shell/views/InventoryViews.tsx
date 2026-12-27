import { useState, type ReactNode } from 'react';
import { FolderIcon, UndoIcon } from '../../../components/icons';
import { IconButton } from '../../../components/ui/IconButton';
import { ExportReport } from '../../../components/ExportReport';
import { WebSearchButton } from '../../../components/WebSearch/WebSearch';
import { PathActions } from '../../../components/PathActions';
import { ItemRow } from '../../../components/ItemRow';
import { SectionHeader } from '../../../components/SectionHeader';
import { ScanError } from '../../../components/OperationNotice';
import { ScanHeader } from '../../../components/ScanHeader';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate, type Translate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatBytes, formatCount, formatDate } from '../../../lib/format';
import { chooseWorkspaceFolder } from '../../../lib/tauri';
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
  scan: Omit<ReviewScan<never, unknown>, 'reviewed' | 'scan'>;
  disabled: boolean;
  onScan: () => void;
  extraAction?: ReactNode;
  summary?: ReactNode;
  /** Something in the result was removed after the scan. */
  outdated?: boolean;
  /** Name of the file that the report can be saved to. */
  exportName?: string;
  children: ReactNode;
};

/** Frame of a report that is made on request and offers nothing for removal. */
export function InventoryPage(props: InventoryPageProps) {
  const t = useTranslate();
  const { scan } = props;
  return (
    <section className="view-scroll" aria-labelledby="inventory-title">
      <ScanHeader
        titleId="inventory-title"
        title={props.title}
        hint={props.description}
        action={props.action}
        idle={props.empty}
        scan={scan}
        disabled={props.disabled}
        onScan={props.onScan}
        summary={props.summary}
        outdated={props.outdated}
        extraAction={
          <>
            {props.extraAction}
            {props.exportName && scan.review ? (
              <ExportReport fileName={props.exportName} report={scan.review} />
            ) : null}
          </>
        }
      />
      <ScanError error={scan.error} />
      {scan.running ? (
        <StatusBanner tone="neutral" role="status">
          {scan.progress?.total
            ? t('Checked {checked} of {total} items…', {
                checked: formatCount(scan.progress.measured),
                total: formatCount(scan.progress.total),
              })
            : t('Measuring…')}
        </StatusBanner>
      ) : null}
      {scan.review ? props.children : null}
    </section>
  );
}

function CopyCommand({ command }: { command: NativeCommand }) {
  const t = useTranslate();
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="ghost"
      size="xs"
      aria-label={`${t('Copy command')} ${command.command}`}
      onClick={() =>
        void navigator.clipboard
          .writeText(command.command)
          .then(() => setCopied(true))
          .catch(() => setCopied(false))
      }
    >
      {t(copied ? 'Copied' : 'Copy')}
    </Button>
  );
}

function CommandLine({ command }: { command: NativeCommand }) {
  const t = useTranslate();
  return (
    <div className="inventory-command">
      <code className="command-line">{command.command}</code>
      <CopyCommand command={command} />
      <p className="muted-copy">{translateMessage(t, command.effect)}</p>
    </div>
  );
}

function sizeOf(bytes: number | null | undefined, t: Translate) {
  return bytes === null || bytes === undefined ? t('Unknown size') : formatBytes(bytes);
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
  const t = useTranslate();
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
      exportName="dustfril-docker.json"
      extraAction={
        report && report.contexts.length > 1 ? (
          <label className="scope-meta">
            {t('Context')}{' '}
            <select
              value={context ?? report.contexts.find(({ current }) => current)?.name ?? ''}
              onChange={(event) => setContext(event.currentTarget.value)}
            >
              {report.contexts.map(({ name, local }) => (
                <option key={name} value={name} disabled={!local}>
                  {local ? name : t('{name} (not on this computer)', { name })}
                </option>
              ))}
            </select>
          </label>
        ) : null
      }
    >
      {report?.problem ? (
        <StatusBanner tone="warning" role="status">
          {translateMessage(t, report.problem)}
        </StatusBanner>
      ) : null}

      {report?.disks.length ? (
        <section className="view-section" aria-label={t('On this Mac')}>
          <SectionHeader
            title="On this Mac"
            hint="Docker keeps its data in a virtual disk. Space you free inside Docker is not always given back to macOS. Never delete the disk itself: it holds all images and volumes."
          />
          <div className="review-table">
            {report.disks.map((disk) => (
              <ItemRow
                key={disk.path}
                title={<strong>{disk.name}</strong>}
                note={t('Holds all images and volumes. Never delete it yourself.')}
                meta={sizeOf(disk.footprint.allocatedBytes ?? disk.footprint.logicalBytes, t)}
                actions={<PathActions path={disk.path} />}
                tooltip={disk.path}
              />
            ))}
          </div>
        </section>
      ) : null}

      {usage ? (
        <>
          <section className="view-section" aria-label={t('Inside Docker')}>
            <SectionHeader
              title="Inside Docker"
              hint="Rounded by Docker. “Reclaimable” is Docker’s word for data that no container uses now. For volumes that can be a database you need."
              meta={usage.context}
            />
            <div className="review-table">
              {usage.totals.map((total) => (
                <ItemRow
                  key={total.kind}
                  title={<strong>{t(dockerKinds[total.kind])}</strong>}
                  note={t('{count} in total, {active} in use, {size} reclaimable', {
                    count: formatCount(total.count),
                    active: formatCount(total.active),
                    size: sizeOf(total.reclaimableBytes, t),
                  })}
                  meta={sizeOf(total.bytes, t)}
                />
              ))}
            </div>
          </section>
          <section className="view-section" aria-label={t('Largest items in Docker')}>
            <SectionHeader title="Largest items" />
            <div className="review-table">
              {usage.items.map((item, index) => (
                <ItemRow
                  key={`${item.kind}-${item.name}-${index}`}
                  title={<strong>{translateMessage(t, item.name)}</strong>}
                  facts={[t(dockerKinds[item.kind]), item.inUse && t('In use')]}
                  note={[
                    translateMessage(t, item.detail),
                    item.sharedBytes
                      ? t('{size} shared with other images', {
                          size: formatBytes(item.sharedBytes),
                        })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  meta={sizeOf(item.bytes, t)}
                />
              ))}
            </div>
            {usage.omitted ? (
              <p className="muted-copy">
                {t('{count} smaller items are not listed.', { count: formatCount(usage.omitted) })}
              </p>
            ) : null}
          </section>
          <section className="view-section" aria-label={t('Commands to run yourself')}>
            <SectionHeader title="Commands to run yourself" />
            <div className="review-table">
              {report.commands.map((command) => (
                <ItemRow
                  key={command.command}
                  title={<code className="command-line">{command.command}</code>}
                  note={translateMessage(t, command.effect)}
                  meta={<CopyCommand command={command} />}
                />
              ))}
            </div>
          </section>
        </>
      ) : null}
    </InventoryPage>
  );
}

export function ToolStoresView({
  scan,
  busy,
  outdated,
}: {
  scan: ReviewScan<undefined, ToolStores>;
  busy: boolean;
  /** Something in the result was removed after the scan. */
  outdated?: boolean;
}) {
  const t = useTranslate();
  const report = scan.review;
  return (
    <InventoryPage
      outdated={outdated}
      title="Models and browsers"
      description="Downloads of Hugging Face, Ollama, and Playwright. They are large and slow to get back, so remove them with their own tool."
      action="Measure Models and Browsers"
      empty="Only the folders of these tools are read. No tool is started."
      scan={scan}
      disabled={busy}
      onScan={() => void scan.scan(undefined)}
      exportName="dustfril-models.json"
    >
      {report?.stores.map((store) => (
        <section className="view-section" key={store.tool} aria-label={store.tool}>
          <SectionHeader
            title={store.tool}
            hint={store.notes.map((note) => translateMessage(t, note)).join(' ')}
            meta={
              store.footprint.partial
                ? t('{size} or more', { size: formatBytes(store.footprint.logicalBytes) })
                : formatBytes(store.footprint.logicalBytes)
            }
          >
            <WebSearchButton
              topic={{
                name: store.tool,
                subject: { text: store.tool, noun: 'cache' },
                pages: [{ label: 'Official documentation', url: store.documentation }],
              }}
            />
          </SectionHeader>
          <p className="section-caption">{translateMessage(t, store.impact)}</p>
          {store.items.length ? (
            <div className="review-table">
              {store.items.map((item) => (
                <ItemRow
                  key={item.path}
                  title={<strong>{item.name}</strong>}
                  note={[
                    translateMessage(t, item.detail),
                    item.sharedBytes
                      ? t('{size} shared with other models', {
                          size: formatBytes(item.sharedBytes),
                        })
                      : null,
                    t('changed {date}', { date: formatDate(item.modifiedMs, t) }),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  meta={formatBytes(item.bytes)}
                  actions={<PathActions path={item.path} />}
                  tooltip={item.path}
                >
                  <CommandLine command={item.remove} />
                </ItemRow>
              ))}
            </div>
          ) : null}
        </section>
      ))}
      {report?.notFound.map((missing) => (
        <p className="muted-copy" key={missing}>
          {translateMessage(t, missing)}
        </p>
      ))}
    </InventoryPage>
  );
}

export function OldFilesView({
  scan,
  workspaces,
  busy,
  outdated,
}: {
  scan: ReviewScan<string[], OldFiles>;
  workspaces: string[];
  busy: boolean;
  /** Something in the result was removed after the scan. */
  outdated?: boolean;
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
      const folder = await chooseWorkspaceFolder(undefined, t('Choose Folder'));
      if (folder) {
        await scan.scan([folder]);
      }
    } catch (error) {
      setChooserError(String(error));
    }
  }

  return (
    <InventoryPage
      outdated={outdated}
      title="Old files"
      description="Repositories, Git worktrees, large archives, and installers. DustFril cannot know whether you still need them, so it only lists them."
      action="Scan Workspaces"
      empty="Scan your workspaces, or choose another folder such as Downloads."
      scan={scan}
      disabled={busy || !(scan.reviewed ?? workspaces).length}
      onScan={() => void scan.scan(scan.reviewed ?? workspaces)}
      exportName="dustfril-old-files.json"
      extraAction={
        <>
          {otherFolders ? (
            <IconButton
              label={t('Scan Workspaces')}
              icon={<UndoIcon />}
              disabled={busy}
              onClick={() => void scan.scan(workspaces)}
            />
          ) : null}
          <IconButton
            label={t('Choose Folder…')}
            icon={<FolderIcon />}
            disabled={busy}
            onClick={() => void chooseFolder()}
          />
        </>
      }
    >
      {chooserError ? (
        <StatusBanner tone="danger" role="alert">
          {translateMessage(t, chooserError)}
        </StatusBanner>
      ) : null}
      {report?.warnings.map((warning) => (
        <StatusBanner tone="warning" role="status" key={warning}>
          {translateMessage(t, warning)}
        </StatusBanner>
      ))}
      {report ? (
        <section className="view-section" aria-label={t('Repositories and worktrees')}>
          <SectionHeader
            title="Repositories and worktrees"
            hint="Sizes include everything in the folder. To free space without losing work, clean the generated folders on the Workspace page first."
            meta={formatCount(report.repositories.length)}
          />
          {report.repositories.length ? (
            <div className="review-table">
              {report.repositories.map((repository) => {
                const activity = [
                  t('Last Git activity {date}', { date: formatDate(repository.lastActivityMs, t) }),
                  repository.worktreeOf
                    ? t('belongs to {path}', { path: repository.worktreeOf })
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ');
                const concerns = repository.concerns.map((concern) => translateMessage(t, concern));
                return (
                  <ItemRow
                    key={repository.path}
                    title={<strong>{repository.path}</strong>}
                    facts={[
                      t(repository.worktreeOf ? 'Worktree' : 'Repository'),
                      repository.branch,
                    ]}
                    // What could be lost comes before when it was used.
                    note={concerns.join(' ') || activity}
                    meta={
                      repository.footprint
                        ? formatBytes(repository.footprint.logicalBytes)
                        : t('Folder is gone')
                    }
                    actions={repository.footprint ? <PathActions path={repository.path} /> : null}
                  >
                    {concerns.length || repository.remove ? (
                      <>
                        {concerns.length ? <p>{activity}</p> : null}
                        {repository.remove ? <CommandLine command={repository.remove} /> : null}
                      </>
                    ) : null}
                  </ItemRow>
                );
              })}
            </div>
          ) : null}
        </section>
      ) : null}
      {report ? (
        <section className="view-section" aria-label={t('Large archives and installers')}>
          <SectionHeader
            title="Large archives and installers"
            hint="Files over 20 MB. An archive can be the only copy of its contents. Reveal it in Finder to check it."
            meta={formatCount(report.archives.length + report.archivesOmitted)}
          />
          {report.archives.length ? (
            <div className="review-table">
              {report.archives.map((archive) => (
                <ItemRow
                  key={archive.path}
                  title={<strong>{archive.path}</strong>}
                  facts={[t(archive.kind === 'installer' ? 'Installer' : 'Archive')]}
                  note={t('changed {date}', { date: formatDate(archive.modifiedMs, t) })}
                  meta={formatBytes(archive.bytes)}
                  actions={<PathActions path={archive.path} />}
                />
              ))}
            </div>
          ) : null}
          {report.archivesOmitted ? (
            <p className="muted-copy">
              {t('{count} smaller items are not listed.', {
                count: formatCount(report.archivesOmitted),
              })}
            </p>
          ) : null}
        </section>
      ) : null}
    </InventoryPage>
  );
}
