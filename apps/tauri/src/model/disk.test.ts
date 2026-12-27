import { describe, expect, it } from 'vitest';
import { ja, ko } from '../i18n/dictionaries';
import type { DiskLayout, DiskVolume } from '../types/disk';
import { diskParts, sharePercent, volumeRoles } from './disk';

const volume = (id: string, usedBytes: number, current = false): DiskVolume => ({
  id,
  name: id,
  role: 'other',
  usedBytes,
  current,
});

describe('disk parts', () => {
  it('add up to the used space, with small volumes counted together', () => {
    const layout: DiskLayout = {
      totalBytes: 1000,
      availableBytes: 100,
      volumes: [volume('large', 800), volume('small', 4), volume('open', 2, true)],
    };

    const parts = diskParts(layout);

    expect(parts.map(({ id, bytes }) => [id, bytes])).toEqual([
      ['large', 800],
      ['open', 2],
      ['rest', 98],
    ]);
  });

  it('are explained in every language', () => {
    for (const { word, about } of [
      ...Object.values(volumeRoles),
      ...diskParts({ totalBytes: 10, availableBytes: 0, volumes: [] }),
    ]) {
      for (const text of [word, about]) {
        if (text) {
          expect(ko, text).toHaveProperty([text]);
          expect(ja, text).toHaveProperty([text]);
        }
      }
    }
  });
});

describe('sharePercent', () => {
  it('does not round something to nothing', () => {
    expect(sharePercent(1, 1_000_000)).toBe('<0.1');
    expect(sharePercent(0, 1000)).toBe('0.0');
    expect(sharePercent(2000, 1000)).toBe('100.0');
    expect(sharePercent(1, 0)).toBe('<0.1');
  });
});
