import { formatBytes, formatCount } from '../../lib/format';
import type { ScanProgress } from '../../types/workspaces';
import { Button } from '../ui/Button';

type ScanProgressBarProps = {
  progress: ScanProgress | null;
  stopping: boolean;
  onStop: () => void;
};

/** Shows a percentage only once every artifact is known. */
export function ScanProgressBar({ progress, stopping, onStop }: ScanProgressBarProps) {
  const total =
    progress?.phase === 'measuring' && progress.artifactsFound > 0 ? progress.artifactsFound : null;
  const percent =
    total === null || !progress ? null : Math.min(100, (progress.artifactsMeasured / total) * 100);

  return (
    <div className="scan-progress">
      <div className="scan-progress-row">
        <span role="status">
          {stopping
            ? 'Stopping…'
            : percent === null
              ? `Looking for projects${progress?.current ? ` in ${progress.current}` : ''}…`
              : 'Measuring artifacts…'}
        </span>
        <span className="scan-progress-counters">
          {progress
            ? `${formatCount(progress.directories)} folders · ${formatCount(progress.artifactsMeasured)} of ${formatCount(progress.artifactsFound)} artifacts · ${formatBytes(progress.measuredBytes)} · ${(progress.elapsedMs / 1000).toFixed(1)} s`
            : null}
        </span>
        <Button variant="secondary" size="xs" onClick={onStop} disabled={stopping}>
          Stop
        </Button>
      </div>
      <div
        className={`scan-progress-track${percent === null ? ' scan-progress-indeterminate' : ''}`}
        role="progressbar"
        aria-label="Scan progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent === null ? undefined : Math.round(percent)}
      >
        <span style={percent === null ? undefined : { width: `${percent}%` }} />
      </div>
    </div>
  );
}
