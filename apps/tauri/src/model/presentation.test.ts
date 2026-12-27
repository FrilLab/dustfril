import { describe, expect, it } from 'vitest';
import {
  manifestBeside,
  pathInProject,
  parentPath,
  pathTrail,
  selectedCandidateBytes,
} from './presentation';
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

describe('manifestBeside', () => {
  it.each([
    ['/work/web/pnpm-lock.yaml', '/work/web/package.json'],
    ['/work/tool/Cargo.lock', '/work/tool/Cargo.toml'],
    ['C:\\work\\web\\bun.lock', 'C:\\work\\web\\package.json'],
    ['/work/web/package.json', '/work/web/package.json'],
  ])('finds what to edit for %s', (lockfile, manifest) => {
    expect(manifestBeside(lockfile)).toBe(manifest);
  });
});

describe('pathInProject', () => {
  it('joins a reported file to its project, and keeps a full path', () => {
    expect(pathInProject('/work/web/', 'package.json')).toBe('/work/web/package.json');
    expect(pathInProject('/work', 'crates/a/Cargo.toml')).toBe('/work/crates/a/Cargo.toml');
    expect(pathInProject('C:\\work', 'package.json')).toBe('C:\\work\\package.json');
    expect(pathInProject('/work', '/other/Cargo.toml')).toBe('/other/Cargo.toml');
    expect(pathInProject('C:\\work', 'D:\\other\\Cargo.toml')).toBe('D:\\other\\Cargo.toml');
  });
});
