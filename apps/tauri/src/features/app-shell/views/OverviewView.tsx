import { useMemo, type ReactNode } from 'react';
import { EmptyState } from '../../../components/EmptyState/EmptyState';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { StatusBanner } from '../../../components/ui/StatusBanner';
import { DiskSize } from '../../../components/DiskSize';
import { useTranslate, type Translate } from '../../../i18n/language';
import { formatBytes, formatCount, formatDate } from '../../../lib/format';
import {
  cleanupBytes,
  cleanupItemCount,
  cleanupModeLabel,
  historyStatusLabel,
} from '../../../model/activity';
import { leafName, recommendationLabel } from '../../../model/presentation';
import { sortArtifacts } from '../../../model/sorting';
import type {
  ActivityRecord,
  ArtifactAnalysis,
  CleanupCandidate,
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
  artifacts: ArtifactAnalysis[];
  candidates: CleanupCandidate[];
  reclaimableBytes: number;
  historyEntries: ActivityRecord[];
  error: string | null;
  onInspectArtifact: (path: string) => void;
  onOpenHistory: () => void;
  /** Caches measured in this session. They are never measured unasked. */
  caches?: { bytes: number; places: number; scannedAt: number } | null;
  onOpenCleanup?: () => void;
  /** Saved scope, shown before the activity section. */
  children?: ReactNode;
};

export function OverviewView(props: OverviewViewProps) {
  const t = useTranslate();
  const reclaimableCandidates = props.candidates.filter(
    (candidate) => candidate.selectedByDefault,
  );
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
      <section className="summary-strip" aria-label="Workspace summary">
        <SummaryCell
          label="Detected storage"
          value={props.analysisReady ? formatBytes(totalDetectedBytes) : null}
          detail={
            props.analysisReady
              ? artifactCount(props.artifacts.length, t)
              : undefined
          }
          placeholder="Not analyzed"
        />
        <SummaryCell
          label="Recommended cleanup"
          value={props.analysisReady ? formatBytes(props.reclaimableBytes) : null}
          detail={
            props.analysisReady
              ? artifactCount(reclaimableCandidates.length, t)
              : undefined
          }
          placeholder="Not analyzed"
        />
        <SummaryCell
          label="Needs review"
          value={props.analysisReady ? formatBytes(needsReviewBytes) : null}
          detail={
            props.analysisReady
              ? artifactCount(needsReviewArtifacts.length, t)
              : undefined
          }
          placeholder="Not analyzed"
        />
        <SummaryCell
          label="Available storage"
          value={volume ? formatBytes(volume.availableBytes) : null}
          detail={
            volume ? t('{size} volume', { size: formatBytes(volume.totalBytes) }) : undefined
          }
          placeholder="Unavailable"
        />
      </section>

      {!props.analysisReady ? (
        <StatusBanner tone="neutral" role="status">
          {t('Analyze this workspace to see storage and cleanup insights.')}
        </StatusBanner>
      ) : null}

      {props.error ? (
        <StatusBanner tone="warning" role="status">
          {props.error}
        </StatusBanner>
      ) : null}

      <StorageSection
        analysisReady={props.analysisReady}
        summary={props.storageSummary}
        volume={volume}
      />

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
        {!props.analysisReady && !largestArtifacts.length ? (
          <EmptyState compact message={t('Analyze this workspace to load artifacts.')} />
        ) : largestArtifacts.length ? (
          <div className="overview-artifact-table" role="table" aria-label="Largest artifacts">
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
                aria-label={`Inspect ${artifact.project.displayName} ${leafName(artifact.path)}`}
              >
                <span>{artifact.project.displayName}</span>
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

      {props.onOpenCleanup ? (
        <section className="view-section" aria-labelledby="overview-caches-heading">
          <div className="view-section-header">
            <h2 id="overview-caches-heading">{t('Developer caches')}</h2>
            <Button variant="ghost" size="xs" onClick={props.onOpenCleanup}>
              {t('Open Cleanup')}
            </Button>
          </div>
          <p className="muted-copy">
            {props.caches
              ? t('{size} in {count} places, measured {date}', {
                  size: formatBytes(props.caches.bytes),
                  count: formatCount(props.caches.places),
                  date: formatDate(props.caches.scannedAt),
                })
              : t('Not measured yet.')}
          </p>
        </section>
      ) : null}

      {props.children}

      <section className="view-section" aria-labelledby="last-cleanup-heading">
        <div className="view-section-header">
          <h2 id="last-cleanup-heading">{t('Recent cleanup')}</h2>
          <Button variant="ghost" size="xs" onClick={props.onOpenHistory}>
            {t('View history')}
          </Button>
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

function SummaryCell({
  label,
  value,
  detail,
  placeholder,
}: {
  label: string;
  value: string | null;
  detail?: string;
  placeholder: string;
}) {
  const t = useTranslate();
  return (
    <div className="summary-cell">
      <span className="summary-cell-label">{t(label)}</span>
      {value !== null ? (
        <>
          <strong className="summary-cell-value">{value}</strong>
          {detail ? <span className="summary-cell-detail">{detail}</span> : null}
        </>
      ) : (
        <span className="summary-cell-value summary-cell-value-muted">{t(placeholder)}</span>
      )}
    </div>
  );
}

function StorageSection({
  analysisReady,
  summary,
  volume,
}: {
  analysisReady: boolean;
  summary: StorageSummary | null;
  volume: VolumeStorage | null;
}) {
  const t = useTranslate();
  if (!analysisReady) {
    return volume ? (
      <section className="view-section" aria-labelledby="storage-heading">
        <div className="view-section-header">
          <h2 id="storage-heading">{t('Volume storage')}</h2>
        </div>
        <VolumeOnlyStorage volume={volume} />
      </section>
    ) : null;
  }

  return (
    <section className="view-section" aria-labelledby="storage-heading">
      <div className="view-section-header">
        <h2 id="storage-heading">{t('Volume storage')}</h2>
      </div>

      {summary?.status === 'unavailable' ? (
        <StatusBanner tone="neutral" role="status">
          <strong>Storage unavailable:</strong> {summary.reason}
        </StatusBanner>
      ) : summary?.status === 'available' ? (
        <AvailableStorage summary={summary} />
      ) : (
        <StatusBanner tone="neutral" role="status">
          <strong>Storage unavailable:</strong> No storage summary was returned for this analysis.
        </StatusBanner>
      )}
    </section>
  );
}

/** Capacity alone. Nothing has been measured, so used space has no breakdown. */
function VolumeOnlyStorage({ volume }: { volume: VolumeStorage }) {
  const t = useTranslate();
  const usedPercent = volume.totalBytes ? (volume.usedBytes / volume.totalBytes) * 100 : 0;

  return (
    <div className="storage-block">
      <div className="storage-bar-header">
        <strong>
          {usedOf(volume, t)}
        </strong>
        <span>{t('Contents not scanned')}</span>
      </div>
      <div
        className="storage-bar-track"
        role="progressbar"
        aria-label="Used storage"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(usedPercent)}
      >
        <span className="storage-bar-used" style={{ width: `${usedPercent}%` }} />
      </div>
    </div>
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
    <div className="storage-block">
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
        aria-label="Used storage"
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
      {summary.partial ? (
        <StatusBanner tone="warning" role="status">
          {summary.warnings.join(' ') ||
            'Partial analysis: some filesystem entries could not be measured.'}
        </StatusBanner>
      ) : null}
    </div>
  );
}

function LastCleanupSummary({ entry }: { entry: ActivityRecord }) {
  const t = useTranslate();
  const details = entry.result.details;
  const itemCount = cleanupItemCount(details);
  const status = historyStatusLabel(entry);

  return (
    <div className="last-cleanup-row">
      <strong>{formatDate(entry.timestampMs)}</strong>
      <span>
        {artifactCount(itemCount, t)} · {formatBytes(cleanupBytes(details))}
      </span>
      <span>
        {t(cleanupModeLabel(details.mode))} · {t(status)}
      </span>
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
