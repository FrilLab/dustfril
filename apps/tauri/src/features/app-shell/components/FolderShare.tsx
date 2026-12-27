import { FolderArt } from '../../../components/icons';
import { useTranslate } from '../../../i18n/language';
import { formatBytes } from '../../../lib/format';
import { sharePercent } from '../../../model/disk';
import type { FolderSize } from '../hooks/useFolderSize';

/** The open folder, or all saved ones, as a part of its volume. */
export type OpenFolder = {
  name: string;
  size: FolderSize;
  onOpen: () => void;
};

/** What a folder is a part of. Without a name it is the whole disk. */
type Whole = { name: string | null; usedBytes: number };

/** The size of a folder and its share, in words. An unknown size stays unknown. */
export function useFolderText({ size }: OpenFolder, whole: Whole | null) {
  const t = useTranslate();
  switch (size.state) {
    case 'unknown':
      return { size: t('Not measured yet'), share: null };
    case 'failed':
      return { size: t('Size unavailable'), share: null };
    case 'measuring':
      return { size: t('Measuring…'), share: null };
    case 'known': {
      const bytes = formatBytes(size.bytes);
      // Copies that share their data count fully, so the share has an upper limit.
      const percent = whole && sharePercent(size.bytes, whole.usedBytes);
      return {
        size: size.atLeast ? t('{size} or more', { size: bytes }) : bytes,
        share:
          whole === null || percent === null
            ? null
            : whole.name === null
              ? t('{percent}% of used storage', { percent })
              : t('{percent}% of {volume}', { percent, volume: whole.name }),
      };
    }
  }
}

/** The same in one line, for a disk that is not divided into volumes. */
export function FolderShare({ folder, whole }: { folder: OpenFolder; whole: Whole | null }) {
  const { size, share } = useFolderText(folder, whole);
  return (
    <div className="folder-share-row">
      <FolderArt small />
      <strong>{folder.name}</strong>
      <span>{size}</span>
      {share ? <small>{share}</small> : null}
    </div>
  );
}
