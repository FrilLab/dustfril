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

## Volumes of the disk

On macOS, `Overview` shows every volume of the APFS disk that holds the open
folder, as `diskutil apfs list` reports them. The numbers are read again when the
page opens and when the window comes back. Elsewhere only the used and the free
space are shown. The size of the open folder is its space on the disk. Files that
share their data count fully, so it can be more than removing the folder frees.

## Everything that can be removed

`Overview > What can be removed` runs the project scan, the check of the caches
inside those projects, the check of the tool caches, and the search for
leftovers one after another, and adds up what they found. It starts
only when you press **Check everything**. Nothing is removed on this page: each
line opens the page where the items can be chosen.

| Group | Contains |
| --- | --- |
| Safe to remove | Project output that the scan recommends, caches that belong to one project, and leftovers with this verdict |
| Check first | Caches that several projects share, items in use or whose use is not known, items that only the tool itself should remove, and leftovers with this verdict |
| Unknown | Leftovers with this verdict, and items that changed since the check |

- Items that DustFril refuses to remove are left out.
- An item that was found by two checks is counted once.
- When a check failed, was stopped, or could not read everything, the page says
  so and shows its sizes as "or more".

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
| Go | Build cache | `GOCACHE`, `GOENV`, `go/env` | Removable |
| Go | Module cache | `GOMODCACHE`, the first folder of `GOPATH`, `go/env` | Review only, because its folders are read-only and a removal could stop halfway |
| CocoaPods | Downloaded pods | `CP_CACHE_DIR`, `CP_HOME_DIR`, `cache_root` in `config.yaml` | Removable |
| Swift packages | Downloaded packages | Default location | Removable |
| Dart and Flutter | Hosted packages. Globally activated programs are not offered | `PUB_CACHE` | Removable |
| NuGet | Packages and HTTP cache | `NUGET_PACKAGES`, `NUGET_HTTP_CACHE_PATH`. A moved `globalPackagesFolder` is reported as not supported | Removable |
| Composer | Package cache | `COMPOSER_CACHE_DIR`, `COMPOSER_HOME`, `cache-dir` in `config.json` | Removable |
| Deno | Remote modules and npm packages. Saved data and the prompt history are not offered | `DENO_DIR`, `XDG_CACHE_HOME` | Removable |
| conda | Packages | `CONDA_PKGS_DIRS`, `pkgs_dirs` in `~/.condarc`, else beside an installed conda | Review only, because environments can link to them |
| Android | Virtual devices, system images | `ANDROID_AVD_HOME`, `ANDROID_USER_HOME`, `ANDROID_HOME` | Review only |
| Android Studio | Caches per version | Default location | Review only, because they hold Local History |

## Caches inside projects

Checked in the projects of the open folder in the app, under `Workspace >
Dependencies & Caches > Project Caches`, and of the saved workspaces by
`dfr caches`. Folders with files committed to Git
are never removable.

| Cache | Required evidence | Support |
| --- | --- | --- |
| `.next/cache`, `.turbo/cache`, `node_modules/.vite`, `.parcel-cache`, `.angular/cache`, `.nuxt`, `.svelte-kit`, `node_modules/.astro` | `package.json` declares the tool | Removable |
| `node_modules/.cache` | `package.json` | Removable |
| `.yarn/cache` | `package.json` | Review only, because projects can commit it |
| Gradle `.gradle` | Gradle project, build state inside, and no settings inside | Removable |
| Cargo profiles in a custom `target-dir` | The project's `.cargo/config.toml` and a recognised profile | Removable |
| Project artifacts such as `target`, `node_modules`, `.venv`, `build` | Project metadata next to them | Removable on the Workspace page; `.venv` is never preselected |

## Related files

`Cleanup > Delete Apps` (`Related Files` outside macOS) and `dfr related <target>` list what belongs to one
item. Every rule checks fixed locations. DustFril never searches the home
folder or a disk for similar names. A manual search by name is available in the
folder view of the Workspace page, and its results cannot be selected.

| Target | Recognised by | Related items | Selected by default |
| --- | --- | --- | --- |
| Project | Project metadata, or a Git repository | Generated files with metadata next to them | Only when recommended by the scan |
| | | Build tool caches inside the project | No |
| | | Dependency baseline and artifact snapshots saved for this exact path | No |
| File | A regular file | `<file>.map` when the last line of a script or style sheet names it | No |
| | | `<file>.dSYM` when it contains symbols for this exact name | No |
| Tool cache | One of the tool locations above | None. The cache itself is the target | No |
| Folder | Any other folder outside shared and system locations | None. The folder itself is the target | No |
| Application (macOS) | `Contents/Info.plist` with a valid bundle identifier | `~/Library/Caches/<id>`, `HTTPStorages/<id>`, `Logs/<id>` | Yes |
| | | `~/Library/WebKit/<id>`, which can hold local storage of web content | No |
| | | `~/Library/Preferences/<id>.plist` and `Preferences/ByHost/<id>.<host>.plist` | No |
| | | `~/Library/LaunchAgents/<id>.plist` and `<id>.*.plist` | No |
| | | `~/Library/Saved Application State/<id>.savedState` | No |
| | | `~/Library/Application Support/<id>` and `Application Scripts/<id>` | No |
| | | `~/Library/HTTPStorages/<id>.binarycookies` and `Cookies/<id>.binarycookies` | No, and Trash only |
| | | `~/Library/Containers/<id>` | Review only, not measured |
| | The exact application name, as medium confidence | `~/Library/Application Support/<name>`, `Caches/<name>`, `Logs/<name>` | No, and Trash only |

- The item you choose is never selected for you, and removing it needs an extra
  confirmation. For a project, the confirmation also lists uncommitted files,
  commits without a remote copy, stashes, and linked worktrees.
- Everything outside generated files, caches, and the chosen item can only be
  moved to the Trash. Saved DustFril state is the exception: it is an entry in
  a state file, so it is deleted at once.
- Items can carry a consequence: they may sign you out, may hold your own
  content, reset settings, or stop background work. Such an item is never
  selected for you. The confirmation lists every consequence with the items
  that cause it, and nothing is removed before you acknowledge it.
- Cookies of an application can be removed only from the review of that
  application, not by choosing the cookie file. A folder with a Chromium cookie
  file in a known place carries the same warning. Finding none does not prove
  that a folder holds no sign-ins. Cookies of web browsers are not offered: a
  browser keeps those of all sites in one file, so remove a single site's
  cookies in the browser's own settings.
- A moved project is a different path. State saved for the old path is not
  offered for the new one.
- Activity History is a record of past cleanups and is never listed.
- Applications from Apple are not reviewed. Applications that belong to another
  user or to the system are review only.
- An application name is compared exactly, including case. Names with fewer than
  three characters, common words, and names of vendors are not used. Another
  product can still have the same name, so check these items before removing
  them.
- The home folder, the folders above it, system folders, standard folders such
  as `~/Documents`, the direct folders of `~/Library`, and sandbox containers
  cannot be chosen as a folder to remove. Folders inside `~/Documents` can.
  Folders of another user are review only.
- The Desktop lists applications found directly in `/Applications` and
  `~/Applications` from their metadata. Their sizes are measured when
  the list is shown, and none is started. The date is the later one of the bundle
  folder and its `Info.plist`, since some applications update in place.
- Not looked at for an application: group containers, login items, helpers inside other folders,
  and Keychain.
- On Windows and Linux, applications are reported as not supported.

## Leftovers of applications

`Cleanup > Leftovers` and `dfr leftovers` list items on macOS that no installed
application claims, and decide for each whether it can be removed. The search is
offline and reads fixed folders only. `dfr leftovers --clean <number>` removes
items of its list after the same review and confirmation as in the app.

| Looked at | Listed when |
| --- | --- |
| `Caches`, `HTTPStorages`, `Logs`, `WebKit`, `Cookies`, `Preferences`, and `Saved Application State` in `~/Library` | The entry is named after an identifier that no installed application has |
| `Application Support` in `~/Library` and `/Library` | No installed application or its maker has the name |
| `Containers` and `Group Containers` in `~/Library` | No installed application of the same maker is found. Only the name is read, so the size is not known |
| `Application Scripts` in `~/Library` | The same, and the folder holds a file |
| `LaunchAgents` and `LaunchDaemons` in `~/Library` and `/Library` | The link or the program it starts is gone |

| Evidence | Source | Limits |
| --- | --- | --- |
| Owner | Metadata of applications in the Applications folders and in the Spotlight index | Without Spotlight, the owner is unknown. Applications on a disk that is not connected are not seen |
| Install date and files left | Records of the macOS installer (`pkgutil`) | Applications that were moved or updated leave no files at the old place, so a low number alone proves nothing |
| Maker | Signature of a program inside the folder, when macOS accepts it (`codesign`) | Only the first application or library is asked |
| Empty folder | Every folder inside was read and none holds a file | A folder that cannot be read is listed as not checked |

| Verdict | Given when | In the app |
| --- | --- | --- |
| Safe to remove | A folder without files, a background item whose program is gone, or a cache, log, or saved window of an application that is gone | Selected by default |
| Check first | Settings, sign-ins, web content, or application support of an application that is gone, a cache that a command-line tool may own, or another application of the same maker is installed | Not selected, with what is lost |
| Unknown | Only a name is known, it changed within the last 30 days, a part could not be read, or the applications or running programs could not be listed | Not selected |
| Keep | A program runs from it, or a working background item names it | Not selectable |

- A cache or log counts as one of an application only when macOS also saved
  settings, windows, or web content under the same identifier, or when an
  installer put it there.
- Containers can hold documents. They are at most "Check first", and DustFril
  removes none. It shows them in Finder.
- Missing files of an installer record alone never lead to a verdict.
- `~`, `$HOME`, and `${HOME}` in a background item stand for your home folder. In
  `/Library` they can mean the home folder of any user, so a program that is
  missing there is not taken as proof.
- A program on a disk that is not connected does not count as gone.
- The evidence is checked again right before removal. Only caches and logs can
  be deleted permanently. Everything else goes to the Trash.
- Items in `/Library` need an administrator. DustFril shows the same verdict and
  how to remove them in Finder, but removes nothing there and never asks for a
  password. Links are handled the same way.
- An item that an installed application may use is left out, also when only one
  part of an identifier matches its name.
- Items of macOS are left out.
- On Windows and Linux, the search is reported as not supported.

## Explanations

DustFril explains some items whose names say little: what they are, what they
are used for, what removing them leads to, and how to remove them. This works
offline and appears in Leftovers, in Delete Apps, and in `dfr leftovers`.

- The entries are in
  [`entries.json`](../crates/core/src/dictionary/entries.json): programs that
  Korean banks and public offices ask for, the profiles of Chrome, Edge, and
  Firefox with their cookies, and the data of common applications: Docker
  Desktop, Visual Studio Code, JetBrains IDEs, Slack, Notion, Spotify, Microsoft
  Teams, Office, and AutoUpdate, Google Software Update, Ollama, Unity Hub, and
  Minecraft.
- Every entry names the page that confirms what the program does and the day it
  was read. Names of uninstallers come from the file lists of the installers and
  from pages of banks.
- An identifier or a fixed location is a sure match. When only a name matches,
  the app says so.
- An explanation never changes a verdict. Items without one say so when their
  verdict is Unknown.
- To add an entry, add its source and date, and the Korean and Japanese texts in
  `apps/tauri/src/i18n/dictionaries.ts`. Tests fail when one is missing.

### Looking an item up on the web

Every item has a globe button. It offers the official page when there is one, and
a web search with a question such as "Is it safe to remove?". The search words are
in the language of the app. You see them and the exact address first, and you can
change them. Only then your browser opens the search engine. DustFril itself
sends nothing. DuckDuckGo is the default, and **Settings** also has Google, Bing,
and Naver.

The suggested words are names from DustFril's own lists, such as `Cargo registry`,
or for files of an application the product or its identifier, the maker from a
valid signature, and `macOS`. A path is never part of them. Nothing is suggested
for a name that may be private: a project, a folder found on the disk, a name that
contains your user name or an address, or only a number or a random identifier.

## Putting items back from the Trash

After a cleanup that used the Trash, the result and `History > Activity` have a
**Put back** button for each item. It is available on macOS and only in the app.

- DustFril remembers where the item was and which item it was. It puts back
  exactly that item, or nothing.
- It never replaces anything. When something else is at the old place, it changes
  nothing until you choose **Keep both**, which gives the item a free name beside it.
- When the old folder is gone, **Create the folder** makes it again first.
- An item that is no longer in the Trash, or that was deleted permanently, cannot
  be put back.
- The first 200 items of a cleanup can be put back this way. For others, use
  **Put Back** in Finder.
- Cleanups made before this feature was added have no button.

## Reports without cleanup

These storage areas are only listed, under `Cleanup` or with `dfr inventory`.
DustFril has no button for removing them. It shows the owning tool's command,
which you can copy and run yourself.

| Area | Read from | Shown | Limits |
| --- | --- | --- | --- |
| Docker (`dfr inventory docker`) | `docker context ls` and `docker system df` | Images, containers, volumes, and build cache as rounded by Docker, and the size of the Docker Desktop or Colima disk on this Mac | Only contexts whose endpoint is a local Unix socket. Docker is never started. Podman is not supported |
| Hugging Face (`dfr inventory models`) | `HF_HUB_CACHE`, `HF_HOME`, or the default cache | Models, datasets, and spaces with their revisions | Files in a store shared between repositories are not counted per repository |
| Ollama | `OLLAMA_MODELS` or the default folder | Models with the bytes they share with other models | Sharing is unknown when one manifest cannot be read |
| Playwright | `PLAYWRIGHT_BROWSERS_PATH` or the default cache | Browsers and how many known installations use them | Browser profiles in the same folder are user data and not listed |
| Repositories and worktrees (`dfr inventory files`) | Git metadata of the folders you choose | Size, last Git activity, uncommitted and unpushed work | Worktrees that Git has registered in other folders are included |
| Archives and installers | File names and sizes in the folders you choose | Files over 20 MB | Not looked for in `node_modules` and folders marked as a cache |

- Space freed inside Docker is not always given back to macOS, because Docker
  keeps its data in a virtual disk. Never delete the disk itself.
- What Docker calls reclaimable includes volumes that no container uses now.
  They can hold a database.

## Dependencies

`Workspace > Dependencies & Caches > Installed Size` reports the packages in the
open folder. `Cleanup > Caches` lists crates and global packages below the caches.
`dfr dependencies --storage` reports both. They never offer anything for removal and never start a package manager.

| What | Read from | Compared with | Limits |
| --- | --- | --- | --- |
| Installed Node.js packages (npm, pnpm, Yarn, Bun) | `node_modules`, including `.pnpm`, `.bun`, and `.store` | `package-lock.json`, `pnpm-lock.yaml`, or `bun.lock` of the project or its closest parent project | Yarn lockfiles are not supported, so those packages are measured but not compared |
| Downloaded crates | `registry/cache` and `registry/src` in the Cargo home | Every `Cargo.lock` in the scanned folders. In the app these are the saved workspaces. A saved home folder is read only after **Scan again** | One unreadable or missing lockfile makes the use of all other crates unknown |
| Global packages | npm next to the `npm` program, and Bun | Nothing. Use is not known | The removal command is shown, not run |

- Files that are hard-linked from outside, such as from the pnpm store, are
  reported as shared. Removing the package would not free that space.
- A package source is reduced to its host name. Tokens and private paths in a
  lockfile are never shown or exported.
- Build sizes per crate are not shown, because Cargo does not record them.

### Possibly unused dependencies

`Workspace > Dependencies & Caches > Possibly Unused` and `dfr unused` can run
[Knip](https://knip.dev/) or
[cargo-machete](https://github.com/bnjbvr/cargo-machete) when you already
installed them. DustFril never installs them and never passes an option that
changes files.

- The exact command and folder are shown first. A command runs once, only after
  you confirm that you trust the project, and for 120 seconds at most.
- On macOS the system stops the command from using the network, from changing
  files outside a temporary folder, from reading keys, tokens, mail, and browser
  data in your home folder, and from asking other programs to do it. Other
  systems offer no such protection here, so DustFril only shows the command.
- The command does not receive your environment variables or home folder.
- cargo-machete needs a version that supports `--json`. Other output is
  reported as an error, not as an empty result.
- Findings are advice. They miss dynamic imports, plugins, scripts, macros,
  features, and other platforms.

### Export

Reports can be saved as local JSON. Locations are shortened to their last part
unless you choose to include full paths.

## Support by platform

| Capability | macOS (Apple Silicon) | Linux | Windows |
| --- | --- | --- | --- |
| Volume capacity, sizes, hard links | Validated | Automated tests | Not validated |
| Project output | Removable, validated | Removable, automated tests | Not validated |
| Cargo caches | Removable, validated | Removable, automated tests | Not validated |
| Other tool caches | Removable, validated with fixtures | Review only | Not supported |
| Related files of projects and files | Validated | Automated tests | Not validated |
| Applications | Validated with fixtures | Not supported | Not supported |
| Trash | Validated, including the Trash of another volume | Not validated on a desktop | Not validated |
| Putting items back from the Trash | Automated tests with a stand-in for the Trash | Not supported | Not supported |
| Docker, models, browsers, old files | Report only | Report only, automated tests | Not validated |
| Restricting an analyzer | Enforced by the system: no network, no file changes, no access to keys, tokens, mail, or browser data | Not possible, so DustFril does not run it | Not possible, so DustFril does not run it |

"Validated" means exercised in the real application or program on macOS 27.2.1.
Results and gaps are in [v0.2 validation](v0.2-validation.md).

## Tests behind each area

| Area | Measured from | Default selection | Tests in `crates/core/src` |
| --- | --- | --- | --- |
| Project output | Project metadata | Old, complete, and not shared | `scanner/tests.rs`, `review/tests.rs`, `review/git.rs` |
| Sizes | File system metadata | Not applicable | `fs/measure.rs`, `workspace_scan.rs`, `storage.rs` |
| Tool caches | Documented location and its layout | Never when shared | `caches/tests.rs` |
| Related files | Exact identifiers, or exact application names as weaker evidence | Generated output and own caches only | `related/tests.rs` |
| Leftovers of applications | Identifiers and names without an installed application | Only what is safe to remove | `leftovers/tests.rs` |
| Review and removal | The reviewed identity and content | Not applicable | `review/tests.rs`, `review/policy.rs`, `active_use.rs` |
| Everything that can be removed | The reviews of the checks | Not applicable | `review/summary.rs` |
| Putting items back | The place and identity saved at the cleanup | Not applicable | `review/restore.rs` |
| Dependencies | Lockfiles and installed manifests | No removal | `dependency_storage/tests.rs` |
| Docker, models, browsers, old files | Own metadata of each tool | No removal | `inventory/` |
| Saved folders and protections | DustFril preferences | Not applicable | `workspaces.rs` |
