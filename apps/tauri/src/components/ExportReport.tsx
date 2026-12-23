import { useState } from 'react';
import { exportReport } from '../lib/tauri';
import { Button } from './ui/Button';

/** Saves a report as local JSON. Full paths are written only when asked for. */
export function ExportReport({ fileName, report }: { fileName: string; report: unknown }) {
  const [includePaths, setIncludePaths] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function save() {
    try {
      setStatus((await exportReport(fileName, report, includePaths)) ? 'Saved' : null);
    } catch (error) {
      setStatus(String(error));
    }
  }

  return (
    <div className="path-actions">
      <Button variant="ghost" size="sm" onClick={() => void save()}>
        Export JSON…
      </Button>
      <label className="scope-meta">
        <input
          type="checkbox"
          checked={includePaths}
          onChange={(event) => setIncludePaths(event.currentTarget.checked)}
        />{' '}
        Include full paths
      </label>
      <span className="scope-meta" role="status">
        {status}
      </span>
    </div>
  );
}
