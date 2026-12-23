# Storage support matrix

What DustFril can find, and what it can remove. Everything removable goes through
the same review: nothing is preselected that is shared or uncertain, the exact
items are checked again before each removal, and the default is the Trash.

- **Removable**: DustFril can move the folder to the Trash or delete it permanently.
- **Review only**: DustFril shows the size and names the tool's own command.
- **Not measured**: the location was missing, or could not be resolved. The Caches
  page and `dfr caches list` say which. It is never shown as zero.

Except for Cargo, caches are removable only on macOS. On Linux they are review
only. On Windows only Cargo is supported.

## Tool caches

Locations come from environment variables, then the one setting that names the
location, then the documented default. No tool is started and no configuration is
executed. An app opened from Finder does not see variables set only in a shell
profile, so a location set there is found from the `dfr` command but not from the
app.

| Tool | Content | Location settings that are read | Support |
| --- | --- | --- | --- |
| Cargo | `registry/cache`, `registry/src`, `registry/index`, `git/db`, `git/checkouts` | `CARGO_HOME` | Removable |
| Cargo | Profiles in a shared target folder | `CARGO_TARGET_DIR`, `CARGO_BUILD_TARGET_DIR`, `build.target-dir` in the Cargo home | Removable per recognised profile |
| rustup | Toolchains | `RUSTUP_HOME` | Review only |
| npm | `_cacache` (only as a whole), `_npx` | `npm_config_cache`, `~/.npmrc` | Removable |
| pnpm | Store | `npm_config_store_dir`, `pnpm_config_store_dir`, `PNPM_HOME`, pnpm `config.yaml` and `rc`, `~/.npmrc` | Review only |
| pnpm | Metadata and `dlx` cache | matching `cache-dir` settings | Removable |
| Yarn Classic | Package cache | `YARN_CACHE_FOLDER`, `~/.yarnrc` | Removable |
| Yarn 2 and later | Global cache | `YARN_GLOBAL_FOLDER`, `~/.yarnrc.yml` | Removable |
| Bun | Package cache | `BUN_INSTALL_CACHE_DIR`, `BUN_INSTALL`, `~/.bunfig.toml` | Removable |
| Gradle | `caches`, `wrapper/dists` | `GRADLE_USER_HOME` | Removable while no Java process runs |
| Maven | Local repository | A moved repository is reported as not supported | Review only |
| pip | Package cache | `PIP_CACHE_DIR`, `pip.conf` | Removable |
| uv | Package cache | `UV_CACHE_DIR`, `uv.toml` | Review only |
| Xcode | Derived data per project, shared module caches | Custom derived data location | Removable |
| Xcode | Archives, device support, simulators | Default location | Review only |
| Homebrew | Downloads | `HOMEBREW_CACHE` | Review only |

## Caches inside projects

Checked in the projects of saved workspaces. Folders with files committed to Git
are never removable.

| Cache | Required evidence | Support |
| --- | --- | --- |
| `.next/cache`, `.turbo/cache`, `node_modules/.vite`, `.parcel-cache`, `.angular/cache` | `package.json` declares the tool | Removable |
| `node_modules/.cache` | `package.json` | Removable |
| `.yarn/cache` | `package.json` | Review only, because projects can commit it |
| Gradle `.gradle` | Gradle project, build state inside, and no settings inside | Removable |
| Cargo profiles in a custom `target-dir` | The project's `.cargo/config.toml` and a recognised profile | Removable |
| Project artifacts such as `target`, `node_modules`, `.venv`, `build` | Project metadata next to them | Removable on the Workspace page; `.venv` is never preselected |
