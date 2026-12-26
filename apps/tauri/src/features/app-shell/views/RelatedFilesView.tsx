import { useEffect, useRef, useState } from 'react';
import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { ReviewList } from '../../../components/ReviewList/ReviewList';
import type { ListState } from '../../../components/ReviewList/useListState';
import { Badge } from '../../../components/ui/Badge';
import { ScanError, UpdateNotice } from '../../../components/OperationNotice';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { chooseFile, chooseWorkspaceFolder, onFileDrag } from '../../../lib/tauri';
import { targetKindLabels } from '../../../model/review';
import type { CleanupResultResponse } from '../../../types/workflow';
import { InstalledApplications } from '../components/InstalledApplications';
import { useInstalledApplications } from '../hooks/useInstalledApplications';
import type { CleanableScan } from '../hooks/useReviewScan';

type DragEvent = Parameters<Parameters<typeof onFileDrag>[0]>[0];

type RelatedFilesViewProps = {
  scan: CleanableScan<string>;
  busy: boolean;
  onRunningChange: (running: boolean) => void;
  /** Follows what the cleanup changed, on every page. */
  onCleanupFinished: (result: CleanupResultResponse | null) => unknown;
  list?: ListState;
  /** Opens the Explorer with a name to search for in a folder the user picks. */
  onSearch: (name: string) => void;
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

  function handleDrag(event: DragEvent) {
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
  const latestDrag = useRef(handleDrag);
  latestDrag.current = handleDrag;

  useEffect(() => {
    let stop: (() => void) | null = null;
    let mounted = true;
    // Outside the desktop window there is nothing to listen to. The buttons
    // still work.
    void Promise.resolve()
      .then(() => onFileDrag((event) => mounted && latestDrag.current(event)))
      .then((unlisten) => {
        if (mounted) {
          stop = unlisten;
        } else {
          unlisten();
        }
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
      stop?.();
    };
  }, []);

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
      <header className="view-header">
        <div className="view-header-copy">
          <h1 id="related-files-title">{t('Related files')}</h1>
          <p className="view-subtitle">
            {t(
              'Choose or drop an application, project, file, or folder to see what belongs to it. The item you choose is never selected for you.',
            )}
          </p>
        </div>
        <div className="view-header-actions">
          {scan.running ? (
            <Button variant="secondary" size="sm" onClick={scan.stop} disabled={scan.stopping}>
              {t(scan.stopping ? 'Stopping…' : 'Stop')}
            </Button>
          ) : (
            <>
              {review ? (
                <Button variant="ghost" size="sm" disabled={props.busy} onClick={scan.clear}>
                  {t('Show applications')}
                </Button>
              ) : null}
              <Button
                variant={review ? 'secondary' : 'primary'}
                size="sm"
                disabled={props.busy}
                onClick={() =>
                  void choose(() =>
                    chooseWorkspaceFolder(undefined, t('Choose a Project or Folder')),
                  )
                }
              >
                {t('Choose Folder')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={props.busy}
                onClick={() => void choose(() => chooseFile(t('Choose a File or Application')))}
              >
                {t('Choose File or App')}
              </Button>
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
        <>
          {error ? null : (
            <AsyncStatePanel
              status="empty"
              title={t('Choose an item to inspect')}
              description={t(
                'Drop an item here or pick an application below. DustFril looks only at documented locations. It never searches your disk for similar names.',
              )}
            />
          )}
          <InstalledApplications
            installed={installed}
            busy={props.busy}
            onChoose={(path) => void inspect(path)}
          />
        </>
      ) : null}

      {review && target ? (
        <>
          <div className="related-target">
            <div className="scope-open">
              <strong>
                {target.name} <Badge tone="neutral">{t(targetKindLabels[target.kind])}</Badge>
              </strong>
              <small title={target.path}>{target.path}</small>
              {target.bundleIdentifier ? (
                <small>
                  {target.bundleIdentifier}
                  {target.version ? ` · ${t('version {version}', { version: target.version })}` : ''}
                </small>
              ) : null}
              <small className="related-target-detail">{translateMessage(t, target.detail)}</small>
            </div>
            <Button
              variant="ghost"
              size="sm"
              disabled={props.busy}
              title={t('Searches a folder you choose. Results are never selected.')}
              onClick={() => props.onSearch(target.name)}
            >
              {t('Search by name…')}
            </Button>
          </div>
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
