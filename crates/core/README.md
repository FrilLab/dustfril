# dustfril-core

Shared Rust library for DustFril.

This crate contains the filesystem scanners, analyzers, cleanup planner and executor, and lifecycle script audit logic used by both the CLI and Tauri app.

## Public API Areas

- `api::scan`: detect supported artifacts under a root path
- `api::analyze`: compute size, age, and default cleanup recommendation
- `api::analyze_with_policy`: compute size, age, and recommendation from an
  explicit inactivity-age policy
- `api::artifact_snapshot`: build and persist generated-artifact snapshots from an existing `AnalysisResult`
- `api::clean::build_plan`: build cleanup candidates from scan results
- `api::clean::build_plan_from_analysis_with_selection`: validate explicit
  selections against an analyzed scanner-owned artifact set
- `api::clean::execute`: execute cleanup in Trash or permanent mode
- `api::folder`: list the direct children of a folder or the saved workspaces, and
  measure them one by one with cancellation and the user's exclusions
- `api::audit`: inspect supported lifecycle scripts; malformed manifests are
  returned as errors instead of being silently ignored
- `api::history`: record and load versioned activity history, including cleanup-history migration and security scan summaries
- `api::security_scan`: preserve the lifecycle-only security warnings API
- `api::security_scan_report`: run the complete offline supply-chain scan of every project below a folder
- `api::vulnerability::scan`: look up locked packages at OSV.dev; the only API that uses the network
- `api::dependency_report`: build structured dependency exposure/inventory reports
- `api::dependency_changes`: compare a parsed inventory with an explicit local baseline
- `api::accept_dependency_baseline`: explicitly replace selected workspace baseline data
- `api::integrity`: resolve selected development tools without executing them, hash their bytes, and compare local baselines
- `api::developer_cache`: discover supported global developer caches and revalidate explicitly selected roots before cleanup
- `api::integrity::verify_signature`: inspect an already resolved executable with the supported platform verifier
- `api::check_lockfile_integrity`: check supported lockfile presence and Git status
- `api::history`: record and load cleanup history using atomic replacement;
  corrupted or unsupported history files are returned as errors

Artifact snapshots are stored separately from Activity History in the local,
versioned `artifact-snapshots.json` file. Snapshot identity is the canonical
workspace path plus the normalized scanner-owned artifact path and ecosystem.
Only existing `target/`, `node_modules/`, and `build/` artifacts are included;
`Cargo.lock` and ordinary source files are excluded. The first snapshot creates
a baseline without changes. Later snapshots compare only structured analysis
metadata and return deterministic new/removed/increased/decreased/unchanged
states with exact signed byte deltas. If retention has evicted the predecessor
of the oldest retained snapshot, read-only history reports that comparison as
unavailable rather than relabeling it as a new baseline. The store atomically
replaces its file,
preserves multiple workspaces, retains at most 32 snapshots per workspace, and
returns malformed or unsupported state errors explicitly. A persistence error
does not mutate the caller's completed analysis result. Symlink and canonical
access share a workspace history; a moved workspace is treated as a new
workspace because the implementation does not guess across path moves.
When a snapshot is created from a filtered scan, the latest state for
unselected ecosystems is carried forward so omitted artifacts are not treated
as removed or spuriously new by later snapshots.

Cleanup execution validates artifact type and protected paths, refuses
symbolic links, and never falls back from Trash mode to permanent deletion.

`RecommendationPolicy` is the canonical cleanup recommendation rule. Its
default cleanup age is 30 days; the review boundary is the ceiling of half
that age. A positive configured age is required, and unknown artifact ages
remain `NeedsReview`.

Artifact discovery returns an explicit `ProjectIdentity` with the discovered
project root, directory-based display name, and ecosystem. That identity is
retained by `Artifact`, `ArtifactAnalysis`, and `CleanupCandidate`; analysis and
cleanup do not reconstruct ownership from artifact path names. Current
detectors recognize Cargo manifests, Node project/workspace metadata, Maven
POMs, and Gradle settings/module build files. Gradle modules use the nearest
discovered settings root when one is available.

## Supported Coverage

- Rust: `target/`
- Node.js: `node_modules/`
- Java: `build/`
- Audit: Node lifecycle scripts for npm, pnpm, yarn, and bun
- Security rules: suspicious lifecycle commands, non-registry dependency sources, historically compromised package names, and lockfile issues. Findings carry offline guidance. Publish-only hooks in `node_modules` are reported only for clearly malicious patterns
- Lockfile integrity: `package-lock.json`, `pnpm-lock.yaml`, `bun.lock`, and `Cargo.lock`

Executable-integrity scans support `node`, `bun`, `cargo`, `rustc`, `git`,
`java`, and `gradle` by default. They resolve PATH entries, canonicalize
symlinks, stream SHA-256 hashing, and persist a separate versioned
`integrity-baseline.json`. Missing or unreadable tools are returned as
structured results; a changed hash is an observation, not a malware claim.
Signature evidence is kept separate from baseline comparison: macOS uses the
system `codesign` verifier, while Linux and Windows return `Unsupported` until
dedicated platform verifiers are implemented. Unsigned or invalid signatures
are evidence about the verifier result, not malware claims.

Developer-cache discovery currently supports Cargo's `registry` and `git`
roots below an absolute `CARGO_HOME`, or below the platform user home's
default `.cargo` directory when `CARGO_HOME` is unset. Relative `CARGO_HOME`
values are reported as unsupported; Cargo configuration that changes registry
source URLs does not change these cache-root rules. Only existing, non-symlink
directories are listed. These caches are global to the Cargo home, can be
needed for offline builds, and may need to be downloaded or rebuilt after
cleanup. Other package-manager caches are omitted until their effective paths
can be resolved from deterministic local configuration. Cache size uses the
shared one-pass filesystem measurement helper, which does not follow symbolic
links and retains only a bounded set of read-failure samples.

The supply-chain report reads `package.json` and `Cargo.toml` plus supported
lockfiles without executing scripts or contacting an external advisory service.
It parses npm lockfile versions 1–3, pnpm YAML, Bun JSONC lockfile versions
1–2, and Cargo.lock versions 1–4. Cargo workspace roots are explicitly
unsupported because member manifest aggregation requires a separate design.
Yarn lockfiles and legacy binary `bun.lockb` are intentionally opaque; no
npm-missing result is inferred from either when it is the only Node lockfile
present.

Explicit security scans can be recorded as one `ActivityKind::Security` event
through `api::history`. The event stores finding counts, highest severity,
stable rule IDs, relative source locations, and sanitised reasons; command or
dependency-source evidence is not persisted.

Top-level scan, cleanup, and security operations each record at most one
activity. Internal analysis and cleanup-plan helpers do not write history.
Completed operation results remain distinguishable from execution failures and
partial cleanup failures. History writes use a process-wide append lock and
atomic replacement; callers should report history errors without discarding a
completed primary result.

Malformed or unsupported manifests and lockfiles directly in the scanned folder
are returned as explicit errors. In projects below it they become
`SecurityReport::notices`, which make the report partial. Lifecycle scanning honors an explicit `packageManager` declaration;
otherwise it uses the nearest applicable lockfile. All security behavior is
read-only, and everything except the explicit `api::vulnerability::scan` is
offline. It belongs to this Core crate; CLI and Tauri only
invoke the public API and format its results.

Lockfile checks report `Missing`, `Modified`, `Untracked`, or `Clean`. Git
worktrees use libgit2 status information equivalent to
`git status --porcelain -- <lockfile>`; outside Git, only file existence is
validated, so existing files are reported as `Clean`.

Dependency reports read only manifests and lockfiles. Node direct counts are
reported separately for `dependencies`, `devDependencies`,
`optionalDependencies`, and `peerDependencies`; Rust reports `dependencies`,
`dev-dependencies`, and `build-dependencies`. Resolved and transitive counts
are explicit unknown values when a lockfile is missing, and duplicate versions
are returned in sorted order. Installed trees, registry caches, Java dependency
formats, Yarn lockfiles, and legacy binary Bun lockfiles are outside this
report's scope.

Dependency change detection stores only normalized entries in the versioned
local `dependency-baseline.json` state. The identity is ecosystem, package
name, resolved version, and source when available; lockfile ordering and
formatting are not identity. The first complete observation creates a baseline
without Added findings. Later comparisons preserve the stored baseline until
`accept_dependency_baseline` is called explicitly. Baselines use the canonical
workspace path, so symlink access resolves to the same project and moved
directories are treated as new projects. Direct/transitive scope is retained
only where the inventory parser can classify it; otherwise entries are
`Unknown`. Source changes are emitted only when both observations contain
source identifiers. If no complete inventory is available, comparison returns
an `Unavailable` result with warnings and leaves the stored baseline untouched.

The workflow scanner is exposed through the public parse_workflows and
workflow_scan APIs. It reads only direct files below
.github/workflows/ with yml or yaml extensions, retains workflow/job/step
environment and action-input metadata, and applies the shared shell rules to
run content only. Workflow and job permission overrides are modeled for
read-all, write-all, empty, and individual none/read/write scopes. Unknown or
undeclared effective permissions become partial-analysis notices. Malformed or
unreadable files fail with a path-specific error. The scanner is offline,
read-only, and never executes a workflow or action. Direct secret-exposure
analysis recognizes only `secrets.NAME`, one-hop workflow/job/step environment
aliases, `echo`/`printf` stdout arguments, and documented literal-URL `curl`
request arguments. It records only the reference name and sink; actual secret
values and raw commands are never included in those findings. Other
expression contexts, shell aliases, scripts, generated files, and action
implementations remain unresolved and are not treated as proven exposure.

## Test

From the workspace root:

```bash
cargo test -p dustfril-core
```
