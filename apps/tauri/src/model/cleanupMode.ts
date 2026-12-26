import { localPreference } from '../lib/localPreference';
import type { DeleteMode } from '../types/workflow';

/** The mode a list starts with. The Trash unless the user decided otherwise. */
export const cleanupModePreference = localPreference<DeleteMode>(
  'dustfril.cleanupMode',
  (stored) => (stored === 'Permanent' ? 'Permanent' : 'Trash'),
);
