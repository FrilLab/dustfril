import { describe, expect, it } from 'vitest';
import { relatedFilesLabel } from './platform';

describe('relatedFilesLabel', () => {
  it('promises to delete applications only where they can be listed', () => {
    expect(relatedFilesLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('Delete Apps');
    expect(relatedFilesLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('Related Files');
    expect(relatedFilesLabel('Mozilla/5.0 (X11; Linux x86_64)')).toBe('Related Files');
  });
});
