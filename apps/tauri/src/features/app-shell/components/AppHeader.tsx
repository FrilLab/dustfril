import { SearchIcon, PlayIcon, PlusIcon } from '../../../components/icons';
import { IconButton, StopButton } from '../../../components/ui/IconButton';
import { useTranslate } from '../../../i18n/language';
import { shortcutLabel } from '../../../lib/platform';
import { PathCombobox } from './PathCombobox';

type AppHeaderProps = {
  root: string;
  /** The resolved home folder, shown as `~`. */
  home: string | null;
  /** Saved workspaces, in the order the user added them. */
  workspaces: string[];
  /** Whether the active view works on every saved workspace together. */
  allWorkspaces: boolean;
  allowAll: boolean;
  busy: boolean;
  analyzing: boolean;
  busyLabel: string | null;
  /** The running check, if it can be stopped. */
  check: { stop: () => void; stopping: boolean } | null;
  showAnalyzeAction: boolean;
  canAnalyze: boolean;
  onSelectScope: (scope: string) => void;
  onOpenPath: (path: string) => Promise<void>;
  onBrowse: () => Promise<void>;
  onSaveWorkspace: () => void | Promise<void>;
  onAnalyzeWorkspace: () => void | Promise<void>;
  onOpenPalette: () => void;
};

export function AppHeader(props: AppHeaderProps) {
  const t = useTranslate();
  const unsaved = props.root && !props.workspaces.includes(props.root);
  const showAll = props.allWorkspaces && props.allowAll;

  return (
    <header className="app-topbar">
      <div className="topbar-left">
        <PathCombobox
          root={props.root}
          home={props.home}
          workspaces={props.workspaces}
          showAll={showAll}
          allowAll={props.allowAll}
          busy={props.busy}
          onSelectScope={props.onSelectScope}
          onOpenPath={props.onOpenPath}
          onBrowse={props.onBrowse}
        />
        {unsaved && !showAll ? (
          <IconButton
            label={t('Add Workspace')}
            detail={t('Save this folder as a workspace')}
            icon={<PlusIcon />}
            onClick={() => void props.onSaveWorkspace()}
            disabled={props.busy}
          />
        ) : null}

        {props.busyLabel ? (
          <span className="topbar-status-pill" role="status">
            {props.busyLabel}
          </span>
        ) : null}
        {props.check ? (
          <StopButton stopping={props.check.stopping} onStop={props.check.stop} />
        ) : null}
      </div>

      <div className="topbar-right">
        {props.showAnalyzeAction ? (
          <IconButton
            variant="primary"
            label={t(
              props.analyzing ? 'Analyzing…' : showAll ? 'Analyze All' : 'Analyze Workspace',
            )}
            detail={
              !showAll && props.root && props.root === props.home
                ? t('The home folder is large. A project folder is faster to analyze.')
                : undefined
            }
            icon={<PlayIcon />}
            onClick={() => void props.onAnalyzeWorkspace()}
            disabled={!props.canAnalyze}
          />
        ) : null}
        <IconButton
          label={`${t('Go to or run')} (${shortcutLabel('K')})`}
          icon={<SearchIcon />}
          onClick={props.onOpenPalette}
        />
      </div>
    </header>
  );
}
