import { useState } from 'react';
import { SearchIcon } from '../../../components/icons';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { useTranslate } from '../../../i18n/language';
import { formatBytes, formatCount, formatDay } from '../../../lib/format';
import type { ApplicationSize, InstalledApplication } from '../../../types/applications';
import type { ApplicationSort, InstalledApplicationList } from '../hooks/useInstalledApplications';

type InstalledApplicationsProps = {
  installed: InstalledApplicationList;
  busy: boolean;
  onChoose: (path: string) => void;
};

const sorts: ReadonlyArray<{ id: ApplicationSort; label: string }> = [
  { id: 'size', label: 'Largest first' },
  { id: 'recent', label: 'Recently changed first' },
  { id: 'oldest', label: 'Oldest first' },
  { id: 'name', label: 'By name' },
];

/** Applications to pick from. Picking one only opens its review. */
export function InstalledApplications({ installed, busy, onChoose }: InstalledApplicationsProps) {
  const t = useTranslate();
  const { list, sizes, measuring, error, sort, setSort } = installed;
  const [search, setSearch] = useState('');
  // Rows do not move under the pointer while the sizes arrive.
  const order = sort === 'size' && measuring ? 'name' : sort;
  const matches = sortApplications(
    list?.applications.filter((app) => matchesSearch(app, search)) ?? [],
    order,
    sizes,
  );

  return (
    <section className="installed-applications" aria-labelledby="installed-applications-title">
      <div className="installed-applications-header">
        <h2 id="installed-applications-title">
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
            <select
              className="list-sort"
              value={sort}
              aria-label={t('Sort order')}
              onChange={(event) => setSort(event.currentTarget.value as ApplicationSort)}
            >
              {sorts.map(({ id, label }) => (
                <option key={id} value={id}>
                  {t(label)}
                </option>
              ))}
            </select>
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
        <ul className="review-table app-list" aria-label={t('Installed applications')}>
          {matches.map((app) => {
            const size = sizes[app.path];
            return (
              <li key={app.path}>
                <button
                  type="button"
                  className="app-row"
                  disabled={busy}
                  title={app.path}
                  onClick={() => onChoose(app.path)}
                >
                  <span className="review-row-title">
                    <strong>{app.name}</strong>
                    {app.version ? (
                      <small>{t('version {version}', { version: app.version })}</small>
                    ) : null}
                    {app.lastModifiedMs === undefined ? null : (
                      <small>
                        {t('changed {date}', { date: formatDay(app.lastModifiedMs, t) })}
                      </small>
                    )}
                  </span>
                  <span className="review-row-note">
                    {app.path} · {app.bundleIdentifier}
                  </span>
                  <span className="review-row-meta">
                    {size ? (
                      <strong>
                        {size.partial
                          ? t('{size} or more', { size: formatBytes(size.logicalBytes) })
                          : formatBytes(size.logicalBytes)}
                      </strong>
                    ) : (
                      <small>{t(measuring ? 'Measuring…' : 'Not measured')}</small>
                    )}
                  </span>
                </button>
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

function sortApplications(
  applications: InstalledApplication[],
  sort: ApplicationSort,
  sizes: Record<string, ApplicationSize>,
) {
  // What is unknown comes last in every order. The list arrives in the order of names.
  const rank = (app: InstalledApplication) => {
    switch (sort) {
      case 'size':
        return -(sizes[app.path]?.logicalBytes ?? -1);
      case 'recent':
        return -(app.lastModifiedMs ?? -1);
      case 'oldest':
        return app.lastModifiedMs ?? Number.MAX_VALUE;
      default:
        return 0;
    }
  };
  return [...applications].sort((left, right) => rank(left) - rank(right));
}

function matchesSearch(app: InstalledApplication, search: string) {
  const text = search.trim().toLowerCase();
  return [app.name, app.bundleIdentifier].some((value) => value.toLowerCase().includes(text));
}
