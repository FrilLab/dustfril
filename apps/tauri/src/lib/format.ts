import { english, type Translate } from '../i18n/language';
import type { Recommendation, RiskLevel, StorageFootprint } from '../types/workflow';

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

export function formatSignedBytes(bytes: number) {
  if (bytes === 0) {
    return '0 bytes';
  }

  return `${bytes > 0 ? '+' : '-'}${numberFormatter.format(Math.abs(bytes))} bytes`;
}

export function formatAge(days: number | null, t: Translate = english) {
  if (days === null) {
    return t('Unknown');
  }

  return t('{days} day(s)', { days: numberFormatter.format(days) });
}

export function formatDate(timestamp: number | null, t: Translate = english) {
  if (timestamp === null) {
    return t('Unknown');
  }

  return new Date(timestamp).toLocaleString();
}

export function formatCount(value: number) {
  return numberFormatter.format(value);
}

export function recommendationTone(recommendation: Recommendation) {
  switch (recommendation) {
    case 'Keep':
      return 'border-emerald-400/25 bg-emerald-400/10 text-emerald-100';
    case 'NeedsReview':
      return 'border-amber-400/25 bg-amber-400/10 text-amber-100';
    case 'SafeToClean':
      return 'border-cyan-400/25 bg-cyan-400/10 text-cyan-100';
  }
}

export function riskTone(level: RiskLevel) {
  switch (level) {
    case 'High':
      return 'border-rose-400/30 bg-rose-400/10 text-rose-100';
    case 'Critical':
      return 'border-red-500/40 bg-red-500/15 text-red-50';
    case 'Medium':
      return 'border-amber-400/30 bg-amber-400/10 text-amber-100';
    case 'Low':
      return 'border-emerald-400/30 bg-emerald-400/10 text-emerald-100';
    case 'None':
      return 'border-slate-400/20 bg-slate-400/10 text-slate-200';
  }
}
