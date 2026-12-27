# DustFril

> 🚧 **Under construction — do not download the current macOS release yet.**
>
> The published `v0.1.0` macOS DMG is unsigned/not-notarized and may be rejected
> by Gatekeeper with **“DustFril is damaged and can’t be opened.”**
> Please do not use the current release for normal installation.
> Signed and notarized macOS distribution is tracked in [#161](https://github.com/FrilLab/dustfril/issues/161).

DustFril is a workspace for scanning, analyzing, auditing, and cleaning development artifacts.

The repository is split into a reusable Rust core crate, a CLI app, and a Tauri desktop app.

## Workspace Layout

- `crates/core`: shared scanning, analysis, cleanup, and audit logic
- `apps/cli`: `dfr` command-line interface
- `apps/tauri`: React + Tauri desktop app shell
- `apps/tauri/src-tauri`: Tauri Rust backend wired to `dustfril-core`

## Current Capabilities

These describe the code in this repository. The published `v0.1.0` release does
not contain most of them; see the [v0.2 notes](docs/releases/v0.2.0.md).

**Find and free disk space**

- Show used and available space of the volume before any scan
- Save several workspaces and scan them together, with progress and a working stop
- Find build output of Rust, Node.js, Java, CMake, .NET, Python, Swift,
  Dart/Flutter, Kotlin, PHP, Elixir, and Zig projects
- See in one place what can be removed, grouped by how sure DustFril is
- Measure and clean caches of Cargo, npm, pnpm, Yarn, Bun, Gradle, pip, Xcode,
  Go, CocoaPods, Swift packages, Dart and Flutter, NuGet, Composer, Deno, and
  build tools inside projects
- List what provably belongs to one project, file, or macOS application
- Explore the largest folders and files of a folder you choose
- Select only as much as is needed to free a given amount
- Mark folders as Keep (never cleaned) or excluded (never scanned)

**Reports only, nothing is removed**

- Installed size of Node.js packages, downloaded crates, and global packages
- Docker data, Hugging Face and Ollama models, Playwright browsers, old
  repositories and worktrees, large archives and installers
- Possibly unused dependencies, using Knip or cargo-machete if you installed them

**Safety**

- Every cleanup is reviewed first, works once, and checks each item again
- The Trash is the default, and a failed move never becomes a permanent deletion
- Items in the Trash can be put back from the app, and nothing is ever replaced
- Shared, uncertain, recent, and incompletely measured items are not preselected
- Sizes that cannot be proven are shown as unknown

**Checks and records**

- Offline supply-chain and GitHub Actions scans, dependency baselines, and
  SHA-256 baselines of development tools
- Local activity history and artifact size snapshots

What works on which platform, and the tests behind it, is listed in
[Storage support](docs/storage-support.md) and [v0.2 validation](docs/v0.2-validation.md).
Development and validation happen on macOS with Apple Silicon. On Linux only
Cargo caches and project output can be cleaned. Windows is not validated.

## Install from source

There is no signed download yet. To use DustFril today, build it on your own Mac.
You need [Rust](https://rustup.rs), Node.js 24, and the Xcode Command Line Tools.

```bash
git clone https://github.com/FrilLab/dustfril.git
cd dustfril
cargo install --path apps/cli --locked   # the dfr command
cd apps/tauri
npm ci
npm run tauri build -- --bundles app     # the desktop app
```

The app is created at `target/release/bundle/macos/DustFril.app`. Copy it to
Applications if you like. It has no Developer ID signature and is meant for the
Mac that built it. Do not pass it on.

## macOS v0.1.0 release

> 🚧 **Do not download/install `v0.1.0` for normal use yet.**
>
> The current Apple Silicon DMG is not signed with a Developer ID and is not
> notarized. A browser-downloaded copy may therefore be quarantined by macOS and
> rejected by Gatekeeper with **“DustFril is damaged and can’t be opened.”**
>
> This is a distribution/signing limitation, not an installation flow we want
> users to work around. Please wait for a signed and notarized macOS release.
> Progress is tracked in [#161](https://github.com/FrilLab/dustfril/issues/161).

The existing `v0.1.0` release remains available for release-engineering and
checksum verification, but it should be treated as an early development
artifact rather than a normal end-user download.

This release targets Apple Silicon (`aarch64`) only. Intel and universal
artifacts are not provided.

Homebrew and Chocolatey distribution are tracked separately in #162 and #163.

Scans reject missing, symbolic-link, or non-directory roots and report
filesystem traversal errors. Cleanup only accepts real artifact directories,
refuses symbolic links and protected paths, and reports Trash failures without
permanently deleting the candidate as a fallback.

Each explicit artifact scan collects its access summary during the existing
traversal and stores it in the corresponding local Scan activity record. The
summary includes visited directories, supported metadata files actually
inspected, discovered artifact candidates, skipped symbolic links, and a total
failure count with at most eight representative failure samples. Unrelated
source files are not read or listed, and no per-file access log is created.

## Detected Artifacts

| Technology / build context | Detected artifacts |
| -------------------------- | ------------------ |
| Rust / Cargo               | `target/` |
| Java / Maven               | `target/` |
| Java or Kotlin / Gradle   | `build/` |
| JavaScript or TypeScript / Node.js | `node_modules/` |
| C or C++ / CMake           | validated `build/` or `cmake-build-*` trees |
| C# or F# / .NET            | project-local `bin/`, `obj/` |
| Python                     | project-local `.venv/` and supported caches |
| Swift / SwiftPM            | `.build/` |
| Dart or Flutter            | `.dart_tool/`, Flutter `build/` |
| PHP / Composer             | `vendor/` |
| Elixir / Mix               | `_build/`, `deps/` |
| Zig                        | `.zig-cache/`, `zig-out/` |

Generic names such as `build/`, `target/`, `bin/`, and `obj/` are never
cleanup candidates without owning project metadata and, where required,
artifact-local generated-tree evidence. Go and Ruby are detected as project
technologies, but do not currently produce project-local cleanup candidates.

Supported security lockfile formats are `package-lock.json` versions 1–3,
pnpm YAML, Bun JSONC `bun.lock` versions 1–2, and Cargo.lock versions 1–4.
The scanner validates each format before inspecting package names and
available source URLs. Yarn lockfiles and legacy binary `bun.lockb` files are
not parsed; when they are the only lockfile present, they are not reported as
missing npm lockfiles. The Core API reports `Missing`, `Modified`,
`Untracked`, or `Clean`; Git worktrees use porcelain-equivalent status, while
non-Git paths only validate existence.

## CLI Usage

Run the CLI from the workspace root:

```bash
cargo run -p dustfril-cli -- <command>
```

Examples, with `dfr` standing for the command above:

```bash
dfr workspaces add ~/projects          # save a folder
dfr workspaces scan                    # scan all saved folders
dfr workspaces keep ~/projects/thesis  # never clean this one
dfr workspaces keep-history 90         # forget activity after 90 days
dfr diagnostics                        # counts for a problem report, no names or paths
dfr clean ~/projects --dry-run         # show the plan only
dfr clean ~/projects --free 10GB       # select just enough
dfr caches list
dfr caches clean <path> --dry-run
dfr related ~/projects/old-app
dfr leftovers
dfr explore ~/Downloads --installers
dfr inventory docker
dfr dependencies ~/projects/web --storage
```

Commands:

- `scan [path]`, `analyze [path] [--json <file>]`, `snapshot [path]`, each with `--rust`, `--node`, `--java`, or `--ecosystem <name>`
- `clean [path] [--dry-run] [--permanent] [--free <size>] [--ecosystem <name>]`
- `workspaces list|add|remove|exclude|include|keep|unkeep|scan`
- `caches list [--json <file>]`, `caches clean <path>... [--dry-run] [--permanent]`
- `related <target> [--clean <number>] [--dry-run] [--permanent]`
- `leftovers [--json <file>] [--clean <number>] [--dry-run] [--permanent]` (macOS)
- `explore [path] [--top <n>] [--installers] [--artifacts] [--search <text>] [--min-mb <n>] [--older-than-days <n>]`
- `inventory docker|models|files [--json <file>] [--include-paths]`
- `dependencies [path] [--compare] [--accept-baseline] [--storage] [--json <file>]`
- `unused [path] [--run knip|cargo-machete]`
- `audit [path] [--node]`, `security scan [path]`, `security workflows [path]`
- `security environment [path]... [--json <file>]`, `project [path] [--json <file>]`
- `security vulnerabilities [path] --list | --online [--leave-out <name>]...`
- `integrity scan [--tool <name>]...`, `integrity accept <name>...`
- `history [--json|--table] [--recover]`

Sizes use the same units as Finder: 1 GB is 1,000,000,000 bytes, also in
`--free` and `--min-mb`. `--free` accepts `GiB` for binary units.

`scan`, `analyze`, `clean`, and `snapshot` skip the folders you excluded with
`workspaces exclude`. When the saved settings cannot be read, they stop instead
of scanning everything.

`history` prints a table in a terminal and JSON when the output goes to a file or
another program. Reports written with `--json` contain no full paths unless you
add `--include-paths`.

`history --recover` helps when the history file is damaged. It renames the file,
says where it is, and starts a new history. The damaged file is never deleted.

`security scan` is a read-only, offline check of `package.json`, `Cargo.toml`,
`package-lock.json`, `pnpm-lock.yaml`, `bun.lock`, and `Cargo.lock`. It reports
suspicious lifecycle scripts, dependencies sourced outside public registries,
npm packages on a built-in list of documented attacks, and missing or changed
lockfiles. Only an affected version is a critical finding. Another version of
such a package is listed with low risk, and an unknown version says so.
The versions come from the lockfile, not from what is installed. Every project below the folder is inspected.
`node_modules`, `target`, `build`, `dist`, hidden folders except `.github`, and
folders you excluded hold no projects. A malformed or unreadable file directly
in the folder fails the scan; in a project below it, the file is listed as not
inspected and the result is partial. Members of a workspace are covered by its
lockfile. The scan never runs detected commands,
invokes a package manager, contacts the network, or modifies project files.

DustFril can also look up known vulnerabilities (CVE, GHSA, RustSec). Only
**Security > Known Vulnerabilities** in the desktop app and
`security vulnerabilities --online` do this. The app first shows the exact list,
where scopes can be left out; `--list` prints it without using the network. A
lookup sends the ecosystem, name, and exact version of the listed packages to
[OSV.dev](https://osv.dev), never code, paths, or environment variables.

Only packages that are known to be public are sent. Kept back are packages
- that a lockfile takes from Git, a URL, or another registry,
- whose registry or scope points elsewhere in `.npmrc`, `bunfig.toml`,
  `.yarnrc.yml`, `pnpm-workspace.yaml`, or the environment, or in settings that
  cannot be understood,
- with the same scope as the project, unless the project sets
  `publishConfig.access` to `public`.

An app started from Finder does not see variables that only your shell sets, and
private packages at npmjs.com look like public ones, so read the list first.
Kept back packages, failed requests, and unsupported or missing lockfiles are
shown as unchecked, never as clean.

`security workflows` inspects `.github/workflows/*.yml` and `*.yaml` files of the
folder and of every Git repository below it, without excluded folders. It parses workflow, job, and step structure,
retains environment and action-input metadata for downstream analysis, applies
the shared suspicious-command rules to `run:` steps, and reports
effective broad token permissions, actions of others that are not pinned to a commit,
and `pull_request_target` or `workflow_run` workflows, with high risk when they check
out the code of the pull request. Undeclared or unsupported permission
semantics are shown as partial-analysis notices. It never executes a workflow
or action, evaluates expressions, contacts GitHub, or modifies repository
files; a malformed or unreadable workflow file of the folder fails the command, and one of a
repository below it is listed as not inspected.

`security environment` checks saved workspaces, or the folders you name, and this
account. It reports Git settings of a repository that start a program or replace
addresses, active Git hooks, unsafe folders in `PATH`, development tools that are
found more than once, sign-in files that other accounts can read, and text that
looks like a token or private key. Only the file, the line, and the kind of a secret
are shown. The patterns are few and strict, so an empty result does not prove that
there is no secret. Git history, files over 1 MB, installed packages, and build
output are not searched. Nothing is started, changed, or sent.

`project` joins the size, build output, installed packages, last change, lockfiles,
and supply-chain findings of one project. There is no score. The app shows the same
facts beside an artifact of the project.

`dependencies` reports direct dependency categories, resolved lockfile nodes,
transitive nodes where the format preserves that distinction, and packages
resolved at multiple versions. It reads `package.json` with npm
`package-lock.json` (versions 1–3), `pnpm-lock.yaml` (versions 5–9), or Bun
JSONC `bun.lock` (versions 1–2), and reads `Cargo.toml` with `Cargo.lock`
(versions 1–4). Cargo workspace roots are explicitly unsupported until
workspace member manifests have a dedicated aggregation design. Missing
lockfiles and unsupported Yarn, legacy `bun.lockb`, Java, or package-manager
formats are explicit report states. It does not claim vulnerability risk.
`dependencies --storage` measures what is installed.

`dependencies --compare` compares the current normalized inventory with the
explicit local baseline in `dependency-baseline.json` under the OS app data
directory. The first complete observation creates a baseline without reporting
all existing dependencies as added. Existing baselines are not replaced by a
comparison; pass `--accept-baseline` only after reviewing the diff. Baselines
are keyed by the canonical workspace path, so symlink and canonical access share
state while a moved workspace is treated as a new project. Unsupported or
missing inventories are reported as warnings and are not used to erase a
baseline; when no complete inventory is available, the comparison is marked
unavailable and the warning is still returned.

`integrity scan` resolves the requested development tools through PATH, reads
filesystem metadata, streams each target through SHA-256, and stores its
versioned baseline separately from activity history. It never launches the
target executable. On macOS it also asks the system `codesign` verifier for
read-only signature evidence; Linux and Windows report signature verification
as explicitly unsupported until platform-specific verifiers are added. Default
tools are `node`, `bun`, `cargo`, `rustc`, `git`, `java`, and `gradle`; use
repeated `--tool` flags to select a subset. A changed path or hash is reported
as an integrity change, not as proof of malware, and a signature result is not
a general software-trust verdict. The change is reported by every scan until you
accept it with `integrity accept <name>` or in the app. The app and the command
look in the same places, so both find the same program.

`snapshot` runs one scan/analyze workflow and stores the existing scanner-owned
generated artifacts (`target/`, `node_modules/`, and `build/`) in the local,
versioned `artifact-snapshots.json` state. `scan` records the same snapshot as
part of its explicit scan workflow. The first snapshot creates a baseline;
later snapshots report deterministic `New`, `Removed`, `SizeIncreased`,
`SizeDecreased`, and `Unchanged` states with raw byte counts. Snapshot
construction reuses `AnalysisResult` and does not walk artifact directories a
second time. State is keyed by canonical workspace path and retains the latest
32 snapshots per workspace. Access through a symlink resolves to the same
canonical workspace; moving a workspace creates a new history rather than
guessing that it is the old one. Snapshot persistence warnings do not discard a
completed scan/analyze result. Filtered snapshots carry forward the latest
state for ecosystems that were not selected, so a later full scan does not
report unobserved artifacts as newly created. When retention has evicted the
predecessor of the oldest retained snapshot, Desktop history reports that
comparison as unavailable instead of presenting a misleading new baseline.

## Desktop App

| Page | What it does |
| --- | --- |
| Overview | Volume capacity, everything that can be removed, last results, saved workspaces, kept and excluded folders, low-space warnings |
| Workspace | Contents and largest items of the open folder, opening files with their application, build output of your projects, reasons, facts about each project, goal selection, and cleanup. Installed size, caches, inventory, and possibly unused dependencies of those projects |
| Cleanup | For the whole computer: tool caches, crates and global packages, leftovers of removed applications and deleting applications (macOS), related files, Docker, models and browsers, old files |
| Security | Supply chain, GitHub Actions, developer environment, and executable integrity, one by one or with **Run all checks**. Known vulnerabilities are checked on their own, because that asks OSV.dev |
| History | Past scans and cleanups, putting items back from the Trash, and artifact sizes over time |

Every page, explanation, and date is available in English, Korean, and Japanese.
Reports of other tools, such as Docker or an analyzer, and the details of a
malformed file stay as they are.

The first scans for caches and leftovers start when you open their page. They
only read, and never select or remove anything. Every other check runs only when
you ask. Each one shows that it runs, and can be stopped. A
stopped check says that it did not finish and never looks like a clean result.
Changing the inactive age uses the sizes that are known, without a new scan.

Cleanup results are project-aware: each artifact carries the project identity
returned by discovery, including its root directory, structured technology,
canonical type label, and evidence. The scanned workspace remains the traversal
boundary and is not replaced by an artifact's own project root.

Cleanup recommendations in the desktop analysis flow use a configurable
inactivity age. The default is 30 days; artifacts at least that old are
recommended for cleanup, while the review boundary is the ceiling of half the
configured age.

Start the frontend app from `apps/tauri`:

```bash
npm install
npm run tauri dev
```

## Development

Run Rust tests from the workspace root:

```bash
cargo test --workspace
```

Run the desktop tests from `apps/tauri` with `npm test -- --run`.

## License

MIT License
