import { useRef, useState } from 'react';
import { ReviewList } from '../../../components/ReviewList/ReviewList';
import type { ListState } from '../../../components/ReviewList/useListState';
import { PathActions } from '../../../components/PathActions';
import { WebSearchButton, type WebPage } from '../../../components/WebSearch/WebSearch';
import { BackIcon, DocumentIcon, FolderIcon } from '../../../components/icons';
import { Badge } from '../../../components/ui/Badge';
import { ScanError, UpdateNotice } from '../../../components/OperationNotice';
import { Button } from '../../../components/ui/Button';
import { Hint, IconButton, StopButton } from '../../../components/ui/IconButton';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { chooseFile, chooseWorkspaceFolder, openApplicationWebsite } from '../../../lib/tauri';
import { relatedFilesLabel } from '../../../lib/platform';
import { targetKindLabels } from '../../../model/review';
import type { RelatedTarget } from '../../../types/review';
import type { CleanupResultResponse } from '../../../types/workflow';
import { InstalledApplications } from '../components/InstalledApplications';
import { useFileDrag, type FileDragEvent } from '../hooks/useFileDrag';
import { useInstalledApplications } from '../hooks/useInstalledApplications';
import type { CleanableScan } from '../hooks/useReviewScan';

type RelatedFilesViewProps = {
  scan: CleanableScan<string>;
  busy: boolean;
  onRunningChange: (running: boolean) => void;
  /** Follows what the cleanup changed, on every page. */
  onCleanupFinished: (result: CleanupResultResponse | null) => unknown;
  list?: ListState;
};

export function RelatedFilesView(props: RelatedFilesViewProps) {
  const t = useTranslate();
  const { scan } = props;
  const { review } = scan;
  const target = review?.target;
  const installed = useInstalledApplications();
  const [chooserError, setChooserError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const targetRemoved = useRef(false);
  const cleanupOpen = useRef(false);
  const error = chooserError ?? scan.error;

  async function inspect(path: string) {
    setChooserError(null);
    // The previous target must not stay on screen while this one resolves.
    scan.clear();
    await scan.scan(path);
  }

  async function choose(chooser: () => Promise<string | null>) {
    try {
      setChooserError(null);
      const path = await chooser();
      if (path) {
        await inspect(path);
      }
    } catch (invokeError) {
      setChooserError(String(invokeError));
    }
  }

  function handleDrag(event: FileDragEvent) {
    // A review that is being confirmed or executed must not be replaced.
    if (event.type === 'leave' || props.busy || cleanupOpen.current) {
      setDragging(false);
    } else if (event.type === 'enter') {
      setDragging(true);
    } else if (event.type === 'drop') {
      setDragging(false);
      if (event.paths.length === 1) {
        void inspect(event.paths[0]);
      } else if (event.paths.length > 1) {
        setChooserError(t('Drop one item at a time.'));
      }
    }
  }
  useFileDrag(handleDrag);

  function finish(result: CleanupResultResponse | null) {
    const outcome = result?.items?.find((item) => item.path === target?.path);
    targetRemoved.current =
      outcome?.status === 'movedToTrash' || outcome?.status === 'removed';
    void installed.refresh();
    props.onCleanupFinished(result);
  }

  return (
    <section
      className={`view-scroll${dragging ? ' view-drop-target' : ''}`}
      aria-labelledby="related-files-title"
    >
      <header className="view-header scan-header">
        <div className="title-with-hint">
          <h1 id="related-files-title">{t(relatedFilesLabel())}</h1>
          {review && !scan.running ? (
            <Button variant="ghost" size="sm" disabled={props.busy} onClick={scan.clear}>
              <BackIcon />
              {t('All applications')}
            </Button>
          ) : null}
          <Hint
            text={`${t(
              'Choose or drop an application, project, file, or folder to see what belongs to it. The item you choose is never selected for you.',
            )} ${t(
              'DustFril looks only at documented locations. It never searches your disk for similar names.',
            )}`}
          />
          {review || scan.running || !installed.list ? null : (
            <span className="muted-copy">
              {t(
                installed.list.supported
                  ? 'Pick the app to delete. Its settings, caches, and data are listed with it.'
                  : 'Drop an item here, or choose one.',
              )}
            </span>
          )}
        </div>
        <div className="view-header-actions">
          {scan.running ? (
            <StopButton stopping={scan.stopping} onStop={scan.stop} />
          ) : (
            <>
              <IconButton
                label={t('Choose Folder')}
                icon={<FolderIcon />}
                disabled={props.busy}
                onClick={() =>
                  void choose(() =>
                    chooseWorkspaceFolder(undefined, t('Choose a Project or Folder')),
                  )
                }
              />
              <IconButton
                label={t('Choose File or App')}
                icon={<DocumentIcon />}
                disabled={props.busy}
                onClick={() => void choose(() => chooseFile(t('Choose a File or Application')))}
              />
            </>
          )}
        </div>
      </header>

      {dragging ? (
        <StatusBanner tone="info" role="status">
          {t('Drop the item to review its related files.')}
        </StatusBanner>
      ) : null}
      <ScanError error={error} />
      <UpdateNotice error={scan.updateError} onRetry={scan.update} />
      {scan.running ? (
        <StatusBanner tone="neutral" role="status">
          {t('Looking for related files…')}
        </StatusBanner>
      ) : null}
      {review?.warnings.map((warning) => (
        <StatusBanner tone="warning" role="status" key={warning}>
          {translateMessage(t, warning)}
        </StatusBanner>
      ))}

      {!review && !scan.running ? (
        <InstalledApplications
          installed={installed}
          busy={props.busy}
          onChoose={(path) => void inspect(path)}
        />
      ) : null}

      {review && target ? (
        <>
          <Target target={target} />
          {review.candidates.length === 1 && target.candidateId ? (
            <p className="muted-copy">{t('Nothing else provably belongs to this item.')}</p>
          ) : null}
          {/* Stays mounted when a cleanup empties the list, so its result can be read. */}
          <ReviewList
            label={t('Related files')}
            review={review}
            busy={props.busy || scan.running}
            onRunningChange={props.onRunningChange}
            list={props.list}
            onFinished={finish}
            onOpened={() => {
              cleanupOpen.current = true;
            }}
            onClosed={() => {
              cleanupOpen.current = false;
              if (targetRemoved.current) {
                targetRemoved.current = false;
                scan.clear();
              }
            }}
          />
        </>
      ) : null}
    </section>
  );
}

/** What was picked, where it is, and where to read about it. */
function Target({ target }: { target: RelatedTarget }) {
  const t = useTranslate();
  const detail = translateMessage(t, target.detail);
  const unsupported = target.kind === 'unsupported';
  const { website, storePage } = target;
  const pages: WebPage[] = [];
  if (website) {
    pages.push({
      label: 'Official website',
      url: website,
      open: () => openApplicationWebsite(target.path),
    });
  }
  if (storePage) {
    pages.push({ label: 'App Store', url: storePage });
  }

  return (
    <div className="related-target">
      <div className="scope-open">
        <div className="title-with-hint">
          <strong>{target.name}</strong>
          {target.version ? (
            <span className="muted-copy">{t('version {version}', { version: target.version })}</span>
          ) : null}
          <Badge tone="neutral">{t(targetKindLabels[target.kind])}</Badge>
          {unsupported ? null : <Hint text={detail} />}
        </div>
        <small title={target.path}>
          {[target.path, target.bundleIdentifier].filter(Boolean).join(' · ')}
        </small>
        {/* Why nothing can be done here must not need a pointer. */}
        {unsupported ? <small className="related-target-detail">{detail}</small> : null}
      </div>
      <PathActions path={target.path}>
        {target.kind === 'application' ? (
          <WebSearchButton
            topic={{
              name: target.name,
              subject: { text: target.name },
              intents: ['officialSite', 'whatIsIt', 'removeCompletely'],
              pages,
            }}
          />
        ) : null}
      </PathActions>
    </div>
  );
}
