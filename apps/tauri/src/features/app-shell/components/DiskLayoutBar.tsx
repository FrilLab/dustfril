import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Explained, Tooltip, useTooltip } from '../../../components/ui/IconButton';
import { useTranslate } from '../../../i18n/language';
import { formatBytes } from '../../../lib/format';
import { diskParts, type DiskPart } from '../../../model/disk';
import type { DiskLayout } from '../../../types/disk';
import { useFolderText, type OpenFolder } from './FolderShare';

type DiskLayoutBarProps = {
  layout: DiskLayout;
  /** The open folder, drawn inside the volume that holds it. */
  folder: OpenFolder | null;
  /** What the artifacts in it take, if they were looked for. */
  artifactBytes: number | null;
};

const percent = (bytes: number, of: number) =>
  `${of > 0 ? Math.min((bytes / of) * 100, 100) : 0}%`;

/** The disk as one bar with a part per volume, and what each of them is. */
export function DiskLayoutBar({ layout, folder, artifactBytes }: DiskLayoutBarProps) {
  const t = useTranslate();
  const { totalBytes, availableBytes } = layout;
  const parts = diskParts(layout);
  const used = t('{used} used of {total}', {
    used: formatBytes(totalBytes - availableBytes),
    total: formatBytes(totalBytes),
  });

  return (
    <>
      <div className="storage-bar-header">
        <strong>{used}</strong>
        <span>
          {t('Available')} {formatBytes(availableBytes)}
        </span>
      </div>
      <div className="disk-bar" role="group" aria-label={used}>
        {parts.map((part) => {
          const width = percent(part.bytes, totalBytes);
          return part.current && folder ? (
            <FolderPart
              key={part.id}
              part={part}
              width={width}
              folder={folder}
              artifactBytes={artifactBytes}
            />
          ) : (
            <BarPart key={part.id} part={part} width={width} />
          );
        })}
      </div>
      <ul className="disk-legend">
        {parts.map((part) => (
          <li key={part.id}>
            <Explained className="disk-legend-item" text={t(part.about)}>
              <span className="legend-swatch" data-volume={part.tone} aria-hidden="true" />
              <span className="disk-legend-text">
                <PartName part={part} />
                {part.word ? <small>{t(part.word)}</small> : null}
              </span>
            </Explained>
          </li>
        ))}
      </ul>
    </>
  );
}

function PartName({ part }: { part: DiskPart }) {
  const t = useTranslate();
  return (
    <span>
      <strong>{part.name ?? t('Everything else')}</strong> {formatBytes(part.bytes)}
    </span>
  );
}

type BarPartProps = {
  part: DiskPart;
  width: string;
  /** Further lines of the tooltip. */
  details?: ReactNode;
  /** Makes the part a button. Without it, the legend says the same. */
  action?: { label: string; description: string; run: () => void };
  children?: ReactNode;
};

function BarPart({ part, width, details, action, children }: BarPartProps) {
  const ref = useRef<HTMLElement>(null);
  const tooltip = useTooltip(ref);
  // A part can be as wide as the window, so the tooltip stays at the pointer.
  const [x, setX] = useState<number | undefined>(undefined);
  const shared = {
    className: 'disk-part',
    'data-volume': part.tone,
    style: { width } satisfies CSSProperties,
    onPointerEnter: (event: React.PointerEvent) => {
      setX(event.clientX);
      tooltip.show();
    },
    onPointerMove: (event: React.PointerEvent) => setX(event.clientX),
    onPointerLeave: tooltip.hide,
  };

  return (
    <>
      {action ? (
        <button
          {...shared}
          ref={ref as React.RefObject<HTMLButtonElement>}
          type="button"
          aria-label={action.label}
          aria-description={action.description}
          onClick={action.run}
          onFocus={(event) => {
            if (event.currentTarget.matches(':focus-visible')) {
              setX(undefined);
              tooltip.show();
            }
          }}
          onBlur={tooltip.hide}
        >
          {children}
        </button>
      ) : (
        <span {...shared} ref={ref}>
          {children}
        </span>
      )}
      {tooltip.open ? (
        <Tooltip
          trigger={ref}
          x={x}
          label={
            <span className="disk-tip">
              <PartName part={part} />
              {details}
            </span>
          }
        />
      ) : null}
    </>
  );
}

/** The volume that holds the open folder, which opens it. */
function FolderPart({
  part,
  width,
  folder,
  artifactBytes,
}: {
  part: DiskPart;
  width: string;
  folder: OpenFolder;
  artifactBytes: number | null;
}) {
  const t = useTranslate();
  const { size, share } = useFolderText(folder, { name: part.name, usedBytes: part.bytes });
  const artifacts =
    artifactBytes === null ? null : `${t('Workspace artifacts')} ${formatBytes(artifactBytes)}`;

  return (
    <BarPart
      part={part}
      width={width}
      details={
        <>
          <span>
            <span className="legend-swatch disk-folder-swatch" />
            <strong>{folder.name}</strong> {size}
            {share ? <small>{share}</small> : null}
          </span>
          {artifacts ? (
            <span>
              <span className="legend-swatch disk-artifacts-swatch" />
              {artifacts}
            </span>
          ) : null}
          <small>{t('Click to see what takes the space')}</small>
        </>
      }
      action={{
        label: `${part.name ?? ''}: ${t('See what takes the space')}`,
        description: [`${folder.name} ${size}`, share, artifacts].filter(Boolean).join(', '),
        run: folder.onOpen,
      }}
    >
      {folder.size.state === 'known' && folder.size.bytes ? (
        <span className="disk-folder" style={{ width: percent(folder.size.bytes, part.bytes) }} />
      ) : null}
      {artifactBytes ? (
        <span className="disk-artifacts" style={{ width: percent(artifactBytes, part.bytes) }} />
      ) : null}
    </BarPart>
  );
}
