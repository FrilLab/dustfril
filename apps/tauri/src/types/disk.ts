/** What macOS uses a volume for. */
export type VolumeRole =
  | 'system'
  | 'data'
  | 'vm'
  | 'preboot'
  | 'recovery'
  | 'update'
  | 'backup'
  | 'other';

export type DiskVolume = {
  id: string;
  name: string;
  role: VolumeRole;
  usedBytes: number;
  /** Whether the open folder is on it. */
  current: boolean;
};

/** Volumes that share the space of one disk. */
export type DiskLayout = {
  totalBytes: number;
  availableBytes: number;
  volumes: DiskVolume[];
};
