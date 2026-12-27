import { describe, expect, it } from 'vitest';
import { parentPath,
  pathTrail, selectedCandidateBytes } from './presentation';
import type { CleanupCandidate } from '../types/workflow';

function candidate(path: string, sizeBytes: number): CleanupCandidate {
  return {
    path,
    ecosystem: 'Node',
    project: { root: '/workspace', displayName: 'workspace', ecosystem: 'Node' },
    sizeBytes,
    ageDays: 30,
    recommendation: 'SafeToClean',
    id: 'item-0',
    selectedByDefault: true,
  };
}

describe('parentPath', () => {
  it.each([
    ['/Users/me/code', '/Users/me'],
    ['/Users/me/', '/Users'],
    ['/Users', '/'],
    ['/', null],
    ['/odd\\name/app', '/odd\\name'],
    ['C:\\Users\\me', 'C:\\Users'],
    ['C:\\Users', 'C:\\'],
    ['C:\\', null],
    ['\\\\server\\share\\app', '\\\\server\\share'],
    ['\\\\server\\share', null],
  ])('goes up from %s to %s', (path, parent) => {
    expect(parentPath(path)).toBe(parent);
  });
});

describe('selectedCandidateBytes', () => {
  it('does not double-count a selected nested artifact', () => {
    expect(
      selectedCandidateBytes(
        [
          candidate('/workspace/node_modules', 100),
          candidate('/workspace/node_modules/package-a/node_modules', 25),
          candidate('/workspace/other/node_modules', 50),
        ],
        [
          '/workspace/node_modules',
          '/workspace/node_modules/package-a/node_modules',
          '/workspace/other/node_modules',
        ],
      ),
    ).toBe(150);
  });
});

describe('pathTrail', () => {
  it('lists every folder down to the open one', () => {
    expect(pathTrail('/Users/me')).toEqual(['/Users', '/Users/me']);
    expect(pathTrail('/')).toEqual(['/']);
    expect(pathTrail('C:\\Users\\me')).toEqual(['C:\\', 'C:\\Users', 'C:\\Users\\me']);
  });
});
