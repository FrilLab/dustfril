import { useEffect } from 'react';
import { formatBytes } from '../../lib/format';
import type { CleanupCandidate, DeleteMode, Recommendation } from '../../types/workflow';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

type CleanupDialogProps = {
  open: boolean;
  itemCount: number;
  totalBytes: number;
  deleteMode: DeleteMode;
  selectedItems: CleanupCandidate[];
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
};

export function CleanupDialog(props: CleanupDialogProps) {
  useEffect(() => {
    if (!props.open) {
      return;
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !props.busy) {
        props.onCancel();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [props.busy, props.onCancel, props.open]);

  if (!props.open) {
    return null;
  }

  const isTrash = props.deleteMode === 'Trash';
  const actionLabel = isTrash ? 'Move to Trash' : 'Delete Permanently';
  const recommendedItems = props.selectedItems.filter(
    (item) => item.recommendation === 'SafeToClean',
  );
  const manuallySelectedItems = props.selectedItems.filter(
    (item) => item.recommendation !== 'SafeToClean',
  );

  return (
    <div className="dialog-backdrop">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cleanup-dialog-title"
        className={`cleanup-dialog${isTrash ? '' : ' cleanup-dialog-danger'}`}
      >
        <div className="dialog-header">
          <h2 id="cleanup-dialog-title">{actionLabel}?</h2>
          <Badge tone={isTrash ? 'info' : 'danger'}>
            {isTrash ? 'Recoverable' : 'Irreversible'}
          </Badge>
        </div>

        <p className="dialog-copy">
          {isTrash
            ? 'The selected artifacts will be moved to the system Trash, where they can still be recovered. Disk space is released only after you empty the Trash.'
            : 'This permanently deletes the selected artifacts. This action cannot be undone.'}
        </p>

        <div className="dialog-summary">
          <span>{props.itemCount} selected</span>
          <strong>{formatBytes(props.totalBytes)}</strong>
        </div>

        {props.selectedItems.length ? (
          <div className="dialog-paths">
            {recommendedItems.length ? (
              <ReviewGroup title="Recommended" items={recommendedItems} />
            ) : null}
            {manuallySelectedItems.length ? (
              <ReviewGroup title="Manually selected" items={manuallySelectedItems} />
            ) : null}
          </div>
        ) : null}

        <div className="dialog-actions">
          <Button variant="secondary" size="sm" onClick={props.onCancel} disabled={props.busy}>
            Cancel
          </Button>
          <Button
            variant={isTrash ? 'primary' : 'danger'}
            size="sm"
            onClick={() => void props.onConfirm()}
            disabled={props.busy}
            className={`button-confirm${isTrash ? '' : ' button-confirm-danger'}`}
          >
            {props.busy ? 'Cleaning…' : actionLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ReviewGroup({ title, items }: { title: string; items: CleanupCandidate[] }) {
  return (
    <div className="dialog-review-group">
      <span className="control-label">{title}</span>
      <ul>
        {items.slice(0, 5).map((item) => (
          <li key={item.path} title={item.path}>
            <span>{item.path}</span>
            {item.recommendation !== 'SafeToClean' ? (
              <small>{recommendationLabel(item.recommendation)}</small>
            ) : null}
          </li>
        ))}
        {items.length > 5 ? <li className="dialog-more">+ {items.length - 5} more</li> : null}
      </ul>
    </div>
  );
}

function recommendationLabel(recommendation: Recommendation) {
  switch (recommendation) {
    case 'NeedsReview':
      return 'Needs Review';
    case 'Keep':
      return 'Keep';
    case 'SafeToClean':
      return 'Recommended';
  }
}
