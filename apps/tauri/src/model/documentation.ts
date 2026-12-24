import type { ReviewCandidate } from '../types/review';

export type Documentation = {
  url: string;
  /** Public words only. Nothing from the user's disk is ever added. */
  query: string;
};

const tools: Record<string, Documentation> = {
  Cargo: {
    url: 'https://doc.rust-lang.org/cargo/guide/cargo-home.html',
    query: 'cargo home registry cache cleanup',
  },
  'Rust toolchains': {
    url: 'https://rust-lang.github.io/rustup/concepts/toolchains.html',
    query: 'rustup remove unused toolchains',
  },
  npm: {
    url: 'https://docs.npmjs.com/cli/commands/npm-cache/',
    query: 'npm cache cleanup',
  },
  pnpm: { url: 'https://pnpm.io/cli/store', query: 'pnpm store prune' },
  Yarn: { url: 'https://yarnpkg.com/cli/cache/clean', query: 'yarn cache clean' },
  Bun: { url: 'https://bun.com/docs/pm/cli/pm', query: 'bun install cache cleanup' },
  Gradle: {
    url: 'https://docs.gradle.org/current/userguide/directory_layout.html',
    query: 'gradle user home cache cleanup',
  },
  Maven: {
    url: 'https://maven.apache.org/guides/introduction/introduction-to-repositories.html',
    query: 'maven local repository cleanup',
  },
  pip: { url: 'https://pip.pypa.io/en/stable/cli/pip_cache/', query: 'pip cache purge' },
  uv: { url: 'https://docs.astral.sh/uv/concepts/cache/', query: 'uv cache prune' },
  Xcode: {
    url: 'https://developer.apple.com/documentation/xcode/build-system',
    query: 'xcode derived data cleanup',
  },
  Homebrew: { url: 'https://docs.brew.sh/Manpage', query: 'homebrew cleanup cache' },
};

const applications: Documentation = {
  url: 'https://support.apple.com/en-us/102610',
  query: 'uninstall mac app leftover files',
};

const cargoOutput: Documentation = {
  url: 'https://doc.rust-lang.org/cargo/commands/cargo-clean.html',
  query: 'cargo target directory cleanup',
};

const artifacts: Record<string, Documentation> = {
  node_modules: {
    url: 'https://docs.npmjs.com/cli/commands/npm-ci/',
    query: 'node_modules delete and reinstall',
  },
  '.venv': {
    url: 'https://docs.python.org/3/library/venv.html',
    query: 'python venv recreate',
  },
};

/** Official documentation from a fixed list, or null when there is none. */
export function documentationFor(candidate: ReviewCandidate): Documentation | null {
  switch (candidate.provider) {
    case 'developerCaches':
      return tools[candidate.owner] ?? null;
    case 'applicationFiles':
    case 'applicationCookies':
    case 'applicationLaunchAgents':
      return applications;
    case 'projectArtifacts':
      return candidate.name === 'target' &&
        candidate.evidence.some(({ detail }) => detail.endsWith('Cargo.toml'))
        ? cargoOutput
        : (artifacts[candidate.name] ?? null);
    default:
      return null;
  }
}

export function searchUrl({ query }: Pick<Documentation, 'query'>) {
  return `https://duckduckgo.com/?q=${encodeURIComponent(query)}`;
}
