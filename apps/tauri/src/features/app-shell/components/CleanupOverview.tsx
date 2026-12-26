import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { countLabel, useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatBytes, formatCount } from '../../../lib/format';
import {
  checkLabels,
  checkStateLabels,
  groupDetails,
  type CleanupCheckId,
} from '../../../model/cleanupOverview';
import { verdicts } from '../../../model/review';
import type { CleanupGroup } from '../../../types/review';
import type { CleanupOverviewState } from '../hooks/useCleanupOverview';

type CleanupOverviewProps = {
  overview: CleanupOverviewState;
  busy: boolean;
  onOpen: (check: CleanupCheckId) => void;
};

/** What can be removed, from every check that has run. Nothing is removed here. */
export function CleanupOverview({ overview, busy, onOpen }: CleanupOverviewProps) {
  const t = useTranslate();
  const { checks, summary } = overview;
  const started = overview.running || checks.some(({ state }) => state !== 'idle');
  const complete =
    !overview.running &&
    !overview.stopped &&
    checks.every(({ state }) => state === 'done' || state === 'unsupported');

  const checkList = (
    <ul className="scope-list" aria-label={t('Checks')}>
      {checks.map((check) => (
        <li key={check.id} className="cleanup-check">
          <span className="cleanup-check-name">{t(checkLabels[check.id])}</span>
          <span
            className="muted-copy"
            role={check.state === 'running' ? 'status' : undefined}
          >
            {t(checkStateLabels[check.state])}
            {check.detail ? ` · ${check.detail}` : ''}
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <section className="view-section" aria-labelledby="cleanup-overview-heading">
      <div className="view-section-header">
        <h2 id="cleanup-overview-heading">{t('What can be removed')}</h2>
        {overview.running ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={overview.stop}
            disabled={overview.stopping}
          >
            {t(overview.stopping ? 'Stopping…' : 'Stop')}
          </Button>
        ) : (
          <Button
            variant={started ? 'secondary' : 'primary'}
            size="sm"
            onClick={overview.start}
            disabled={busy || checks.some(({ state }) => state === 'running')}
          >
            {t(started ? 'Check everything again' : 'Check everything')}
          </Button>
        )}
      </div>
      {started ? null : (
        <p className="muted-copy">
          {t(
            'Looks through the open folder, the developer caches, and what removed applications left behind. Nothing is changed or sent anywhere.',
          )}
        </p>
      )}

      {overview.error ? (
        <StatusBanner tone="danger" role="alert">
          {translateMessage(t, overview.error)}
        </StatusBanner>
      ) : null}
      {started && !overview.running && !complete ? (
        <StatusBanner tone="warning" role="status">
          {t(
            overview.stopped
              ? 'You stopped the check, so there may be more than what is shown.'
              : 'Not every check is complete, so there may be more than what is shown.',
          )}
        </StatusBanner>
      ) : null}

      {started && !complete ? checkList : null}

      {summary
        ? verdicts.map(({ verdict, title }) => {
            const group = summary.groups.find((item) => item.verdict === verdict);
            return group ? (
              <Group
                key={verdict}
                group={group}
                title={title}
                complete={complete}
                sourceOf={(reviewId) => checks.find((check) => check.reviewId === reviewId)?.id}
                onOpen={onOpen}
              />
            ) : null;
          })
        : null}
      {complete ? (
        <details className="quiet-details">
          <summary>{t('What was checked')}</summary>
          {checkList}
        </details>
      ) : null}
    </section>
  );
}

function Group({
  group,
  title,
  complete,
  sourceOf,
  onOpen,
}: {
  group: CleanupGroup;
  title: string;
  complete: boolean;
  sourceOf: (reviewId: string) => CleanupCheckId | undefined;
  onOpen: (check: CleanupCheckId) => void;
}) {
  const t = useTranslate();
  const size = formatBytes(group.bytes);
  return (
    <div className="cleanup-group" role="group" aria-label={t(title)}>
      <div className="cleanup-group-head">
        <strong>{t(title)}</strong>
        <strong className="cleanup-group-size">
          {group.items
            ? `${group.incomplete || !complete ? t('{size} or more', { size }) : size} · ${countLabel(t, group.items, '{count} item', '{count} items')}`
            : t(complete ? 'Nothing found' : 'Nothing found so far')}
        </strong>
      </div>
      {group.items ? <p className="muted-copy">{t(groupDetails[group.verdict] ?? '')}</p> : null}
      <div className="cleanup-group-parts">
        {group.parts.map((part) => {
          const source = sourceOf(part.reviewId);
          return source ? (
            <Button key={part.reviewId} variant="ghost" size="xs" onClick={() => onOpen(source)}>
              {t('{name}: {size} in {count}', {
                name: t(checkLabels[source]),
                size: formatBytes(part.bytes),
                count: formatCount(part.items),
              })}
            </Button>
          ) : null;
        })}
      </div>
    </div>
  );
}
