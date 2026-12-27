import { english, type Translate } from '../i18n/language';
import type { StorageFootprint } from '../types/workflow';

const numberFormatter = new Intl.NumberFormat('en-US');

/** Decimal units, which is how Finder shows sizes: 1 GB is 1,000,000,000 bytes. */
export function formatBytes(bytes: number) {
  if (bytes === 0) {
    return '0 B';
  }

  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(Math.floor(Math.log10(bytes) / 3), units.length - 1);
  const value = bytes / 1000 ** exponent;

  return `${value.toFixed(value >= 10 || exponent === 0 ? 0 : 1)} ${units[exponent]}`;
}

/** Space taken on the disk, or the size of the content when that is unknown. */
export function diskBytes(contentBytes: number, footprint?: StorageFootprint) {
  return footprint?.allocatedBytes ?? contentBytes;
}

/**
 * Space taken on the disk when it clearly differs from the size of the content.
 * Many small files take much more, and sparse files take less.
 */
export function differentDiskSize(contentBytes: number, footprint?: StorageFootprint) {
  const onDisk = diskBytes(contentBytes, footprint);
  const difference = Math.abs(onDisk - contentBytes);
  return difference >= 1000 ** 2 && difference >= contentBytes / 10 ? formatBytes(onDisk) : null;
}

export function formatSignedBytes(bytes: number, t: Translate = english) {
  const sign = bytes > 0 ? '+' : bytes < 0 ? '-' : '';
  return t('{count} bytes', { count: `${sign}${numberFormatter.format(Math.abs(bytes))}` });
}

export function formatAge(days: number | null, t: Translate = english) {
  if (days === null) {
    return t('Unknown');
  }

  return t('{days} day(s)', { days: numberFormatter.format(days) });
}

/** The system locale for the shown language, so that a region keeps its format. */
function localeFor({ language }: Translate) {
  return navigator.languages.find((tag) => tag.toLowerCase().split('-')[0] === language) ?? language;
}

function format(timestamp: number | null, t: Translate, options?: Intl.DateTimeFormatOptions) {
  return timestamp === null
    ? t('Unknown')
    : new Date(timestamp).toLocaleString(localeFor(t), options);
}

/** Date and time in the language of the window. */
export function formatDate(timestamp: number | null, t: Translate) {
  return format(timestamp, t);
}

/** Date and time without seconds, for a column of a list. */
export function formatDateShort(timestamp: number | null, t: Translate) {
  return format(timestamp, t, { dateStyle: 'medium', timeStyle: 'short' });
}

export function formatDay(timestamp: number | null, t: Translate) {
  return format(timestamp, t, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDayAndTime(timestamp: number | null, t: Translate) {
  return format(timestamp, t, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatCount(value: number) {
  return numberFormatter.format(value);
}
