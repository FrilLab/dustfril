import { useEffect, useState } from 'react';
import { loadDiskLayout } from '../../../lib/tauri';
import type { DiskLayout } from '../../../types/disk';
import type { VolumeStorage } from '../../../types/workflow';

/**
 * How the volumes share the disk of `path`. Other programs change this all the
 * time, so it is read again whenever the page or the window comes back.
 */
export function useDiskLayout(path: string, active: boolean, volume: VolumeStorage | null) {
  const [loaded, setLoaded] = useState<{ path: string; layout: DiskLayout | null } | null>(null);

  useEffect(() => {
    if (!path || !active) {
      return;
    }
    let latest = 0;
    const load = () => {
      const mine = ++latest;
      const keep = (layout: DiskLayout | null) => mine === latest && setLoaded({ path, layout });
      loadDiskLayout(path).then(keep, () => keep(null));
    };
    load();
    window.addEventListener('focus', load);
    return () => {
      latest = -1;
      window.removeEventListener('focus', load);
    };
  }, [path, active, volume]);

  return loaded?.path === path ? loaded.layout : null;
}
