import type { ReactNode } from 'react';
import {
  CacheArt,
  CheckIcon,
  ChevronDownIcon,
  FolderArt,
  LeftoverArt,
  PauseIcon,
  PlayIcon,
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
import { localPreference } from '../../../lib/localPreference';
import {
  checkLabels,
  checkStateLabels,
  groupDetails,
  type CleanupCheck,
  type CleanupCheckId,
} from '../../../model/cleanupOverview';
import { candidateTitle, verdicts } from '../../../model/review';
import type { CleanupGroup, Verdict } from '../../../types/review';
import type { CleanupOverviewState } from '../hooks/useCleanupOverview';

const checkArt: Record<CleanupCheckId, (small?: boolean) => ReactNode> = {
  workspace: (small) => <FolderArt small={small} />,
  projectCaches: (small) => <CacheArt small={small} tone="artifact" />,
  caches: (small) => <CacheArt small={small} />,
  leftovers: (small) => <LeftoverArt small={small} />,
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
  /** Opens the page of a check, at one of its items where that is possible. */
  onOpen: OpenCheck;
};

type OpenCheck = (check: CleanupCheckId, path?: string) => void;

/** What can be removed, from every check that has run. Nothing is removed here. */
export function CleanupOverview({ overview, busy, onOpen }: CleanupOverviewProps) {
  const t = useTranslate();
  const { checks, summary } = overview;
  const started = overview.running || checks.some(({ state }) => state !== 'idle');
  const complete =
    !overview.running &&
    overview.stoppedAt === null &&
    checks.every(({ state }) => state === 'done' || state === 'unsupported');

  return (
    <section className="view-section" aria-labelledby="cleanup-overview-heading">
      <div className="view-section-header">
        <div className="title-with-hint">
          <h2 id="cleanup-overview-heading">{t('What can be removed')}</h2>
          <Hint text={t('Nothing is changed or sent anywhere.')} />
        </div>
      </div>
      <ul className="item-grid" aria-label={t('Checks')}>
        <CheckAll overview={overview} started={started} complete={complete} busy={busy} />
        {checks.map((check) => (
          <CheckTile key={check.id} check={check} started={started} onOpen={onOpen} />
        ))}
      </ul>
      {overview.error ? (
        <StatusBanner tone="danger" role="alert">
          {translateMessage(t, overview.error)}
        </StatusBanner>
      ) : null}
      {started ? (
        <div className="cleanup-table">
          <div className="cleanup-row cleanup-row-header" aria-hidden="true">
            <span>{t('Item')}</span>
            <span>{t('Found in')}</span>
            <span className="cleanup-row-size">{t('Size')}</span>
          </div>
          {summary
            ? verdicts.map(({ verdict, title }) => {
                const group = summary.groups.find((item) => item.verdict === verdict);
                return group ? (
                  <Group
                    key={verdict}
                    group={group}
                    title={title}
                    complete={complete}
                    sourceOf={(reviewId) =>
                      checks.find((check) => check.reviewId === reviewId)?.id
                    }
                    onOpen={onOpen}
                  />
                ) : null;
              })
            : null}
          <Unfinished overview={overview} complete={complete} onOpen={onOpen} />
        </div>
      ) : null}
    </section>
  );
}

/** The part of the ring that one check fills, in hundredths. */
const share = (count: number) => 100 / count;
/** Room for the round ends of two neighbors, and a gap between them. */
const ringGap = 9;

/** Starts, pauses, or continues every check. The ring has a part for each of them. */
function CheckAll({
  overview,
  started,
  complete,
  busy,
}: {
  overview: CleanupOverviewState;
  started: boolean;
  complete: boolean;
  busy: boolean;
}) {
  const t = useTranslate();
  const { checks, running, stopping, stoppedAt, current } = overview;
  // An earlier check may have lost its result while the run was paused.
  const next =
    stoppedAt === null
      ? 0
      : checks.findIndex(({ state }, index) => index === stoppedAt || state === 'idle');
  // A check that waits for its turn may still have its earlier result.
  const states = checks.map(({ state }, index) =>
    current === null || index < current ? state : index === current ? 'running' : 'idle',
  );
  const label = running
    ? stopping
      ? 'Stopping…'
      : 'Pause'
    : stoppedAt !== null
      ? 'Continue checking'
      : started
        ? 'Check everything again'
        : 'Check everything';
  return (
    <li className="item-tile check-all">
      <button
        type="button"
        className="item-open"
        aria-describedby={running ? 'check-all-progress' : undefined}
        onClick={running ? overview.stop : () => overview.start(next)}
        disabled={
          running ? stopping : busy || checks.some(({ state }) => state === 'running')
        }
      >
        <span className="item-picture check-all-picture">
          <svg viewBox="0 0 56 56" className="item-art" aria-hidden="true">
            <circle className="check-all-face" cx="28" cy="28" r="20" />
            <g transform="rotate(-90 28 28)">
              {states.map((state, index) => (
                <circle
                  key={checks[index].id}
                  className={`check-all-part check-all-part-${state}`}
                  cx="28"
                  cy="28"
                  r="25.5"
                  pathLength="100"
                  strokeDasharray={`${share(states.length) - ringGap} 100`}
                  strokeDashoffset={-(index * share(states.length) + ringGap / 2)}
                />
              ))}
            </g>
          </svg>
          {running ? <PauseIcon /> : complete ? <RefreshIcon /> : <PlayIcon />}
        </span>
        <span className="item-name">{t(label)}</span>
      </button>
      {current === null ? null : (
        <span id="check-all-progress" className="item-caption">
          {t('{current} of {total}', { current: current + 1, total: checks.length })}
        </span>
      )}
    </li>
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
          {checkArt[check.id]()}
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

type GroupId = Verdict | 'unfinished';

/** The groups that are open. What can go at once and what is missing start open. */
const openGroupsPreference = localPreference<string>(
  'dustfril.overviewGroups',
  (stored) => stored ?? 'safe unfinished',
);

/** The line of a group, which opens and closes what is below it. */
function GroupHead({
  id,
  title,
  icon,
  hint,
  empty = false,
  children,
}: {
  id: GroupId;
  title: string;
  icon: ReactNode;
  hint?: string;
  /** There is nothing below it. */
  empty?: boolean;
  /** What stays in view while the group is closed. */
  children: ReactNode;
}) {
  const [open, toggle] = useOpenGroup(id);
  const className = `cleanup-verdict cleanup-verdict-${id === 'unfinished' ? 'checkFirst' : id}`;
  return (
    <div className={`cleanup-group-head${empty ? '' : ' fold-header'}`}>
      <span className="title-with-hint">
        {empty ? (
          <span className={className}>
            {icon}
            {title}
          </span>
        ) : (
          <button type="button" className={className} aria-expanded={open} onClick={toggle}>
            <ChevronDownIcon />
            {icon}
            {title}
          </button>
        )}
        {hint ? <Hint text={hint} /> : null}
      </span>
      {children}
    </div>
  );
}

function useOpenGroup(id: GroupId) {
  const stored = openGroupsPreference.use().split(' ').filter(Boolean);
  const open = stored.includes(id);
  const toggle = () =>
    openGroupsPreference.set(
      (open ? stored.filter((group) => group !== id) : [...stored, id]).join(' '),
    );
  return [open, toggle] as const;
}

/** The checks that say nothing, or not everything, about this computer yet. */
function Unfinished({
  overview,
  complete,
  onOpen,
}: {
  overview: CleanupOverviewState;
  complete: boolean;
  onOpen: OpenCheck;
}) {
  const t = useTranslate();
  const [open] = useOpenGroup('unfinished');
  const unfinished = overview.checks.filter(({ state }) => state !== 'done');
  if (!unfinished.length) {
    return null;
  }
  const title = t(overview.running ? 'Still checking' : 'Not fully checked');
  return (
    <div role="group" aria-label={title}>
      <GroupHead
        id="unfinished"
        title={title}
        icon={overview.running ? <RefreshIcon /> : <WarningIcon />}
      >
        {overview.running || complete ? null : (
          <span className="cleanup-group-note" role="status">
            {t(
              overview.stoppedAt !== null
                ? 'The check is paused, so there may be more than what is shown.'
                : 'Not every check is complete, so there may be more than what is shown.',
            )}
          </span>
        )}
      </GroupHead>
      <ul className="cleanup-rows" hidden={!open}>
        {unfinished.map((check) => (
          <li key={check.id}>
            <button type="button" className="cleanup-row" onClick={() => onOpen(check.id)}>
              <span className="cleanup-row-item">
                {checkArt[check.id](true)}
                <span>{t(checkLabels[check.id])}</span>
              </span>
              <span className="cleanup-row-reason">{check.detail}</span>
              <span className="cleanup-row-size">{t(checkStateLabels[check.state])}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One answer, with the largest items it is about. */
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
  onOpen: OpenCheck;
}) {
  const t = useTranslate();
  const [open] = useOpenGroup(group.verdict);
  const size = formatBytes(group.bytes);
  return (
    <div role="group" aria-label={t(title)}>
      <GroupHead
        id={group.verdict}
        title={t(title)}
        icon={verdictIcons[group.verdict]}
        hint={t(groupDetails[group.verdict] ?? '')}
        empty={group.items === 0}
      >
        <strong className="cleanup-row-size">
          {group.items
            ? `${group.incomplete || !complete ? t('{size} or more', { size }) : size} · ${countLabel(t, group.items, '{count} item', '{count} items')}`
            : t(complete ? 'Nothing found' : 'Nothing found so far')}
        </strong>
      </GroupHead>
      <ul className="cleanup-rows" hidden={!open}>
        {group.largest.map((item) => {
          const source = sourceOf(item.reviewId);
          const bytes = formatBytes(item.bytes);
          return source ? (
            <li key={item.path}>
              <button
                type="button"
                className="cleanup-row"
                title={item.path}
                onClick={() => onOpen(source, item.path)}
              >
                <span className="cleanup-row-item">
                  {checkArt[source](true)}
                  <span>{candidateTitle(item, t)}</span>
                </span>
                <span className="cleanup-row-source">{t(checkLabels[source])}</span>
                <span className="cleanup-row-size">
                  {item.partial ? t('{size} or more', { size: bytes }) : bytes}
                </span>
              </button>
            </li>
          ) : null;
        })}
      </ul>
      {/* Once every item is listed, the sums say nothing new. */}
      {open && group.items > group.largest.length ? (
        <div className="cleanup-group-parts">
          <span>
            {t(group.largest.length ? 'Everything, by where it was found:' : 'Found in:')}
          </span>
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
      ) : null}
    </div>
  );
}
