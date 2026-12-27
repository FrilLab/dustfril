import type { ReactNode } from 'react';
import {
  CacheArt,
  CheckIcon,
  FolderArt,
  LeftoverArt,
  QuestionIcon,
  RefreshIcon,
  WarningIcon,
} from '../../../components/icons';
import { Button } from '../../../components/ui/Button';
import { Hint } from '../../../components/ui/IconButton';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { countLabel, useTranslate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatBytes, formatCount } from '../../../lib/format';
import {
  checkLabels,
  checkStateLabels,
  groupDetails,
  type CleanupCheck,
  type CleanupCheckId,
} from '../../../model/cleanupOverview';
import { verdicts } from '../../../model/review';
import type { CleanupGroup, Verdict } from '../../../types/review';
import type { CleanupOverviewState } from '../hooks/useCleanupOverview';

const checkArt: Record<CleanupCheckId, ReactNode> = {
  workspace: <FolderArt />,
  caches: <CacheArt />,
  leftovers: <LeftoverArt />,
};

/** Always beside the same state in words. */
const stateIcons: Partial<Record<CleanupCheck['state'], ReactNode>> = {
  running: <RefreshIcon />,
  done: <CheckIcon />,
  incomplete: <WarningIcon />,
  failed: <WarningIcon />,
};

const verdictIcons: Partial<Record<Verdict, ReactNode>> = {
  safe: <CheckIcon />,
  checkFirst: <WarningIcon />,
  unknown: <QuestionIcon />,
};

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

  return (
    <section className="view-section" aria-labelledby="cleanup-overview-heading">
      <div className="view-section-header">
        <div className="title-with-hint">
          <h2 id="cleanup-overview-heading">{t('What can be removed')}</h2>
          <Hint text={t('Nothing is changed or sent anywhere.')} />
        </div>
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
      <ul className="item-grid" aria-label={t('Checks')}>
        {checks.map((check) => (
          <CheckTile key={check.id} check={check} started={started} onOpen={onOpen} />
        ))}
      </ul>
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

      {checks.map((check) =>
        check.detail ? (
          <p className="muted-copy" key={check.id}>
            <strong>{t(checkLabels[check.id])}</strong>{' '}
            <span>
              {t(checkStateLabels[check.state])} · {check.detail}
            </span>
          </p>
        ) : null,
      )}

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
    </section>
  );
}

/** What a check looks at. Opens the page that shows its items. */
function CheckTile({
  check,
  started,
  onOpen,
}: {
  check: CleanupCheck;
  started: boolean;
  onOpen: (check: CleanupCheckId) => void;
}) {
  const t = useTranslate();
  const name = t(checkLabels[check.id]);
  const captionId = `check-${check.id}-state`;
  const icon = stateIcons[check.state];
  return (
    <li className="item-tile">
      <button
        type="button"
        className="item-open"
        aria-label={t('Open {name}', { name })}
        aria-describedby={started ? captionId : undefined}
        onClick={() => onOpen(check.id)}
      >
        <span className="item-picture">
          {checkArt[check.id]}
          {icon ? <span className={`item-badge item-badge-${check.state}`}>{icon}</span> : null}
        </span>
        <span className="item-name">{name}</span>
      </button>
      {started ? (
        <span
          id={captionId}
          className="item-caption"
          role={check.state === 'running' ? 'status' : undefined}
        >
          {t(checkStateLabels[check.state])}
        </span>
      ) : null}
    </li>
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
        <strong className={`cleanup-verdict cleanup-verdict-${group.verdict}`}>
          {verdictIcons[group.verdict]}
          {t(title)}
        </strong>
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
