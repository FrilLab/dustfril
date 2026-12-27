import { SearchIcon } from '../../../components/icons';
import { Button } from '../../../components/ui/Button';
import { IconButton } from '../../../components/ui/IconButton';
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
  /** Another control of the page is the main one. */
  analyzeIsSecondary: boolean;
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
          <Button
            variant="ghost"
            size="sm"
            title={t('Save this folder as a workspace')}
            onClick={() => void props.onSaveWorkspace()}
            disabled={props.busy}
          >
            {t('Add Workspace')}
          </Button>
        ) : null}

        {props.busyLabel ? (
          <span className="topbar-status-pill" role="status">
            {props.busyLabel}
          </span>
        ) : null}
        {props.check ? (
          <Button
            variant="secondary"
            size="xs"
            onClick={props.check.stop}
            disabled={props.check.stopping}
          >
            {t(props.check.stopping ? 'Stopping…' : 'Stop')}
          </Button>
        ) : null}
      </div>

      <div className="topbar-right">
        {props.showAnalyzeAction ? (
          <Button
            variant={props.analyzeIsSecondary ? 'secondary' : 'primary'}
            size="sm"
            title={
              !showAll && props.root && props.root === props.home
                ? t('The home folder is large. A project folder is faster to analyze.')
                : undefined
            }
            onClick={() => void props.onAnalyzeWorkspace()}
            disabled={!props.canAnalyze}
          >
            {t(props.analyzing ? 'Analyzing…' : showAll ? 'Analyze All' : 'Analyze Workspace')}
          </Button>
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
