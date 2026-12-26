import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { formatBytes, formatCount, formatDate } from '../../../lib/format';
import { leafName } from '../../../model/presentation';
import { lowVolumes } from '../../../model/workspaces';
import type { MountedVolume, PreferenceChange, Preferences } from '../../../types/workspaces';

const GB = 1000 ** 3;
const THRESHOLDS = [5, 10, 20, 50, 100];

type ScopePanelProps = {
  preferences: Preferences;
  volumes: MountedVolume[];
  busy: boolean;
  onOpenWorkspace: (path: string) => void;
  onAddFolder: (kind: 'addWorkspace' | 'addExclusion' | 'keep') => void;
  onChange: (change: PreferenceChange) => void;
  onRefreshVolumes: () => void;
};

/** Volumes with less space than the user wants. */
export function LowSpaceWarnings({
  volumes,
  preferences,
}: Pick<ScopePanelProps, 'volumes' | 'preferences'>) {
  const t = useTranslate();
  return (
    <>
      {lowVolumes(volumes, preferences).map((volume) => (
        <StatusBanner tone="warning" role="alert" key={volume.path}>
          {t('{volume} has only {size} available, which is below your limit.', {
            volume: volume.path,
            size: formatBytes(volume.availableBytes),
          })}
        </StatusBanner>
      ))}
    </>
  );
}

/** What DustFril scans, skips, and never cleans. */
export function ScopePanel(props: ScopePanelProps) {
  const t = useTranslate();
  const { preferences, busy } = props;

  return (
    <>
      <section className="view-section" aria-labelledby="workspaces-heading">
        <div className="view-section-header">
          <h2 id="workspaces-heading">{t('Saved workspaces')}</h2>
          <Button
            variant="ghost"
            size="xs"
            disabled={busy}
            onClick={() => props.onAddFolder('addWorkspace')}
          >
            {t('Add folder')}
          </Button>
        </div>
        {preferences.workspaces.length ? (
          <ul className="scope-list" aria-label={t('Saved workspaces')}>
            {preferences.workspaces.map(({ path, lastScan }) => (
              <li key={path}>
                <button
                  type="button"
                  className="scope-open"
                  title={path}
                  disabled={busy}
                  onClick={() => props.onOpenWorkspace(path)}
                >
                  <strong>{leafName(path)}</strong>
                  <small>{path}</small>
                </button>
                <span className="scope-meta">
                  {lastScan
                    ? t(
                        lastScan.partial
                          ? '{size} or more · artifacts: {count} · scanned {date}'
                          : '{size} · artifacts: {count} · scanned {date}',
                        {
                          size: formatBytes(lastScan.logicalBytes),
                          count: formatCount(lastScan.artifacts),
                          date: formatDate(lastScan.finishedMs, t),
                        },
                      )
                    : t('Never scanned')}
                </span>
                <Button
                  variant="ghost"
                  size="xs"
                  disabled={busy}
                  aria-label={t('Remove {path} from saved workspaces', { path })}
                  onClick={() => props.onChange({ type: 'removeWorkspace', path })}
                >
                  {t('Remove')}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted-copy">
            {t('Add the folders that hold your projects to scan them together.')}
          </p>
        )}
      </section>

      <details className="view-section scope-more">
        <summary>
          <h2>{t('Kept and excluded folders, low-space warnings')}</h2>
          <span className="view-section-meta">
            {[
              t('Kept: {count}', { count: formatCount(preferences.kept.length) }),
              t('Excluded: {count}', { count: formatCount(preferences.exclusions.length) }),
              t('Warnings: {count}', { count: formatCount(preferences.thresholds.length) }),
            ].join(' · ')}
          </span>
        </summary>
        <PathList
          heading="Kept folders"
          description="Scanned, but never cleaned."
          empty="Nothing is marked as Keep."
          paths={preferences.kept}
          busy={busy}
          onAdd={() => props.onAddFolder('keep')}
          onRemove={(path) => props.onChange({ type: 'stopKeeping', path })}
        />
        <PathList
          heading="Excluded folders"
          description="Never scanned."
          empty="No folder is excluded."
          paths={preferences.exclusions}
          busy={busy}
          onAdd={() => props.onAddFolder('addExclusion')}
          onRemove={(path) => props.onChange({ type: 'removeExclusion', path })}
        />

        {props.volumes.length ? (
          <section className="view-section" aria-labelledby="volumes-heading">
            <div className="view-section-header">
              <h2 id="volumes-heading">{t('Volumes')}</h2>
              <Button variant="ghost" size="xs" onClick={props.onRefreshVolumes}>
                {t('Refresh')}
              </Button>
            </div>
            <ul className="scope-list" aria-label={t('Volumes')}>
              {props.volumes.map((volume) => {
                const threshold = preferences.thresholds.find((item) => item.volume === volume.path);
                const warnBelow = threshold ? Math.round(threshold.minimumAvailableBytes / GB) : 0;
                // A value saved in other units is still shown as it is.
                const choices = [...new Set([...THRESHOLDS, warnBelow])]
                  .filter(Boolean)
                  .sort((left, right) => left - right);
                return (
                  <li key={volume.path}>
                    <span className="scope-open">
                      <strong>{volume.path === '/' ? t('Startup disk') : leafName(volume.path)}</strong>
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
      </details>
    </>
  );
}

function PathList({
  heading,
  description,
  empty,
  paths,
  busy,
  onAdd,
  onRemove,
}: {
  heading: string;
  description: string;
  empty: string;
  paths: string[];
  busy: boolean;
  onAdd: () => void;
  onRemove: (path: string) => void;
}) {
  const t = useTranslate();
  return (
    <section className="view-section" aria-label={t(heading)}>
      <div className="view-section-header">
        <h2>{t(heading)}</h2>
        <Button variant="ghost" size="xs" disabled={busy} onClick={onAdd}>
          {t('Add folder')}
        </Button>
      </div>
      {paths.length ? (
        <ul className="scope-list" aria-label={t(heading)}>
          {paths.map((path) => (
            <li key={path}>
              <span className="scope-open" title={path}>
                <strong>{leafName(path)}</strong>
                <small>{path}</small>
              </span>
              <Button
                variant="ghost"
                size="xs"
                disabled={busy}
                aria-label={t('Remove {path} from {list}', { path, list: t(heading).toLowerCase() })}
                onClick={() => onRemove(path)}
              >
                {t('Remove')}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted-copy">
          {t(empty)} {t(description)}
        </p>
      )}
    </section>
  );
}
