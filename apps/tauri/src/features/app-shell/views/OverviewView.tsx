import { useMemo, type ReactNode } from 'react';
import { EmptyState } from '../../../components/EmptyState/EmptyState';
import { DiskArt, FolderArt, HistoryIcon, TrashIcon } from '../../../components/icons';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { IconButton } from '../../../components/ui/IconButton';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { DiskLayoutBar } from '../components/DiskLayoutBar';
import { FolderShare, type OpenFolder } from '../components/FolderShare';
import { DiskSize } from '../../../components/DiskSize';
import { useTranslate, type Translate } from '../../../i18n/language';
import { translateMessage } from '../../../i18n/messages';
import { formatBytes, formatCount, formatDate } from '../../../lib/format';
import {
  cleanupBytes,
  cleanupItemCount,
  cleanupModeLabel,
  historyStatusLabel,
} from '../../../model/activity';
import { leafName, recommendationLabel } from '../../../model/presentation';
import { sortArtifacts } from '../../../model/sorting';
import type { DiskLayout } from '../../../types/disk';
import type {
  ActivityRecord,
  ArtifactAnalysis,
  Recommendation,
  StorageSummary,
  VolumeStorage,
} from '../../../types/workflow';

type OverviewViewProps = {
  root: string;
  analysisReady: boolean;
  storageSummary: StorageSummary | null;
  /** Capacity of the workspace volume, read without scanning. */
  volume?: VolumeStorage | null;
  /** The volumes of the disk, where the system divides it. */
  layout?: DiskLayout | null;
  folder?: OpenFolder | null;
  artifacts: ArtifactAnalysis[];
  reclaimableBytes: number;
  historyEntries: ActivityRecord[];
  error: string | null;
  onInspectArtifact: (path: string) => void;
  onOpenHistory: () => void;
  /** Warnings that come before everything else. */
  notice?: ReactNode;
  /** What can be removed, shown before everything else that needs a scan. */
  cleanup?: ReactNode;
  /** Saved scope, shown before the activity section. */
  children?: ReactNode;
};

export function OverviewView(props: OverviewViewProps) {
  const t = useTranslate();
  const needsReviewArtifacts = props.artifacts.filter(
    (artifact) => artifact.recommendation === 'NeedsReview',
  );
  const largestArtifacts = useMemo(
    () => sortArtifacts(props.artifacts, { column: 'size', direction: 'desc' }).slice(0, 5),
    [props.artifacts],
  );
  const lastCleanup = useMemo(
    () =>
      props.historyEntries
        .filter((entry) => entry.kind === 'Cleanup')
        .reduce<ActivityRecord | null>(
          (latest, entry) =>
            latest === null ||
            entry.timestampMs > latest.timestampMs ||
            (entry.timestampMs === latest.timestampMs && entry.id > latest.id)
              ? entry
              : latest,
          null,
        ),
    [props.historyEntries],
  );
  const needsReviewBytes = needsReviewArtifacts.reduce(
    (total, artifact) => total + artifact.sizeBytes,
    0,
  );
  const totalDetectedBytes =
    props.storageSummary?.status === 'available'
      ? props.storageSummary.detectedDevelopmentBytes
      : props.artifacts.reduce((total, artifact) => total + artifact.sizeBytes, 0);

  const volume: VolumeStorage | null =
    props.storageSummary?.status === 'available' ? props.storageSummary : (props.volume ?? null);

  return (
    <div className="view-scroll overview-view">
      {props.notice}

      <StorageSection
        analysisReady={props.analysisReady}
        summary={props.storageSummary}
        volume={volume}
        layout={props.layout ?? null}
        folder={props.folder ?? null}
      />

      {props.cleanup}

      {props.error ? (
        <StatusBanner tone="warning" role="status">
          {translateMessage(t, props.error)}
        </StatusBanner>
      ) : null}

      {props.analysisReady || largestArtifacts.length ? (
      <section className="view-section" aria-labelledby="largest-artifacts-heading">
        <div className="view-section-header">
          <h2 id="largest-artifacts-heading">{t('Largest artifacts')}</h2>
          {largestArtifacts.length ? (
            <span className="view-section-meta">
              {props.analysisReady
                ? t('Top {count}', { count: largestArtifacts.length })
                : t('Largest so far')}
            </span>
          ) : null}
        </div>
        {props.analysisReady && largestArtifacts.length ? (
          <p className="muted-copy">
            {[
              `${artifactCount(props.artifacts.length, t)} · ${formatBytes(totalDetectedBytes)}`,
              `${t('Recommended cleanup')} ${formatBytes(props.reclaimableBytes)}`,
              `${t('Needs review')} ${formatBytes(needsReviewBytes)}`,
            ].join(' · ')}
          </p>
        ) : null}
        {largestArtifacts.length ? (
          <div className="overview-artifact-table" role="table" aria-label={t('Largest artifacts')}>
            <div className="overview-artifact-row overview-artifact-row-header" role="row">
              <span role="columnheader">{t('Project')}</span>
              <span role="columnheader">{t('Artifact')}</span>
              <span role="columnheader" className="overview-artifact-size">
                {t('Size')}
              </span>
              <span role="columnheader">{t('Status')}</span>
            </div>
            {largestArtifacts.map((artifact) => (
              <button
                type="button"
                className="overview-artifact-row overview-artifact-row-button"
                key={artifact.path}
                onClick={() => props.onInspectArtifact(artifact.path)}
                aria-label={t('Inspect {project} {artifact}', {
                  project: artifact.project.displayName,
                  artifact: leafName(artifact.path),
                })}
              >
                <span className="overview-artifact-project">
                  <FolderArt small />
                  <span>{artifact.project.displayName}</span>
                </span>
                <span className="mono">{leafName(artifact.path)}</span>
                <span className="overview-artifact-size">
                  {formatBytes(artifact.sizeBytes)}
                  <DiskSize bytes={artifact.sizeBytes} footprint={artifact.footprint} />
                </span>
                <span>
                  <Badge tone={recommendationBadgeTone(artifact.recommendation)}>
                    {t(recommendationLabel(artifact.recommendation))}
                  </Badge>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <EmptyState compact message={t('No supported development artifacts were found.')} />
        )}
      </section>
      ) : null}

      {props.children}

      <section className="view-section" aria-labelledby="last-cleanup-heading">
        <div className="view-section-header">
          <h2 id="last-cleanup-heading">{t('Recent cleanup')}</h2>
          <IconButton
            label={t('View history')}
            icon={<HistoryIcon />}
            onClick={props.onOpenHistory}
          />
        </div>
        {lastCleanup ? (
          <LastCleanupSummary entry={lastCleanup} />
        ) : (
          <p className="muted-copy">{t('No cleanup operations yet.')}</p>
        )}
      </section>
    </div>
  );
}

function artifactCount(count: number, t: Translate) {
  return t(count === 1 ? '{count} artifact' : '{count} artifacts', { count: formatCount(count) });
}

function usedOf({ usedBytes, totalBytes }: VolumeStorage, t: Translate) {
  return t('{used} used of {total}', {
    used: formatBytes(usedBytes),
    total: formatBytes(totalBytes),
  });
}

function StorageSection({
  analysisReady,
  summary,
  volume,
  layout,
  folder,
}: {
  analysisReady: boolean;
  summary: StorageSummary | null;
  volume: VolumeStorage | null;
  layout: DiskLayout | null;
  folder: OpenFolder | null;
}) {
  const t = useTranslate();
  const measured = analysisReady && summary?.status === 'available' ? summary : null;

  return (
    <section className="storage-section" aria-label={t('Volume storage')}>
      <DiskArt />
      <div className="storage-block">
        {layout ? (
          <DiskLayoutBar
            layout={layout}
            folder={folder}
            artifactBytes={measured?.detectedDevelopmentBytes ?? null}
          />
        ) : measured ? (
          <AvailableStorage summary={measured} />
        ) : analysisReady ? (
          <StatusBanner tone="neutral" role="status">
            <strong>{t('Storage unavailable:')}</strong>{' '}
            {summary?.status === 'unavailable'
              ? translateMessage(t, summary.reason)
              : t('No storage summary was returned for this analysis.')}
          </StatusBanner>
        ) : volume ? (
          <VolumeOnlyStorage volume={volume} />
        ) : (
          <p className="muted-copy">
            {t('Available storage')}: {t('Unavailable')}
          </p>
        )}
        {folder && !layout ? (
          <FolderShare
            folder={folder}
            whole={volume && { name: null, usedBytes: volume.usedBytes }}
          />
        ) : null}
        {measured?.partial ? (
          <StatusBanner tone="warning" role="status">
            {measured.warnings.map((warning) => translateMessage(t, warning)).join(' ') ||
              t('Partial analysis: some filesystem entries could not be measured.')}
          </StatusBanner>
        ) : null}
      </div>
    </section>
  );
}

/** Capacity alone. Nothing has been measured, so used space has no breakdown. */
function VolumeOnlyStorage({ volume }: { volume: VolumeStorage }) {
  const t = useTranslate();
  const usedPercent = volume.totalBytes ? (volume.usedBytes / volume.totalBytes) * 100 : 0;

  return (
    <>
      <div className="storage-bar-header">
        <strong>
          {usedOf(volume, t)}
        </strong>
        <span>
          {t('Available')} {formatBytes(volume.availableBytes)}
        </span>
      </div>
      <div
        className="storage-bar-track"
        role="progressbar"
        aria-label={t('Used storage')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(usedPercent)}
      >
        <span className="storage-bar-used" style={{ width: `${usedPercent}%` }} />
      </div>
    </>
  );
}

function AvailableStorage({
  summary,
}: {
  summary: Extract<StorageSummary, { status: 'available' }>;
}) {
  const t = useTranslate();
  const usedPercent = summary.totalBytes
    ? Math.min((summary.usedBytes / summary.totalBytes) * 100, 100)
    : 0;
  const detectedPercent = summary.totalBytes
    ? Math.min((summary.detectedDevelopmentBytes / summary.totalBytes) * 100, usedPercent)
    : 0;

  return (
    <>
      <div className="storage-bar-header">
        <strong>
          {usedOf(summary, t)}
        </strong>
        <span>
          {summary.detectedSharePercent === null
            ? t('Detected share unavailable')
            : t('{percent}% of used storage', {
                percent: summary.detectedSharePercent.toFixed(1),
              })}
        </span>
      </div>
      <div
        className="storage-bar-track"
        role="progressbar"
        aria-label={t('Used storage')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(usedPercent)}
      >
        <span className="storage-bar-used" style={{ width: `${usedPercent}%` }} />
        <span className="storage-bar-dev" style={{ width: `${detectedPercent}%` }} />
      </div>
      <div className="storage-legend">
        <span className="storage-legend-item">
          <span className="legend-swatch legend-swatch-dev" aria-hidden="true" />
          {t('Workspace artifacts')} ({formatBytes(summary.detectedDevelopmentBytes)})
        </span>
        <span className="storage-legend-item">
          <span className="legend-swatch legend-swatch-used" aria-hidden="true" />
          {t('Not scanned or not classified')} (
          {formatBytes(Math.max(0, summary.usedBytes - summary.detectedDevelopmentBytes))})
        </span>
        <span className="storage-legend-item">
          <span className="legend-swatch legend-swatch-free" aria-hidden="true" />
          {t('Available')} ({formatBytes(summary.availableBytes)})
        </span>
      </div>
    </>
  );
}

function LastCleanupSummary({ entry }: { entry: ActivityRecord }) {
  const t = useTranslate();
  const details = entry.result.details;
  const itemCount = cleanupItemCount(details);
  const status = historyStatusLabel(entry);

  return (
    <div className="last-cleanup-row">
      <TrashIcon />
      <strong>
        {artifactCount(itemCount, t)} · {formatBytes(cleanupBytes(details))}
      </strong>
      <span>
        {t(cleanupModeLabel(details.mode))} · {t(status)}
      </span>
      <time>{formatDate(entry.timestampMs, t)}</time>
    </div>
  );
}

function recommendationBadgeTone(recommendation: Recommendation): BadgeTone {
  switch (recommendation) {
    case 'SafeToClean':
      return 'info';
    case 'NeedsReview':
      return 'warning';
    case 'Keep':
      return 'neutral';
  }
}
