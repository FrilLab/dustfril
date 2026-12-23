import { FolderIcon } from '../../../components/icons';
import { Button } from '../../../components/ui/Button';
import { leafName } from '../../../model/presentation';

type AppHeaderProps = {
  root: string;
  busy: boolean;
  busyLabel: string | null;
  showAnalyzeAction: boolean;
  canAnalyze: boolean;
  onChooseWorkspace: () => void | Promise<void>;
  onAnalyzeWorkspace: () => void | Promise<void>;
};

export function AppHeader(props: AppHeaderProps) {
  const workspaceName = props.root ? leafName(props.root) : 'Choose Workspace';

  return (
    <header className="app-topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="workspace-picker"
          onClick={() => void props.onChooseWorkspace()}
          disabled={props.busy}
          title={props.root || 'Choose a workspace folder'}
        >
          <FolderIcon />
          <span className="workspace-picker-name">{workspaceName}</span>
          <span className="workspace-picker-chevron" aria-hidden="true">
            ▾
          </span>
        </button>

        {props.busyLabel ? (
          <span className="topbar-status-pill" role="status">
            {props.busyLabel}
          </span>
        ) : null}
      </div>

      <div className="topbar-right">
        {props.showAnalyzeAction ? (
          <Button
            variant="primary"
            size="sm"
            onClick={() => void props.onAnalyzeWorkspace()}
            disabled={!props.canAnalyze}
          >
            {props.busy ? 'Analyzing…' : 'Analyze Workspace'}
          </Button>
        ) : null}
      </div>
    </header>
  );
}
