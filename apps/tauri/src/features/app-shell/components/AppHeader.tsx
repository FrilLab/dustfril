import { FolderIcon } from '../../../components/icons';
import { Button } from '../../../components/ui/Button';
import { useTranslate } from '../../../i18n/language';
import { leafName } from '../../../model/presentation';
import { ALL_WORKSPACES } from '../../../model/workspaces';

type AppHeaderProps = {
  root: string;
  /** Saved workspaces, in the order the user added them. */
  workspaces: string[];
  /** Whether the active view works on every saved workspace together. */
  allWorkspaces: boolean;
  allowAll: boolean;
  busy: boolean;
  busyLabel: string | null;
  showAnalyzeAction: boolean;
  canAnalyze: boolean;
  onSelectScope: (scope: string) => void;
  onAddWorkspace: () => void | Promise<void>;
  onAnalyzeWorkspace: () => void | Promise<void>;
};

export function AppHeader(props: AppHeaderProps) {
  const t = useTranslate();
  const unsaved = props.root && !props.workspaces.includes(props.root);
  const showAll = props.allWorkspaces && props.allowAll;

  return (
    <header className="app-topbar">
      <div className="topbar-left">
        {props.root || props.workspaces.length ? (
          <label className="workspace-picker" title={showAll ? undefined : props.root}>
            <FolderIcon />
            <select
              aria-label="Workspace"
              value={showAll ? ALL_WORKSPACES : props.root}
              disabled={props.busy}
              onChange={(event) => props.onSelectScope(event.currentTarget.value)}
            >
              {props.allowAll && props.workspaces.length > 1 ? (
                <option value={ALL_WORKSPACES}>{t('All saved workspaces')}</option>
              ) : null}
              {props.workspaces.map((path) => (
                <option key={path} value={path}>
                  {leafName(path)}
                </option>
              ))}
              {unsaved ? <option value={props.root}>{leafName(props.root)}</option> : null}
            </select>
          </label>
        ) : null}
        <Button
          variant={props.root ? 'ghost' : 'primary'}
          size="sm"
          onClick={() => void props.onAddWorkspace()}
          disabled={props.busy}
        >
          {t('Add Workspace')}
        </Button>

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
            {t(props.busy ? 'Analyzing…' : showAll ? 'Analyze All' : 'Analyze Workspace')}
          </Button>
        ) : null}
      </div>
    </header>
  );
}
