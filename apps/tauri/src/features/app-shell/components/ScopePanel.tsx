import {
  AddFolderArt,
  BellIcon,
  CloseIcon,
  DiskArt,
  FolderArt,
  HiddenIcon,
  LockIcon,
  PlusIcon,
  RefreshIcon,
} from '../../../components/icons';
import type { ReactNode } from 'react';
import { Hint, IconButton } from '../../../components/ui/IconButton';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate, type Translate } from '../../../i18n/language';
import { formatBytes, formatCount, formatDate } from '../../../lib/format';
import { leafName } from '../../../model/presentation';
import { lowVolumes } from '../../../model/workspaces';
import { folderSizeText } from './FolderShare';
import type { FolderSize } from '../hooks/useFolderSize';
import type {
  MountedVolume,
  PreferenceChange,
  Preferences,
  SavedWorkspace,
} from '../../../types/workspaces';

const GB = 1000 ** 3;
const THRESHOLDS = [5, 10, 20, 50, 100];

type ScopeProps = {
  preferences: Preferences;
  busy: boolean;
  onAddFolder: (kind: 'addWorkspace' | 'addExclusion' | 'keep') => void;
  onChange: (change: PreferenceChange) => void;
};

function volumeName(path: string, t: Translate) {
  return path === '/' ? t('Startup disk') : leafName(path);
}

/** Volumes with less space than the user wants. */
export function LowSpaceWarnings({
  volumes,
  preferences,
}: {
  volumes: MountedVolume[];
  preferences: Preferences;
}) {
  const t = useTranslate();
  return (
    <>
      {lowVolumes(volumes, preferences).map((volume) => (
        <StatusBanner tone="warning" role="alert" key={volume.path}>
          {t('{volume} has only {size} available, which is below your limit.', {
            volume: volumeName(volume.path, t),
            size: formatBytes(volume.availableBytes),
          })}
        </StatusBanner>
      ))}
    </>
  );
}

/** The name of a folder, with its parent when another one has the same name. */
function folderName(path: string, workspaces: SavedWorkspace[]) {
  const name = leafName(path);
  if (!workspaces.some((other) => other.path !== path && leafName(other.path) === name)) {
    return name;
  }
  return path.split(/[\\/]/).filter(Boolean).slice(-2).join('/');
}

/** What the last analysis found. The artifacts are only a part of the folder. */
function scanSummary({ lastScan }: SavedWorkspace, t: Translate) {
  return lastScan
    ? t(
        lastScan.partial
          ? 'Artifacts: {count}, {size} or more · scanned {date}'
          : 'Artifacts: {count}, {size} · scanned {date}',
        {
          size: formatBytes(lastScan.logicalBytes),
          count: formatCount(lastScan.artifacts),
          date: formatDate(lastScan.finishedMs, t),
        },
      )
    : t('Never scanned');
}

/** The folders that are scanned together. */
export function SavedWorkspaces(
  props: ScopeProps & {
    onOpenWorkspace: (path: string) => void;
    /** What the whole folder takes on the disk. */
    sizeOf: (path: string) => FolderSize;
  },
) {
  const t = useTranslate();
  const { preferences, busy } = props;

  return (
    <section className="view-section" aria-labelledby="workspaces-heading">
      <div className="view-section-header">
        <div className="title-with-hint">
          <h2 id="workspaces-heading">{t('Saved workspaces')}</h2>
          <Hint text={t('Add the folders that hold your projects to scan them together.')} />
        </div>
      </div>
      <ul className="item-grid" aria-label={t('Saved workspaces')}>
        {preferences.workspaces.map((workspace) => {
          const { path } = workspace;
          const size = props.sizeOf(path);
          return (
            <li className="item-tile" key={path}>
              <button
                type="button"
                className="item-open"
                title={`${path}\n${scanSummary(workspace, t)}`}
                disabled={busy}
                onClick={() => props.onOpenWorkspace(path)}
              >
                <span className="item-picture">
                  <FolderArt />
                </span>
                <span className="item-name">{folderName(path, preferences.workspaces)}</span>
              </button>
              {size.state === 'unknown' ? null : (
                <span className="item-caption">{folderSizeText(size, t)}</span>
              )}
              <IconButton
                className="item-remove"
                label={t('Remove {path} from saved workspaces', { path })}
                icon={<CloseIcon />}
                disabled={busy}
                onClick={() => props.onChange({ type: 'removeWorkspace', path })}
              />
            </li>
          );
        })}
        <li className="item-tile">
          <button
            type="button"
            className="item-open item-add"
            disabled={busy}
            onClick={() => props.onAddFolder('addWorkspace')}
          >
            <span className="item-picture">
              <AddFolderArt />
            </span>
            <span className="item-name">{t('Add folder')}</span>
          </button>
        </li>
      </ul>
    </section>
  );
}

/** What is scanned but never cleaned, never scanned, and when space is low. */
export function ScopeSettings(
  props: ScopeProps & { volumes: MountedVolume[]; onRefreshVolumes: () => void },
) {
  const t = useTranslate();
  const { preferences, busy } = props;

  return (
    <>
      <PathList
        heading="Kept folders"
        icon={<LockIcon />}
        description="Scanned, but never cleaned."
        empty="Nothing is marked as Keep."
        paths={preferences.kept}
        busy={busy}
        onAdd={() => props.onAddFolder('keep')}
        onRemove={(path) => props.onChange({ type: 'stopKeeping', path })}
      />
      <PathList
        heading="Excluded folders"
        icon={<HiddenIcon />}
        description="Never scanned."
        empty="No folder is excluded."
        paths={preferences.exclusions}
        busy={busy}
        onAdd={() => props.onAddFolder('addExclusion')}
        onRemove={(path) => props.onChange({ type: 'removeExclusion', path })}
      />

      {props.volumes.length ? (
        <section className="settings-section" aria-labelledby="volumes-heading">
          <div className="settings-section-header">
            <h2 id="volumes-heading">
              <BellIcon />
              {t('Low-space warnings')}
            </h2>
            <IconButton
              label={t('Refresh')}
              about={t('Volumes')}
              icon={<RefreshIcon />}
              onClick={props.onRefreshVolumes}
            />
          </div>
          <ul className="settings-group scope-list" aria-label={t('Volumes')}>
            {props.volumes.map((volume) => {
              const threshold = preferences.thresholds.find((item) => item.volume === volume.path);
              const warnBelow = threshold ? Math.round(threshold.minimumAvailableBytes / GB) : 0;
              // A value saved in other units is still shown as it is.
              const choices = [...new Set([...THRESHOLDS, warnBelow])]
                .filter(Boolean)
                .sort((left, right) => left - right);
              return (
                <li key={volume.path}>
                  <DiskArt small />
                  <span className="scope-open">
                    <strong>{volumeName(volume.path, t)}</strong>
                    <small>
                      {t('{available} available of {total}', {
                        available: formatBytes(volume.availableBytes),
                        total: formatBytes(volume.totalBytes),
                      })}
                    </small>
                  </span>
                  <label className="scope-meta">
                    {t('Warn below')}{' '}
                    <select
                      aria-label={t('Low space warning for {path}', { path: volume.path })}
                      value={warnBelow}
                      onChange={(event) => {
                        const gb = Number(event.currentTarget.value);
                        props.onChange(
                          gb
                            ? {
                                type: 'setThreshold',
                                volume: volume.path,
                                minimumAvailableBytes: gb * GB,
                              }
                            : { type: 'clearThreshold', volume: volume.path },
                        );
                      }}
                    >
                      <option value={0}>{t('Off')}</option>
                      {choices.map((gb) => (
                        <option key={gb} value={gb}>
                          {gb} GB
                        </option>
                      ))}
                    </select>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function PathList({
  heading,
  icon,
  description,
  empty,
  paths,
  busy,
  onAdd,
  onRemove,
}: {
  heading: string;
  icon: ReactNode;
  description: string;
  empty: string;
  paths: string[];
  busy: boolean;
  onAdd: () => void;
  onRemove: (path: string) => void;
}) {
  const t = useTranslate();
  return (
    <section className="settings-section" aria-label={t(heading)}>
      <div className="settings-section-header">
        <h2>
          {icon}
          {t(heading)}
        </h2>
        <Hint text={t(description)} />
        <IconButton
          label={t('Add folder')}
          about={t(heading)}
          icon={<PlusIcon />}
          disabled={busy}
          onClick={onAdd}
        />
      </div>
      {paths.length ? (
        <ul className="settings-group scope-list" aria-label={t(heading)}>
          {paths.map((path) => (
            <li key={path}>
              <FolderArt small />
              <span className="scope-open" title={path}>
                <strong>{leafName(path)}</strong>
                <small>{path}</small>
              </span>
              <IconButton
                label={t('Remove {path} from {list}', { path, list: t(heading).toLowerCase() })}
                icon={<CloseIcon />}
                disabled={busy}
                onClick={() => onRemove(path)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="settings-group muted-copy">{t(empty)}</p>
      )}
    </section>
  );
}
