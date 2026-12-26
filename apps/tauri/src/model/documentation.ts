import type { ReviewCandidate } from '../types/review';
import type { SearchSubject } from './webSearch';

export type Topic = {
  /** Official page, or null when there is none. */
  url: string | null;
  /** Null when it is not known whether the name is public. */
  subject: SearchSubject | null;
};

const cache = (text: string, url: string | null = null): Topic => ({
  url,
  subject: { text, noun: 'cache' },
});

const tools: Record<string, Topic> = {
  Cargo: cache('Cargo registry', 'https://doc.rust-lang.org/cargo/guide/cargo-home.html'),
  'Rust toolchains': {
    url: 'https://rust-lang.github.io/rustup/concepts/toolchains.html',
    subject: { text: 'rustup toolchain' },
  },
  npm: cache('npm', 'https://docs.npmjs.com/cli/commands/npm-cache/'),
  pnpm: { url: 'https://pnpm.io/cli/store', subject: { text: 'pnpm store' } },
  Yarn: cache('Yarn', 'https://yarnpkg.com/cli/cache/clean'),
  Bun: cache('Bun install', 'https://bun.com/docs/pm/cli/pm'),
  Gradle: cache('Gradle', 'https://docs.gradle.org/current/userguide/directory_layout.html'),
  Maven: {
    url: 'https://maven.apache.org/guides/introduction/introduction-to-repositories.html',
    subject: { text: 'Maven local repository' },
  },
  pip: cache('pip', 'https://pip.pypa.io/en/stable/cli/pip_cache/'),
  uv: cache('Python uv', 'https://docs.astral.sh/uv/concepts/cache/'),
  Xcode: {
    url: 'https://developer.apple.com/documentation/xcode/build-system',
    subject: { text: 'Xcode DerivedData' },
  },
  Homebrew: cache('Homebrew', 'https://docs.brew.sh/Manpage'),
  Go: cache('Go module'),
  CocoaPods: cache('CocoaPods'),
  'Swift packages': cache('Swift Package Manager'),
  'Dart and Flutter': cache('Dart pub'),
  NuGet: cache('NuGet'),
  Composer: cache('Composer'),
  Deno: cache('Deno'),
  conda: cache('conda'),
  Android: cache('Android SDK'),
};

/** Parts of a tool that people know under their own name. */
const parts: Record<string, string> = {
  'Xcode Archives': 'Xcode Archives',
  'Xcode Device support files': 'Xcode iOS DeviceSupport',
  'Xcode Simulators': 'Xcode CoreSimulator',
};

const applications = 'https://support.apple.com/en-us/102610';

const artifacts: Record<string, Topic> = {
  node_modules: {
    url: 'https://docs.npmjs.com/cli/commands/npm-ci/',
    subject: { text: 'node_modules' },
  },
  '.venv': {
    url: 'https://docs.python.org/3/library/venv.html',
    subject: { text: 'Python .venv' },
  },
};

const cargoOutput: Topic = {
  url: 'https://doc.rust-lang.org/cargo/commands/cargo-clean.html',
  subject: { text: 'Cargo target' },
};

/** What can be looked up about an item without telling anything about the user. */
export function topicOf(candidate: ReviewCandidate): Topic {
  // An explanation comes from the built-in list, and so does its name.
  const explained = candidate.explanations?.find(({ nameOnly }) => !nameOnly);
  const suggested = candidate.judgement?.searchWords;
  const subject = explained
    ? { text: explained.name }
    : suggested
      ? { text: suggested }
      : null;
  switch (candidate.provider) {
    case 'developerCaches': {
      const topic = tools[candidate.owner];
      const part = parts[`${candidate.owner} ${candidate.name}`];
      return topic
        ? { ...topic, subject: part ? { text: part } : topic.subject }
        : { url: null, subject };
    }
    case 'applicationFiles':
    case 'applicationCookies':
    case 'applicationLaunchAgents':
      return { url: applications, subject };
    case 'projectArtifacts':
      return candidate.name === 'target' &&
        candidate.evidence.some(({ detail }) => detail.endsWith('Cargo.toml'))
        ? cargoOutput
        : (artifacts[candidate.name] ?? { url: null, subject });
    default:
      return { url: null, subject };
  }
}
