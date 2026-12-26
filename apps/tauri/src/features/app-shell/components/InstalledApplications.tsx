import { useState } from 'react';
import { SearchIcon } from '../../../components/icons';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { formatBytes, formatCount } from '../../../lib/format';
import type { InstalledApplication } from '../../../types/applications';
import type { InstalledApplicationList } from '../hooks/useInstalledApplications';

type InstalledApplicationsProps = {
  installed: InstalledApplicationList;
  busy: boolean;
  onChoose: (path: string) => void;
};

/** Applications to pick from. Picking one only opens its review. */
export function InstalledApplications({ installed, busy, onChoose }: InstalledApplicationsProps) {
  const t = useTranslate();
  const [search, setSearch] = useState('');
  const { list, sizes, measuring, error } = installed;
  const matches = list?.applications.filter((app) => matchesSearch(app, search)) ?? [];

  return (
    <section className="installed-applications" aria-labelledby="installed-applications-title">
      <div className="installed-applications-header">
        <h2 id="installed-applications-title" className="review-group-title">
          {t('Installed applications')}
          {list?.supported ? ` (${formatCount(list.applications.length)})` : ''}
        </h2>
        {list?.applications.length ? (
          <>
            <label className="workspace-search">
              <SearchIcon />
              <input
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
                data-view-search
                placeholder={t('Search applications')}
                aria-label={t('Search applications')}
                spellCheck={false}
              />
            </label>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => (measuring ? installed.stop() : void installed.measure())}
            >
              {t(measuring ? 'Stop' : 'Measure sizes')}
            </Button>
          </>
        ) : null}
      </div>

      {error ? (
        <StatusBanner tone="danger" role="alert">
          {error}
        </StatusBanner>
      ) : null}
      {!list && !error ? (
        <p className="muted-copy" role="status">
          {t('Reading installed applications…')}
        </p>
      ) : null}
      {list && !list.supported ? (
        <p className="muted-copy">{t('Applications can only be listed on macOS.')}</p>
      ) : null}
      {list?.unreadableFolders.map((folder) => (
        <StatusBanner tone="warning" key={folder}>
          {t('{path} could not be read.', { path: folder })}
        </StatusBanner>
      ))}

      {matches.length ? (
        <ul className="scope-list" aria-label={t('Installed applications')}>
          {matches.map((app) => {
            const size = sizes[app.path];
            return (
              <li key={app.path}>
                <button
                  type="button"
                  className="scope-open"
                  disabled={busy}
                  onClick={() => onChoose(app.path)}
                >
                  <strong>{app.name}</strong>
                  <small>
                    {app.bundleIdentifier}
                    {app.version ? ` · ${t('version {version}', { version: app.version })}` : ''}
                  </small>
                  <small title={app.path}>{app.path}</small>
                </button>
                {size ? (
                  <strong className="cache-row-size">
                    {size.partial
                      ? t('{size} or more', { size: formatBytes(size.logicalBytes) })
                      : formatBytes(size.logicalBytes)}
                  </strong>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {list?.supported && !matches.length ? (
        <p className="muted-copy">
          {t(list.applications.length ? 'No application matches.' : 'No applications were found.')}
        </p>
      ) : null}
      {list?.supported ? (
        <p className="muted-copy">
          {t('Applications from Apple are not listed.')}
          {list.unreadable
            ? ` ${t('Left out because their metadata could not be read: {count}.', { count: list.unreadable })}`
            : ''}
        </p>
      ) : null}
    </section>
  );
}

function matchesSearch(app: InstalledApplication, search: string) {
  const text = search.trim().toLowerCase();
  return [app.name, app.bundleIdentifier].some((value) => value.toLowerCase().includes(text));
}
