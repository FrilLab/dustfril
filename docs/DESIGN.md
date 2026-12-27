# DustFril Design System

DustFril applies [FrilLab functional minimalism](https://github.com/FrilLab/frillab/blob/main/DESIGN.md)
and shares the visual language and semantic design tokens of
[FrilDay](https://github.com/FrilLab/frilday/blob/main/docs/DESIGN.md),
adapted to an artifact-centric desktop developer utility.

Every element exists to support inspection, verification, or safe cleanup.
Simplicity comes from removing visual clutter and redundant chrome, never from
removing capability, evidence, or safety checks.

## Visual system

### Semantic surfaces and tokens

DustFril uses identical light and dark hierarchy defined in
`apps/tauri/src/styles/style.css` (`:root` for light mode and
`:root[data-theme='dark']` for dark mode), managed by `ThemeProvider`
(`system` / `light` / `dark`).

| Role | Light | Dark | Usage |
| --- | --- | --- | --- |
| `--surface-shell` | `#f4f4f5` | `#0c0c0e` | Sidebar and bottom status bar |
| `--surface-base` | `#ffffff` | `#111113` | Primary content pane, tables, inputs |
| `--surface-subtle` | `#fafafa` | `#161619` | Toolbars, inspector, headers |
| `--surface-hover` | `#ededf0` | `#222228` | Row and control hover |
| `--surface-active` | `#e4e4e7` | `#2a2a32` | Selected rows and active navigation items |
| `--border-subtle` | `#ececef` | `#1f1f25` | Hairline dividers and table rows |
| `--border-default` | `#dedee3` | `#2b2b33` | Inputs, secondary buttons, modals |
| `--text-primary` | `#111114` | `#f4f4f6` | Primary labels, values, headings |
| `--text-secondary` | `#52525b` | `#a4a4b0` | Secondary metadata and descriptions |
| `--text-muted` | `#6c6c75` | `#7c7c88` | Column headers, counts, paths |
| `--action-primary-bg` | `#18181b` | `#f4f4f6` | Neutral primary buttons |
| `--brand-fril` | `#1677b8` | `#1186ce` | Brand wordmark (`Fril`), storage bar accent |
| `--brand-dust` | `#a16207` | `#ffcd49` | Brand wordmark (`Dust`) |
| `--focus-ring` | `#1677b8` | `#38bdf8` | `:focus-visible` keyboard focus outline |

### Brand restraint

- Fril blue (`#1186CE`, light `#1677B8`) and Fril yellow (`#FFCD49`, light `#A16207`)
  are identity colors for the `DustFril` wordmark and restrained functional accents
  such as the workspace storage indicator.
- Primary buttons, selected rows, and active sidebar items remain neutral.
- Avoid gradients, ornamental shadows, nested decorative cards, large dashboard
  banners, redundant uppercase eyebrows, and unnecessary animations.

### Typography and layout

- System sans-serif stack (`-apple-system`, `BlinkMacSystemFont`, `Segoe UI`,
  Korean/CJK fallbacks) with zero third-party font fetches.
- Monospace (`ui-monospace`, `SFMono-Regular`, `Menlo`, `Consolas`) for artifact
  names, file paths, commands, hashes, and tool identifiers.
- `font-variant-numeric: tabular-nums` on all byte sizes, counts, percentages,
  timestamps, and byte deltas.
- Restrained border radii (`4px`–`6px`, `8px` for confirmation dialogs).
- Full keyboard focus visibility (`:focus-visible`) and `prefers-reduced-motion: reduce`.

## Application shell and navigation

DustFril uses a compact two-column desktop shell:

- **Sidebar** (`200px` desktop, `54px` icon rail below `880px`):
  - `DustFril` text wordmark (`DF` when collapsed).
  - Six non-duplicated primary destinations:
    1. **Overview** — Storage summary, top artifacts, and recent cleanup.
    2. **Workspace** — Primary artifact table, ecosystem filters, search, age policy, cleanup bar, and on-demand inspector. A **Folder view** lists what is directly in the open folder, or the largest items anywhere inside it. **Dependencies & Caches** holds what belongs to the projects in the folder: **Installed Size**, **Project Caches**, **Possibly Unused** with opt-in analyzers, and **Inventory** with the lockfile inventory and its explicit baseline.
    3. **Cleanup** — What the whole computer shares, whichever folder is open. Four views. **Caches**: caches of the tools, then crates and global packages one by one. **Leftovers**: what removed applications left behind, grouped by whether it can go. **Delete Apps** (**Related Files** outside macOS, where applications cannot be listed): installed applications to pick from, drag and drop, and what belongs to one project, file, folder, tool cache, or application. **Disk Usage**: Docker, Models & Browsers, and Old Files, which are reports without selection or removal.
    4. **Security** — Tabbed sub-navigation for **Supply Chain**, **Known Vulnerabilities**, **GitHub Actions**, **Developer Environment**, and **Executable Integrity**.
    5. **History** — Tabbed sub-navigation for **Activity** and **Artifact History**.
    6. **Settings** — Every choice in one place: language, color theme, search engine, cleanup mode, history, kept and excluded folders, and low-space limits. Each choice applies at once.
  - Only **Workspace** has a count, once it is analyzed. The sidebar has no footer.
- **Top bar** (`44px`):
  - Editable path field for the open folder. It accepts `~`, suggests folders while typing, and lists the saved workspaces (with **All saved workspaces** on `Overview` and `Workspace`) and the home folder. An invalid path keeps the open folder and is explained below the field.
  - The arrow before the path opens the parent folder. `Open Folder…` opens the system dialog without saving. `Add Workspace` saves the open folder and appears only while it is not saved.
  - A folder dropped anywhere on the window opens like a typed path and starts nothing. The page stays the same. **Delete Apps** looks up the dropped item instead. A drop does nothing while a dialog is open, and says why when it cannot open the item.
  - Without a saved workspace the app opens on the home folder. Opening a folder never starts an analysis. The Workspace folder view measures the folder on screen.
  - Live busy indicator.
  - Contextual primary action (`Analyze Workspace` or `Analyze All`) shown only on `Workspace`. On `Overview`, **Check everything** includes it.
  - The path fills the bar. Quick navigation is the first item of the sidebar, with its shortcut.
- **Status bar** (`28px`):
  - Active workspace path breadcrumb (displayed once rather than repeated in every view header), whose folders open in the folder view from every page, and the analyzed artifact summary or what the folder view lists.

## View guidelines

A selected tab is the visible title of its page. The heading stays for screen readers.

### Overview

- One main action: **Check everything**, a round button that comes first in the row of
  checks. Its ring has one part per check: blue while it runs, green when it is done, amber
  when it failed or is incomplete. The same button pauses a run, says which check runs, and goes
  on with the check that was cut short. Checks start with the play sign everywhere; the
  magnifier is only for searching.
  The state is always in words beside each check too.
- What can be removed is a table with a group per answer. The line of a group has its total and
  opens and closes it. What can go at once and what was not fully checked start open, and
  the choice is kept.
- Show each number once, and a section only when
  it has something to say. Never use a row of `Not analyzed` as a placeholder.
- Never present unanalyzed or unavailable filesystem metrics as zero. Leave out what is
  not known yet, and say `Unavailable` when it cannot be known.
- Start with the disk as one horizontal bar, like Disk Utility: a part per volume, then the
  free space. The legend gives each volume its size and what it is in a few words, and
  explains on hover, click, and keyboard focus what it is for and whether it can be
  cleaned. Parts below 0.5% are counted as `Everything else`, so the bar always adds up.
- The open folder, and after an analysis its artifacts, are drawn inset in their volume.
  Hovering a part of the bar names it. The volume with the open folder also shows what the
  folder takes and its share, and opens the folder view. There is no second line for it. The
  folder is measured on its own, except the home folder, which the folder view measures.
- Where a disk is not divided into volumes, or the system does not say, keep the simple bar
  distinguishing workspace artifacts, other used space, and available capacity.
- Show the disk, folders, and checks as flat pictures with a short name, like the icon
  view of a file manager. Space separates the sections, not lines. The pictures use the
  `--art-*` colors and stand only for things on the disk; actions keep the line icons.
- A saved workspace shows its name and what the whole folder takes on the disk, the same
  number as in the bar. Without a measurement it shows no size. Its path and what the
  last analysis found are in the tooltip. Two folders with the same name also show their parent. Remove appears on
  hover and keyboard focus.
- An explanation of a section or a setting is behind a `Hint`, the **?** beside its title,
  on hover, click, and keyboard focus. What can be lost stays readable text.
- After an analysis, list up to five largest artifacts with direct navigation into
  Workspace inspection and one line of totals. Saved workspaces and a concise recent
  cleanup row follow. Kept folders, excluded folders, and low-space limits are on the
  **Settings** page. A low-space warning itself is always at the top.
- **What can be removed** runs every check on request and groups the result as
  `Safe to remove`, `Check first`, and `Unknown`. A table names
  the five largest items of each group with where they were found, and then the sums per
  place. Checks that are running, failed, or incomplete have a group of their own with the
  reason, so an unfinished result never looks final. Each line opens the page where the
  items are chosen. Never select or remove here.
- While scanning, show counters and a **Stop** action. Show a percentage only once every
  artifact is known.
- Say plainly when a result is stopped or incomplete. Before the first run the checks show
  no state. Then each one shows it as a mark on its picture and in words, and the reason
  of a check that did not complete is always readable text.
- Every check can be stopped. A check that runs on after the page changes has its
  **Stop** in the top bar, beside what is running.
- Show an error on the page of the operation that failed, until that operation runs
  again. An operation on one page never removes the error of another.

### Workspace

- Keep the artifact table as the primary working surface with consistent row heights,
  sortable headers, and right-aligned tabular sizes.
- Ecosystem filtering (`All`, plus discovered ecosystems with counts), artifact search,
  and inactivity age policy live contextually in the Workspace toolbar.
- Two bars above the table at most: the views with the totals and the export, and the
  filters. One bar below it, over the full width, so that the inspector never covers it:
  ways to select on the left, totals, mode, and **Review cleanup** on the right.
- Show details in the contextual right-hand inspector only when a row is selected;
  dismiss via close button or `Escape`. What decides whether the artifact can go comes
  first, then the project. How it was recognized folds under **Technical details**.
- The inspector also shows facts about the project. Reuse results of other checks, say
  which fact is not known yet, link each one to its page, and never add them up to a score.
- The page starts with **Folder view**, which lists the direct children of the open folder,
  hidden ones included, or every saved workspace for **All saved workspaces**. An analysis
  switches to **Artifacts**.
- The folder view lists first and then measures one row after another. A size that is
  not known yet reads `Measuring…`, never `0 B`. Measuring stops with the Stop button
  and when the folder or the page changes.
- The folder view opens, reveals, and copies paths, and moves one item at a time to the
  Trash. It never selects items and never deletes permanently.
- Pressing the name of a file opens it with its application on the desktop. Hovering names
  that application where the system tells it. A file that could run something when opened,
  such as a script or an installer, is never opened: it is shown in its folder, with the
  reason. The check is made again when the file is opened, on the target of a link.
- **Move to Trash** on a row acts at once for an ordinary file or folder without a warning
  from Core, and then offers **Put back** below the list. Projects, applications, caches,
  and items with a warning open the confirmation dialog. Protected items stay, with the
  reason. An item that its own tool manages stays too: say why, and give the command to copy
  instead, as a neutral note and not as an error. Only the removed row leaves the list; nothing is read or measured again for it.
- The list can be shown as icons instead. The choice is remembered. Both show the same items,
  sizes, and row actions.
- A typed text filters the open folder at once. A line below then offers **Names in
  subfolders** and **Text in files**, which read below the folder only after they are chosen.
  Results use the same list, with the first line that matches. Generated folders and `.git`
  are not searched, nor is what is only in the cloud, excluded, or over 10 MB: always say so
  in view. A stopped or cut-off search never looks complete.
- One row of tabs: **Folder view** first, then **Artifacts**, **With subfolders**, **Largest
  files**, and **Installers and archives**. Each has a picture in its own color, the rows it
  finds use the same color, and the kind is always written out as well.
- Every tab but the first reads everything inside the open folder, once and only when it is
  opened. What was read is kept over a page change, until a cleanup or **Refresh**, and gives
  the folder view its sizes at once while they are measured again.
- **Artifacts** lists found artifact folders, without a selection, until an analysis replaces
  them.
- A found item shows the folders that lead to it. Opening a found folder returns to
  **Folder view**. **All saved workspaces** has only the first two tabs.
- The line under a row is its share of the folder, or of the largest item that was found.
- The last column says what an item is: for generated output what its project is
  built with, such as `Node.js` or `Java`, and otherwise folder, file extension, or what
  DustFril recognised. Nothing stands beside the name, because the path matters most.
- Every folder shows how many files are inside it, between its name and its size. The column
  is absent where only files are listed.
- The bars between the column titles change the widths of all columns but the name, also with the arrow
  keys. The name takes the rest, the choice is kept, and a double click resets it.
- It looks like the list view of a file manager: a picture for each folder and file, dates
  without seconds, and row actions only on hover and keyboard focus, over the end of the
  row, so that no column stays empty for them. Hidden items are
  dimmed. Its controls share the bar of the tabs, and the count and total size are at the
  right end of the status bar.

### Dependencies and Caches

- Every report under **Dependencies & Caches**, and **Artifact History**, is a list of the
  same rows as Cleanup and Security (`ScanHeader`, `ItemRow`, `FoldSection`): one row per
  project, ecosystem, analyzer, or snapshot. One press shows everything about it, with no
  second fold inside. A row that is the only one, or the newest snapshot, starts open.
- A row about a project opens its `package.json` or `Cargo.toml`.
- Preserve Core distinctions between `Complete`, `Missing lockfile`, `Unsupported`,
  `Unknown`, and parse errors; never coerce unknown counts to zero.
- Keep what all projects share under **Cleanup**, and what lies inside the open folder
  under **Workspace**. A result about one folder is dropped when another one opens.
- Caches and leftovers only need reading, so their first scan starts when their tab is
  first shown. It never selects or removes anything. The result stays until the app
  quits, and a cleanup checks again only what it touched. Scanning again is an icon.
  A scan that failed or was stopped is offered again and never repeated on its own.
  While other work is in the way, the page says that it starts afterwards.
- Everything inside projects, and the reports under **Disk Usage**, is measured on request.
- A list to choose from has one line of controls: select all, what the list is and how old it
  is, search, order, and scanning again. A row is a checkbox, the name, one line below it, and
  the size. That line says what happens afterwards, or for a leftover what it is or why it
  can go. Pressing the row opens the rest: the path, evidence, explanation, and the command
  of its own tool. Actions of a row appear on hover and keyboard focus.
- Never repeat on every row what is true for the whole list, such as `Cache` or
  `Shared by every project`. Items with the same name show their folder. What the user would
  notice, such as signing in again, stays a badge on the closed row.
- An item that DustFril does not remove has a lock in place of its checkbox, and says so in
  words. Why the user or Core protects an item is on the closed row.
- The bar with the totals, mode, and **Review cleanup** appears once something is selected or
  recommended. It covers the full width and stays at the lower edge of the page.
- Pages that share a tab are chosen in one bar below the tabs.
- Display global cache paths, resolution evidence, and cleanup impact before
  explicit individual selection and confirmation.

### Delete Apps (Related Files)

- Name the tab after what people come for. The accurate name, related files, stays on
  the actions that open it for a project, a file, or a folder.
- Keep the selection bar in view once an item is picked, also with nothing selected.
- Start with the installed applications. Their names show at once and
  their sizes follow on their own. The largest is first, but rows move only when every
  size is known. The list can also be sorted by the last change or by name.
- The picked item has two lines: name, version, and kind, then path and identifier. What was
  not looked at is behind the question mark; why an item is unsupported stays in view.
  Beside it are showing it in its folder, copying the path, and the web.
- The web dialog of an application offers its App Store page, and its own site when the
  bundle identifier and the update address name the same domain. Core reads and opens that
  site; the host is on the button. The search words start with the name of the application,
  which the user sees before anything is sent.
- Accept one dropped item. Ignore drops while a cleanup is reviewed or runs.
- Label every item with its kind, its confidence and what that rests on, and
  whether it is protected. Never rely on color alone.
- Never preselect the chosen item or an item found by name only.
- Prefer an informed choice over a block. Name what the user will notice, such
  as signing in again, on the item, when it is selected, and in the
  confirmation. Say also what is not affected.
- Pages that list files offer **Review related files**, which opens this view.

### Leftovers

- Looked for when the tab is first shown, without a network connection.
- Groups in this order: **Safe to remove**, **Check first**, **Unknown**, **Keep**.
  Each group says what it means, and each item gives the reason for its verdict.
- Only **Safe to remove** is selected at first. Items that only an administrator
  can remove have no active checkbox and explain what to do in Finder.
- Folders that could not be read are listed as **Not checked**, never as empty.
- An explanation answers four questions in the same order: what it is, what it is
  used for, what happens after removing it, and how to remove it. It names its
  source and says when only the name matches.

- Look an item up through the one web dialog described under **Web search**.

### Messages

- A page that was not scanned yet has no state: no box and no badge, only a short line
  beside **?** (`ScanHeader` `idle`) and the button. "Nothing found" is said only after a
  scan looked, and a badge never repeats the title next to it.
- Something that just happened and needs nothing from the user, such as a scan that was
  stopped, is a toast (`showToast`). It goes within five seconds, waits while it is pointed
  at, and lies over the page, so that no row moves when it goes.
- What limits a result stays with it as a word beside its date (`ScanMark`): **Partial
  result**, **Earlier result**, **Stopped**, **Changed since**. A partial list must never
  look complete once the toast is gone.
- Errors, choices, and warnings that need an action stay in place until they are solved.

### Security and Integrity

- **Run all checks** runs the local checks one after another, and never the OSV lookup.
  Each tab shows how many findings its last result has.
- List only categories with findings, and name the others in one line.
- Require explicit user triggers for every security scan; navigating between views
  never starts a scan.
- The files behind a finding open from its row: the workflow, the settings file, or the
  `package.json` or `Cargo.toml` beside a lockfile, which is what the user edits. An
  executable is only shown in its folder.
- Evidence keeps the lines of the script it comes from.
- **Known Vulnerabilities** is a page of its own, since it is the only check that asks a
  service. It has the same header as the others. One line says what it compares and sends;
  the rest is behind the question mark. Every vulnerability has one row, with the version that fixes it.
- Keep the OSV lookup on its own button. It opens the exact list of what is sent and what
  is kept back, starts on **Cancel**, and sends only what the user agreed to. No other
  control or scan may use the network, and a failed lookup is never a clean result.
- A package name alone is never a critical finding. Say whether the version is affected,
  not affected, or unknown, and call it the version of the lockfile, not the installed one.
- A command to run yourself stands on its own line that looks like a terminal, with a button
  that copies exactly the command and one that types it in a terminal (`CommandLine`). It is
  never run: the user presses Enter there. A place in another application stays
  text. A command found in a scanned project is evidence, and gets no such button.
- Links open through Core's list of known sites (`api::links`). An address from an answer
  of a service is never opened. The one site outside the list is that of an application.
- Show the file, the line, and the kind of a secret. Never show the secret or the value
  of a setting, also not in an export or in the history.
- Order findings, lockfiles, workflows, and hooks from the highest risk to the lowest,
  and show the findings before the inspected inputs.
- Explain each supply-chain finding from Core's offline guidance: threat type, when it
  applies, what to do, and for a known incident the affected versions.
- Label a package with its version (`name@version`) when Core reports one. While there
  are reported lifecycle scripts, show only those until the user turns the filter off.
- Use the same first line and rows as the Cleanup lists (`ScanHeader`, `ItemRow`): the
  explanation behind **?**, the few numbers of the result (`SummaryLine`), then export and
  refresh as icons. No summary cards.
- Every finding is closed at first, also a critical one. The closed row shows the risk in
  words and the reason; evidence, advice, and links are behind a press. Never put the risk
  or the reason only in the details.
- A page with several lists shows all of them at a glance (`FoldSection`): one line per
  list with its number of rows and how many there are of each risk, in words. A list with
  more than five rows starts closed. What limits a list stays in view while it is closed.
- Fold what is rarely changed, such as the choice of tools to check, and fold the reasons
  of a partial result when there is more than one. Its title always stays visible.
- Communicate every risk, lockfile, workflow, integrity, and signature state with
  explicit text labels (`Badge`), never color alone.
- Keep partial analysis, unsupported scope, empty input, and errors visually and
  textually distinct from clean zero-finding results.
- Preserve the distinction between executable integrity evidence (path/hash changes
  or signature state) and proven malicious behavior.

### Selecting and working on after a cleanup

- A row is two lines: name, size, and actions, then what happens after removal with the
  details behind it. A badge is shown only when it sets the item apart: a kind that the
  heading does not name, less than high confidence, or a warning. Warnings are never
  folded away. Related files always show their confidence.
- Every list that can be cleaned uses `components/Selection.tsx`: a checkbox above
  the list and above each group, Shift-click, `Cmd/Ctrl+A`, and the arrow keys.
- Selecting many items never adds what is protected, for review only, or marked
  `individualOnly` by Core: data that can be lost, items with consequences, and items
  whose owner is a guess. Those are chosen one by one. In **Delete Apps** the user came to
  remove the picked application, so there selecting all takes everything with its exact
  bundle identifier, and the confirmation still asks about each kind. What matches only by
  name stays one by one. A checkbox that could never select anything is not shown.
- Selecting all means the rows on screen. While a filter hides rows, a separate button
  selects the whole list, and the bar says how many selected items are hidden. Hidden
  items are never cleaned.
- A cleanup locks lists only while files are being removed. What is gone leaves the list
  at once. Core then checks only what the cleanup touched, in the background.
- Keep the page, filter, order, open details, and selection. Never select anything new
  after a cleanup. Only a scan the user asks for starts with the recommended items.
- When the check afterwards fails, say so and keep the list usable. When the outcome of a
  cleanup is not known, never call it a success.
- A read-only page says when something it shows was removed since its scan.

### Secondary actions, tooltips, and dialogs

- A secondary action that repeats on every row is an `IconButton`: reveal, copy the
  path, review related files, and look up on the web. Its label is the accessible name
  and the tooltip, which appears on hover and on keyboard focus.
- Starting, stopping, repeating, exporting, and choosing a folder or file are icons too,
  always the same ones: play (filled, the main action of the page), square, circular arrow,
  arrow down, folder, and page. `StopButton` stands where the action was. More to know goes
  into `detail`, below the name in the tooltip. A disabled icon also has its name.
- What removes, accepts, or sends keeps its text: **Review cleanup**, **Move to Trash**,
  **Delete permanently**, **Accept Baseline**, the OSV lookup, and every button of a dialog.
  A warning is never only in a tooltip.
- Use the words of the system: **Show in Finder**, **Show in File Explorer**.
- Every dialog uses `Dialog`. It traps the focus, closes with `Escape` or a press beside it
  unless work is running, and gives the focus back. A dialog that asks for consent or removes data is an
  alert dialog, starts on **Cancel**, and ignores a press beside it.

### Web search

- One globe button opens one dialog for every search. Official pages come first, then
  the question, the editable words, the search engine, and the exact address.
- Fill in only names from DustFril's own lists, public package names, and what Core
  marks as public. Otherwise leave the field empty and say why.
- The words follow the language of the app. Words the user typed are never replaced.
- Send region parameters only where the search engine documents them (DuckDuckGo). Never
  say that a search engine is forced to answer in a language.
- Nothing found on the web changes a verdict or starts an action.

### Keyboard

- `Cmd+K` or `Ctrl+K` opens quick navigation, `Cmd+,` opens **Settings**, and `Cmd+F`
  moves to the filter of the page. They are off while a dialog is open. Quick navigation
  goes to pages and starts checks, and never removes anything.

### Destructive actions

- Cleanup always requires explicit review and confirmation in a modal dialog. The one
  exception is **Move to Trash** on a single ordinary item in the folder view.
- Visually and textually distinguish **Move to Trash** (`Recoverable`) from
  **Delete Permanently** (`Irreversible`, danger border and danger confirm button).
- Separate recommended items from manually selected `Needs Review` / `Keep` items
  during review, and retain all Core safety checks and per-path failure reporting.

## Frontend architecture

Reusable presentation primitives live in `apps/tauri/src/components/ui/`:

- `Button` (`primary` | `secondary` | `ghost` | `danger`, sizes `xs` | `sm` | `md` | `icon`)
- `Badge` (`neutral` | `info` | `success` | `warning` | `danger`)
- `StatusBanner` (`neutral` | `info` | `warning` | `danger`)
- `SubNavTabs` (accessible `tablist` for Security and History sub-views)
- `Dialog` (the frame of every dialog: holds the focus, closes with `Escape`, gives the
  focus back, and starts on the safe choice when something cannot be undone)

All business rules, scanners, analyzers, cleanup validation, and Tauri contracts remain
unchanged in `crates/core` and `apps/tauri/src-tauri`.

## Review checklist

- [ ] Every visible control applies to the active view; no duplicate destinations or repeated paths.
- [ ] Neutral surfaces, borders, and primary buttons; Fril blue and yellow remain restrained.
- [ ] All storage sizes, counts, and deltas use `tabular-nums` and align consistently.
- [ ] Unknown, unavailable, partial, unsupported, and error states are never shown as zero or clean.
- [ ] Security and cleanup states never rely on color alone.
- [ ] Light mode, dark mode, narrow/wide windows, keyboard focus, and reduced motion are verified.
- [ ] Cleanup confirmations explicitly distinguish Move to Trash from Delete Permanently.
