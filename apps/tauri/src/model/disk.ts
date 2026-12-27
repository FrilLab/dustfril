import type { DiskLayout, VolumeRole } from '../types/disk';

/** A volume below this share of the disk is counted with the rest. */
const SMALLEST_SHARE = 0.005;

type Explanation = { word: string | null; about: string };

/** What a volume is in a few words, and what it means for cleaning up. */
export const volumeRoles: Record<VolumeRole, Explanation> = {
  system: {
    word: 'macOS itself',
    about:
      'The macOS system. It is sealed and the Mac needs it to run, so nothing here can be removed.',
  },
  data: {
    word: 'My files and apps',
    about:
      'Everything you add: apps, documents, photos, downloads, and development files. Cleaning up frees space here.',
  },
  vm: {
    word: 'Memory on the disk',
    about:
      'Memory that macOS moves to the disk when it runs short or the Mac sleeps. macOS manages it, and a restart usually makes it smaller.',
  },
  preboot: {
    word: 'Startup files',
    about:
      'What the Mac needs before macOS starts, and parts of the system that are updated on their own. Without it the Mac does not start.',
  },
  recovery: {
    word: 'Repair tools',
    about: 'A small system that repairs or reinstalls macOS when the Mac does not start. Keep it.',
  },
  update: {
    word: 'macOS updates',
    about: 'Used by macOS while it installs an update.',
  },
  backup: {
    word: 'Time Machine backups',
    about: 'Backups made by Time Machine. Remove old ones in Time Machine, not by hand.',
  },
  other: {
    word: null,
    about: 'Another volume on the same disk. All volumes share the free space.',
  },
};

const rest: Explanation = {
  word: null,
  about: 'Very small volumes, and what the disk needs to manage its files.',
};

export type DiskPart = Explanation & {
  id: string;
  /** Null for everything that is too small to be shown alone. */
  name: string | null;
  tone: VolumeRole;
  bytes: number;
  current: boolean;
};

/** The used space in the order in which it is drawn. It adds up to all of it. */
export function diskParts({ totalBytes, availableBytes, volumes }: DiskLayout): DiskPart[] {
  const parts = volumes
    .filter(({ usedBytes, current }) => current || usedBytes >= totalBytes * SMALLEST_SHARE)
    .map(({ id, name, role, usedBytes, current }) => ({
      ...volumeRoles[role],
      id,
      name,
      tone: role,
      bytes: usedBytes,
      current,
    }));
  const shown = parts.reduce((total, { bytes }) => total + bytes, 0);
  const left = totalBytes - availableBytes - shown;
  return left > 0
    ? [...parts, { ...rest, id: 'rest', name: null, tone: 'other', bytes: left, current: false }]
    : parts;
}

/** A share that never reads as nothing when there is something. */
export function sharePercent(bytes: number, of: number) {
  const percent = of > 0 ? Math.min((bytes / of) * 100, 100) : 0;
  return bytes > 0 && percent < 0.1 ? '<0.1' : percent.toFixed(1);
}
