# DustFril desktop app

Official desktop application for DustFril.

This package provides the React frontend, while `src-tauri` contains the thin Rust backend that invokes `dustfril-core`.

## Architecture

```text
Desktop UI (React + Tauri)
        |
        v
dustfril-core
        |
        v
Scanner / Analyzer / Cleaner / History
```

All business rules remain in `dustfril-core`. The desktop layer handles presentation, navigation, and user confirmation only.

## Tauri API Contract

The commands are registered in `src-tauri/src/lib.rs`, and every call from the frontend
goes through `src/lib/tauri.ts`. Payloads are the Rust types of `dustfril-core` and
`src-tauri/src/contract.rs`, mirrored by the TypeScript types in `src/types`. Payload
fields use `camelCase`; enum values are case-sensitive.

- Long work takes an `operationId`. `cancel_operation` stops it, and progress is sent over
  a channel.
- A cleanup has two steps. `prepare_cleanup` takes a review and the ids of its candidates
  and returns the exact plan with a token. `execute_cleanup` runs that token once. The
  frontend never names a path to delete, and Core checks each item again.
- `open_web_page` opens only sites from a list in Core. `type_in_terminal` types a command
  and never runs it.
- `preview_vulnerability_lookup` returns the list that `scan_vulnerabilities` would send to
  OSV.dev. The lookup needs the user's consent to that list.

Contract changes must preserve existing command names, nullability, and enum wire
values.

Scan, analysis, and cleanup candidate payloads also include the discovered
project identity (`root`, `displayName`, `ecosystem`, and the optional
structured `technology` object). The technology object contains canonical
`displayLabel`, `languages`, `runtime`, `buildSystem`, and bounded metadata
`evidence`. The workspace UI renders the compact `displayLabel` in its `TYPE`
column and keeps the artifact name and full path visible for safe cleanup
decisions.

Analysis requests may include the optional `cleanupAgeDays` field. It must be
positive and defaults to 30 days; the selected age is applied by Core to both
artifact recommendations and the cleanup plan. Workspace analysis also accepts
the optional `recordArtifactSnapshot` field, which defaults to `true`; policy-only
refreshes set it to `false` so they do not change the generated-artifact baseline.

## Activity history

Activity persistence is auxiliary to scan, cleanup, and security results. If a
history write fails, the operation response remains available and includes an
additive `historyWarning` for the desktop status surface.

## Pages

The sidebar and its tabs are defined in `src/model/categories.ts`. What each page is for,
and the rules for its interface, are in [`docs/DESIGN.md`](../../docs/DESIGN.md).

```text
Overview
Workspace       (Folder view · Artifacts · With subfolders · Largest files ·
                 Installers and archives · Dependencies & Caches)
Cleanup         (Caches · Leftovers · Delete Apps · Disk Usage)
Security        (Supply Chain · Known Vulnerabilities · GitHub Actions ·
                 Developer Environment · Executable Integrity)
History         (Activity · Artifact History)
Settings
```

Pages are in `src/features/app-shell/views`. Shared parts are in `src/components`:
`ScanHeader`, `SectionHeader`, `ItemRow`, `ReviewList`, `Selection`,
`ReviewCleanupDialog`, `PathActions`, `CommandLine`, and the primitives in `ui/`.

## Asynchronous state

Advanced operations use the small state model in `src/model/async.ts`. It
keeps loading, success, partial success, unsupported, empty, and error states
distinct, preserves a previous result on refresh errors, and ignores responses
from older request IDs. Workspace changes invalidate the current operation
before clearing workspace-bound results.

## Commands

Install dependencies:

```bash
npm install
```

Start the frontend only:

```bash
npm run dev
```

Start the Tauri desktop app:

```bash
npm run tauri dev
```

Build the frontend bundle:

```bash
npm run build
```
