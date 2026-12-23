import { useRef, useState } from 'react';
import { AsyncStatePanel } from '../../../components/AsyncStatePanel/AsyncStatePanel';
import { ReviewList } from '../../../components/ReviewList/ReviewList';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { chooseFile, chooseWorkspaceFolder } from '../../../lib/tauri';
import { targetKindLabels } from '../../../model/review';
import type { CleanupResultResponse } from '../../../types/workflow';
import type { ReviewScan } from '../hooks/useReviewScan';

type RelatedFilesViewProps = {
  scan: ReviewScan<string>;
  busy: boolean;
  onRunningChange: (running: boolean) => void;
  onCleanupFinished: () => unknown;
  /** Opens the Explorer with a name to search for in a folder the user picks. */
  onSearch: (name: string) => void;
};

export function RelatedFilesView(props: RelatedFilesViewProps) {
  const { scan } = props;
  const { review } = scan;
  const target = review?.target;
  const [chooserError, setChooserError] = useState<string | null>(null);
  const targetRemoved = useRef(false);
  const error = chooserError ?? scan.error;

  async function choose(chooser: () => Promise<string | null>) {
    try {
      setChooserError(null);
      const path = await chooser();
      if (path) {
        // The previous target must not stay on screen while this one resolves.
        scan.clear();
        await scan.scan(path);
      }
    } catch (invokeError) {
      setChooserError(String(invokeError));
    }
  }

  async function finish(result: CleanupResultResponse) {
    const outcome = result.items?.find((item) => item.path === target?.path);
    targetRemoved.current =
      outcome?.status === 'movedToTrash' || outcome?.status === 'removed';
    await Promise.all([
      targetRemoved.current || !target ? null : scan.scan(target.path),
      props.onCleanupFinished(),
    ]);
  }

  return (
    <section className="view-scroll" aria-labelledby="related-files-title">
      <header className="view-header">
        <div className="view-header-copy">
          <h1 id="related-files-title">Related files</h1>
          <p className="view-subtitle">
            Choose a project, file, tool cache, or application to see what provably belongs to it.
            The item you choose is never selected for you.
          </p>
        </div>
        <div className="view-header-actions">
          {scan.running ? (
            <Button variant="secondary" size="sm" onClick={scan.stop} disabled={scan.stopping}>
              {scan.stopping ? 'Stopping…' : 'Stop'}
            </Button>
          ) : (
            <>
              <Button
                variant={review ? 'secondary' : 'primary'}
                size="sm"
                disabled={props.busy}
                onClick={() =>
                  void choose(() => chooseWorkspaceFolder(undefined, 'Choose a Project or Folder'))
                }
              >
                Choose Folder
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={props.busy}
                onClick={() => void choose(() => chooseFile('Choose a File or Application'))}
              >
                Choose File or App
              </Button>
            </>
          )}
        </div>
      </header>

      {error ? (
        <StatusBanner tone="danger" role="alert">
          {error}
        </StatusBanner>
      ) : null}
      {scan.running ? (
        <StatusBanner tone="neutral" role="status">
          Looking for related files…
        </StatusBanner>
      ) : null}
      {review?.warnings.map((warning) => (
        <StatusBanner tone="warning" role="status" key={warning}>
          {warning}
        </StatusBanner>
      ))}

      {!review && !scan.running && !error ? (
        <AsyncStatePanel
          status="empty"
          title="Choose an item to inspect"
          description="DustFril looks only at documented locations. It never searches your disk for similar names."
        />
      ) : null}

      {review && target ? (
        <>
          <div className="related-target">
            <div className="scope-open">
              <strong>
                {target.name} <Badge tone="neutral">{targetKindLabels[target.kind]}</Badge>
              </strong>
              <small title={target.path}>{target.path}</small>
              {target.bundleIdentifier ? (
                <small>
                  {target.bundleIdentifier}
                  {target.version ? ` · version ${target.version}` : ''}
                </small>
              ) : null}
              <small>{target.detail}</small>
            </div>
            <Button
              variant="ghost"
              size="sm"
              disabled={props.busy}
              title="Searches a folder you choose. Results are never selected."
              onClick={() => props.onSearch(target.name)}
            >
              Search by name…
            </Button>
          </div>
          {review.candidates.length === 1 && target.candidateId ? (
            <p className="muted-copy">Nothing else provably belongs to this item.</p>
          ) : null}
          {/* Stays mounted when a cleanup empties the list, so its result can be read. */}
          <ReviewList
            label="Related files"
            review={review}
            busy={props.busy || scan.running}
            onRunningChange={props.onRunningChange}
            onFinished={finish}
            onClosed={() => {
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
