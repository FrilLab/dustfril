//! Read-only size tree of one folder the user chose.
//!
//! The tree stays in this process and is queried one folder at a time. Its
//! size is bounded: each folder keeps its largest entries, and once the tree is
//! large, small folders keep only their totals.

use std::{
    collections::{HashSet, VecDeque},
    ffi::OsStr,
    fs::{self, Metadata},
    path::{Path, PathBuf},
    sync::{
        Arc, LazyLock, Mutex,
        atomic::{AtomicU64, AtomicUsize, Ordering},
    },
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use rayon::prelude::*;

use crate::{
    error::{DustError, DustResult},
    fs::{FileId, allocated_bytes, file_id, is_cloud_placeholder, link_count},
    models::{
        Ecosystem, Exploration, ExplorerEntry, ExplorerFilter, ExplorerGaps, ExplorerKind,
        ExplorerLabel, ExplorerListing, ExplorerProgress, ExplorerQuery, ScanAccessSummary,
    },
    operation::CancellationToken,
    review::random_token,
    scanner::DETECTORS,
};

const MAX_ENTRIES: usize = 200;
const MAX_RESULTS: usize = 200;
const MAX_EXPLORATIONS: usize = 2;
const MAX_SAMPLES: usize = 8;
/// Entries kept before folders below `DETAIL_BYTES` keep only their totals.
const DETAIL_ENTRIES: usize = 100_000;
const DETAIL_BYTES: u64 = 1024 * 1024;
const PROGRESS_INTERVAL: Duration = Duration::from_millis(100);

const INSTALLERS: &[&str] = &["dmg", "iso", "pkg", "xip"];
const ARCHIVES: &[&str] = &["7z", "bz2", "gz", "rar", "tar", "tgz", "xz", "zip", "zst"];
/// Folders that Finder presents as a single item.
const PACKAGES: &[&str] = &[
    "app",
    "backupdb",
    "bundle",
    "framework",
    "logicx",
    "photoslibrary",
    "sparsebundle",
    "tmbackup",
    "xcarchive",
];

struct Node {
    name: String,
    kind: ExplorerKind,
    logical: u64,
    allocated: u64,
    files: u64,
    modified: Option<SystemTime>,
    label: Option<ExplorerLabel>,
    ecosystem: Option<Ecosystem>,
    children: Vec<Node>,
    omitted: u64,
    omitted_bytes: u64,
}

struct Tree {
    summary: Exploration,
    root: PathBuf,
    node: Node,
}

static TREES: LazyLock<Mutex<VecDeque<Arc<Tree>>>> = LazyLock::new(Mutex::default);

/// Measures `root` and keeps the result for later queries.
pub(crate) fn explore(
    root: &Path,
    exclusions: &[PathBuf],
    cancellation: &CancellationToken,
    on_progress: &(dyn Fn(ExplorerProgress) + Sync),
) -> DustResult<Exploration> {
    let metadata =
        fs::symlink_metadata(root).map_err(|_| DustError::InvalidPath(root.to_path_buf()))?;
    if !metadata.is_dir() {
        return Err(DustError::InvalidPath(root.to_path_buf()));
    }
    // Fail clearly when the chosen folder itself cannot be read.
    fs::read_dir(root)?;
    let root = fs::canonicalize(root)?;

    let walk = Walk {
        device: file_id(&metadata).map(|(device, _)| device),
        excluded: exclusions.iter().cloned().collect(),
        cancellation,
        started: Instant::now(),
        detail_entries: DETAIL_ENTRIES,
        retained: AtomicUsize::new(0),
        linked: Mutex::default(),
        gaps: Mutex::default(),
        files: AtomicU64::new(0),
        bytes: AtomicU64::new(0),
        last_sent: Mutex::new(None),
        on_progress,
    };
    let node = walk.directory(&root, &metadata, 0);
    walk.send("");

    let summary = Exploration {
        id: random_token(),
        root: entry(&node, root.clone(), true),
        cancelled: cancellation.is_cancelled(),
        elapsed_ms: walk.started.elapsed().as_millis() as u64,
        gaps: walk
            .gaps
            .into_inner()
            .unwrap_or_else(|error| error.into_inner()),
    };
    let mut trees = lock(&TREES);
    while trees.len() >= MAX_EXPLORATIONS {
        trees.pop_front();
    }
    trees.push_back(Arc::new(Tree {
        summary: summary.clone(),
        root,
        node,
    }));
    Ok(summary)
}

/// Lists the largest entries of a folder inside an exploration.
pub(crate) fn list(id: &str, folder: &Path) -> DustResult<ExplorerListing> {
    let tree = tree(id)?;
    let relative = folder
        .strip_prefix(&tree.root)
        .map_err(|_| DustError::InvalidPath(folder.to_path_buf()))?;
    let mut node = &tree.node;
    for part in relative.components() {
        let name = part.as_os_str().to_string_lossy();
        node = node
            .children
            .iter()
            .find(|child| child.name == name && child.kind == ExplorerKind::Directory)
            .ok_or_else(|| DustError::InvalidPath(folder.to_path_buf()))?;
    }
    Ok(ExplorerListing {
        folder: entry(node, folder.to_path_buf(), true),
        entries: node
            .children
            .iter()
            .map(|child| entry(child, folder.join(&child.name), false))
            .collect(),
        omitted: node.omitted,
        omitted_bytes: node.omitted_bytes,
    })
}

/// Finds the largest retained entries that match a query.
pub(crate) fn search(id: &str, query: &ExplorerQuery) -> DustResult<Vec<ExplorerEntry>> {
    let tree = tree(id)?;
    let text = query.text.trim().to_lowercase();
    let changed_before = query.unchanged_for_days.and_then(|days| {
        SystemTime::now().checked_sub(Duration::from_secs(days.saturating_mul(24 * 60 * 60)))
    });
    let matches = |node: &Node| {
        let kind = match query.filter {
            ExplorerFilter::Files => node.kind == ExplorerKind::File,
            ExplorerFilter::Folders => node.kind != ExplorerKind::File,
            ExplorerFilter::All => true,
            ExplorerFilter::Installers => matches!(
                node.label,
                Some(ExplorerLabel::Installer | ExplorerLabel::Archive)
            ),
            ExplorerFilter::Artifacts => node.label == Some(ExplorerLabel::ProjectArtifact),
        };
        kind && node.logical >= query.minimum_bytes
            && (text.is_empty() || node.name.to_lowercase().contains(&text))
            && changed_before
                .is_none_or(|limit| node.modified.is_some_and(|modified| modified < limit))
    };

    let mut found = Vec::<(&Node, PathBuf)>::new();
    let mut pending = vec![(&tree.node, tree.root.clone())];
    while let Some((node, path)) = pending.pop() {
        for child in &node.children {
            let path = path.join(&child.name);
            if matches(child) {
                found.push((child, path.clone()));
            }
            if !child.children.is_empty() {
                pending.push((child, path));
            }
        }
        // Keeps memory bounded for a query that matches everything.
        if found.len() > MAX_RESULTS * 20 {
            keep_largest(&mut found);
        }
    }
    keep_largest(&mut found);
    Ok(found
        .into_iter()
        .map(|(node, path)| entry(node, path, false))
        .collect())
}

fn keep_largest(found: &mut Vec<(&Node, PathBuf)>) {
    found.sort_by(|(left, left_path), (right, right_path)| {
        right
            .logical
            .cmp(&left.logical)
            .then_with(|| left_path.cmp(right_path))
    });
    found.truncate(MAX_RESULTS);
}

fn tree(id: &str) -> DustResult<Arc<Tree>> {
    lock(&TREES)
        .iter()
        .find(|tree| tree.summary.id == id)
        .cloned()
        .ok_or_else(|| {
            DustError::StaleReview("this result is no longer available. Scan again".to_owned())
        })
}

fn entry(node: &Node, path: PathBuf, open: bool) -> ExplorerEntry {
    ExplorerEntry {
        name: node.name.clone(),
        path,
        kind: node.kind,
        logical_bytes: node.logical,
        allocated_bytes: cfg!(unix).then_some(node.allocated),
        files: node.files,
        modified_ms: node
            .modified
            .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
            .map(|elapsed| elapsed.as_millis() as u64),
        label: node.label,
        ecosystem: node.ecosystem,
        can_open: open || (node.kind == ExplorerKind::Directory && !node.children.is_empty()),
    }
}

struct Walk<'a> {
    device: Option<u64>,
    excluded: HashSet<PathBuf>,
    cancellation: &'a CancellationToken,
    started: Instant,
    detail_entries: usize,
    retained: AtomicUsize,
    /// Files with several names that were already counted.
    linked: Mutex<HashSet<FileId>>,
    gaps: Mutex<ExplorerGaps>,
    files: AtomicU64,
    bytes: AtomicU64,
    last_sent: Mutex<Option<Instant>>,
    on_progress: &'a (dyn Fn(ExplorerProgress) + Sync),
}

impl Walk<'_> {
    fn directory(&self, path: &Path, metadata: &Metadata, depth: usize) -> Node {
        let name = name_of(path);
        let (label, ecosystem) = directory_label(path, &name);
        let extension = extension(&name);
        let is_package = depth > 0
            && (label == Some(ExplorerLabel::GitData) || PACKAGES.contains(&extension.as_str()));
        let mut node = Node {
            kind: if is_package {
                ExplorerKind::Package
            } else {
                ExplorerKind::Directory
            },
            name,
            logical: 0,
            allocated: 0,
            files: 0,
            modified: metadata.modified().ok(),
            label,
            ecosystem,
            children: Vec::new(),
            omitted: 0,
            omitted_bytes: 0,
        };
        self.progress(&node.name);

        let mut directories = Vec::new();
        match fs::read_dir(path) {
            Ok(entries) => {
                for entry in entries {
                    if self.cancellation.is_cancelled() {
                        break;
                    }
                    let Ok(entry) = entry else {
                        self.unreadable(path);
                        continue;
                    };
                    let path = entry.path();
                    // `DirEntry::metadata` does not follow links.
                    let Ok(metadata) = entry.metadata() else {
                        self.unreadable(&path);
                        continue;
                    };
                    if metadata.is_symlink() {
                        continue;
                    }
                    if is_cloud_placeholder(&metadata) {
                        lock(&self.gaps).in_cloud += 1;
                    } else if metadata.is_dir() {
                        if self.excluded.contains(&path) {
                            lock(&self.gaps).excluded += 1;
                        } else if file_id(&metadata).map(|(device, _)| device) != self.device {
                            lock(&self.gaps).other_volumes += 1;
                        } else {
                            directories.push((path, metadata));
                        }
                    } else if metadata.is_file()
                        && let Some(file) = self.file(&path, &metadata)
                    {
                        node.children.push(file);
                    }
                }
            }
            Err(_) => self.unreadable(path),
        }

        let measure = |(path, metadata): &(PathBuf, Metadata)| {
            (!self.cancellation.is_cancelled()).then(|| self.directory(path, metadata, depth + 1))
        };
        // Deep trees gain nothing from more tasks and would only use stack.
        if depth < 16 && directories.len() > 1 {
            node.children
                .par_extend(directories.par_iter().filter_map(measure));
        } else {
            node.children.extend(directories.iter().filter_map(measure));
        }
        self.settle(&mut node);
        node
    }

    /// Returns `None` for another name of a file that was already counted.
    fn file(&self, path: &Path, metadata: &Metadata) -> Option<Node> {
        if link_count(metadata) > 1
            && let Some(id) = file_id(metadata)
            && !lock(&self.linked).insert(id)
        {
            return None;
        }
        let logical = metadata.len();
        self.files.fetch_add(1, Ordering::Relaxed);
        self.bytes.fetch_add(logical, Ordering::Relaxed);
        let name = name_of(path);
        Some(Node {
            kind: ExplorerKind::File,
            logical,
            allocated: allocated_bytes(metadata).unwrap_or(0),
            files: 1,
            modified: metadata.modified().ok(),
            label: archive_label(&name),
            ecosystem: None,
            name,
            children: Vec::new(),
            omitted: 0,
            omitted_bytes: 0,
        })
    }

    /// Totals a finished folder and drops detail nobody can open.
    fn settle(&self, node: &mut Node) {
        for child in &node.children {
            node.logical = node.logical.saturating_add(child.logical);
            node.allocated = node.allocated.saturating_add(child.allocated);
            node.files = node.files.saturating_add(child.files);
            node.modified = node.modified.max(child.modified);
        }
        let keep = if node.kind == ExplorerKind::Package
            || (node.logical < DETAIL_BYTES
                && self.retained.load(Ordering::Relaxed) > self.detail_entries)
        {
            0
        } else {
            MAX_ENTRIES
        };
        node.children.sort_by(|left, right| {
            right
                .logical
                .cmp(&left.logical)
                .then_with(|| left.name.cmp(&right.name))
        });
        let kept = keep.min(node.children.len());
        self.retained.fetch_add(kept, Ordering::Relaxed);
        for dropped in node.children.drain(kept..) {
            node.omitted += 1;
            node.omitted_bytes = node.omitted_bytes.saturating_add(dropped.logical);
        }
        node.children.shrink_to_fit();
    }

    fn unreadable(&self, path: &Path) {
        let mut gaps = lock(&self.gaps);
        gaps.unreadable += 1;
        if gaps.unreadable_samples.len() < MAX_SAMPLES {
            gaps.unreadable_samples.push(path.to_path_buf());
        }
    }

    fn progress(&self, current: &str) {
        // Skipping an update is better than making every worker wait for it.
        let Ok(mut last_sent) = self.last_sent.try_lock() else {
            return;
        };
        if last_sent.is_none_or(|sent| sent.elapsed() >= PROGRESS_INTERVAL) {
            *last_sent = Some(Instant::now());
            self.send(current);
        }
    }

    fn send(&self, current: &str) {
        (self.on_progress)(ExplorerProgress {
            files: self.files.load(Ordering::Relaxed),
            logical_bytes: self.bytes.load(Ordering::Relaxed),
            current: current.to_owned(),
            elapsed_ms: self.started.elapsed().as_millis() as u64,
        });
    }
}

/// What a folder is, and for generated output what its project is built with.
pub(crate) fn directory_label(
    path: &Path,
    name: &str,
) -> (Option<ExplorerLabel>, Option<Ecosystem>) {
    if name == ".git" {
        return (Some(ExplorerLabel::GitData), None);
    }
    let Some(parent) = path.parent() else {
        return (None, None);
    };
    if name == "incremental" && parent.join(".fingerprint").is_dir() {
        return (Some(ExplorerLabel::CargoIncremental), None);
    }
    // Reading project metadata for every folder would be slow, so only
    // folders with a known artifact name are checked.
    let mut summary = ScanAccessSummary::new(parent);
    if let Some(detector) = DETECTORS.iter().find(|detector| {
        (detector.artifact_paths().contains(&name) || name.starts_with("cmake-build-"))
            && detector.is_artifact_directory_with_summary(path, &mut summary)
    }) {
        // One detector can tell several ecosystems apart, such as Java and Kotlin.
        let ecosystem = detector
            .project_with_summary(parent, parent, &mut summary)
            .map_or(detector.ecosystem(), |project| project.ecosystem);
        return (Some(ExplorerLabel::ProjectArtifact), Some(ecosystem));
    }
    let is_profile = path.join(".fingerprint").is_dir() && path.join("deps").is_dir();
    (is_profile.then_some(ExplorerLabel::CargoProfile), None)
}

fn name_of(path: &Path) -> String {
    path.file_name()
        .unwrap_or(path.as_os_str())
        .to_string_lossy()
        .into_owned()
}

/// Recognises installers and archives by their extension.
pub(crate) fn archive_label(name: &str) -> Option<ExplorerLabel> {
    let extension = extension(name);
    if INSTALLERS.contains(&extension.as_str()) {
        Some(ExplorerLabel::Installer)
    } else if ARCHIVES.contains(&extension.as_str()) {
        Some(ExplorerLabel::Archive)
    } else {
        None
    }
}

fn extension(name: &str) -> String {
    Path::new(name)
        .extension()
        .and_then(OsStr::to_str)
        .unwrap_or_default()
        .to_ascii_lowercase()
}

fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|error| error.into_inner())
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use super::*;

    fn write(root: &Path, relative: &str, bytes: usize) -> PathBuf {
        let path = root.join(relative);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, vec![1; bytes]).unwrap();
        path
    }

    fn fixture() -> (TempDir, PathBuf) {
        let temp = TempDir::new().unwrap();
        let root = fs::canonicalize(temp.path()).unwrap();
        (temp, root)
    }

    fn run(root: &Path, exclusions: &[PathBuf]) -> Exploration {
        explore(root, exclusions, &CancellationToken::default(), &|_| {}).unwrap()
    }

    fn names(entries: &[ExplorerEntry]) -> Vec<&str> {
        entries.iter().map(|entry| entry.name.as_str()).collect()
    }

    #[test]
    fn folders_are_opened_one_level_at_a_time_with_the_largest_first() {
        let (_temp, root) = fixture();
        write(&root, "videos/2024/long.mov", 3_000_000);
        write(&root, "videos/short.mov", 10);
        write(&root, "notes.txt", 5);

        let result = run(&root, &[]);
        let top = list(&result.id, &root).unwrap();
        let videos = list(&result.id, &root.join("videos")).unwrap();

        assert_eq!(result.root.logical_bytes, 3_000_015);
        assert_eq!(result.root.files, 3);
        assert_eq!(names(&top.entries), ["videos", "notes.txt"]);
        assert_eq!(names(&videos.entries), ["2024", "short.mov"]);
        assert!(videos.entries[0].can_open && !videos.entries[1].can_open);
        assert!(list(&result.id, Path::new("/")).is_err());
        assert!(list("unknown", &root).is_err());
    }

    #[test]
    fn only_certain_items_are_labelled() {
        let (_temp, root) = fixture();
        write(&root, "app/Cargo.toml", 1);
        write(&root, "app/target/debug/.fingerprint/a", 1);
        write(&root, "app/target/debug/deps/a", 2_000_000);
        write(&root, "app/target/debug/incremental/a", 1);
        write(&root, "target/thesis.txt", 1);
        write(&root, "old.DMG", 1);
        write(&root, "photos.zip", 1);
        write(&root, "app/.git/objects/a", 1);

        let result = run(&root, &[]);
        let label = |folder: &str, name: &str| {
            list(&result.id, &root.join(folder))
                .unwrap()
                .entries
                .into_iter()
                .find(|entry| entry.name == name)
                .unwrap()
                .label
        };

        assert_eq!(label("app", "target"), Some(ExplorerLabel::ProjectArtifact));
        assert_eq!(
            label("app/target", "debug"),
            Some(ExplorerLabel::CargoProfile)
        );
        assert_eq!(
            label("app/target/debug", "incremental"),
            Some(ExplorerLabel::CargoIncremental)
        );
        assert_eq!(label("app", ".git"), Some(ExplorerLabel::GitData));
        assert_eq!(label("", "target"), None, "no project metadata next to it");
        assert_eq!(label("", "old.DMG"), Some(ExplorerLabel::Installer));
        assert_eq!(label("", "photos.zip"), Some(ExplorerLabel::Archive));
        assert!(list(&result.id, &root.join("app/.git")).is_err());
    }

    #[test]
    fn generated_output_names_what_its_project_is_built_with() {
        let (_temp, root) = fixture();
        for (project, metadata, text, output) in [
            ("web", "package.json", "{}", "node_modules"),
            ("api", "build.gradle", "plugins { id 'java' }", "build"),
            (
                "app",
                "build.gradle.kts",
                "plugins { kotlin(\"jvm\") }",
                "build",
            ),
            ("shop", "pom.xml", "<project/>", "target"),
            ("tool", "Cargo.toml", "[package]", "target"),
        ] {
            write(&root, &format!("{project}/{output}/file"), 1);
            fs::write(root.join(project).join(metadata), text).unwrap();
        }
        write(&root, "tool/src/main.rs", 1);

        let kind = |path: &str| {
            let path = root.join(path);
            directory_label(&path, &name_of(&path))
        };

        for (path, ecosystem) in [
            ("web/node_modules", Ecosystem::Node),
            ("api/build", Ecosystem::Java),
            ("app/build", Ecosystem::Kotlin),
            ("shop/target", Ecosystem::Java),
            ("tool/target", Ecosystem::Rust),
        ] {
            let expected = (Some(ExplorerLabel::ProjectArtifact), Some(ecosystem));
            assert_eq!(kind(path), expected, "{path}");
        }
        assert_eq!(kind("tool/src"), (None, None));

        let result = run(&root, &[]);
        let listed = list(&result.id, &root.join("api")).unwrap();
        let output = listed.entries.iter().find(|entry| entry.name == "build");
        assert_eq!(output.unwrap().ecosystem, Some(Ecosystem::Java));
    }

    #[test]
    fn searches_cover_the_whole_tree_and_respect_every_condition() {
        let (_temp, root) = fixture();
        let old = write(&root, "downloads/2023/Tool-1.dmg", 2_000_000);
        write(&root, "downloads/2023/Tool-2.dmg", 3_000_000);
        write(&root, "downloads/movie.mov", 4_000_000);
        let long_ago = SystemTime::now() - Duration::from_secs(400 * 24 * 60 * 60);
        fs::File::options()
            .write(true)
            .open(&old)
            .unwrap()
            .set_modified(long_ago)
            .unwrap();
        let id = run(&root, &[]).id;
        let find = |query: ExplorerQuery| search(&id, &query).unwrap();

        assert_eq!(
            names(&find(ExplorerQuery::default())),
            ["movie.mov", "Tool-2.dmg", "Tool-1.dmg"]
        );
        assert_eq!(
            names(&find(ExplorerQuery {
                filter: ExplorerFilter::Installers,
                text: "tool".to_owned(),
                unchanged_for_days: Some(365),
                ..ExplorerQuery::default()
            })),
            ["Tool-1.dmg"]
        );
        assert!(
            find(ExplorerQuery {
                minimum_bytes: 5_000_000,
                ..ExplorerQuery::default()
            })
            .is_empty()
        );

        write(&root, "tool/notes.txt", 1);
        let id = run(&root, &[]).id;
        let everything = search(
            &id,
            &ExplorerQuery {
                filter: ExplorerFilter::All,
                text: "tool".to_owned(),
                ..ExplorerQuery::default()
            },
        )
        .unwrap();
        let mut everything = names(&everything);
        everything.sort();
        assert_eq!(everything, ["Tool-1.dmg", "Tool-2.dmg", "tool"]);
    }

    #[test]
    fn a_folder_with_many_entries_keeps_the_largest_and_counts_the_rest() {
        let (_temp, root) = fixture();
        for index in 0..MAX_ENTRIES + 50 {
            write(&root, &format!("file-{index:03}"), index);
        }

        let result = run(&root, &[]);
        let listing = list(&result.id, &root).unwrap();

        assert_eq!(listing.entries.len(), MAX_ENTRIES);
        assert_eq!(listing.omitted, 50);
        assert_eq!(listing.omitted_bytes, (0..50).sum::<u64>());
        let listed: u64 = listing
            .entries
            .iter()
            .map(|entry| entry.logical_bytes)
            .sum();
        assert_eq!(listed + listing.omitted_bytes, result.root.logical_bytes);
    }

    #[test]
    fn small_nested_files_are_found() {
        let (_temp, root) = fixture();
        write(&root, "a/b/c/d/larger", 500);
        write(&root, "smaller", 10);

        let id = run(&root, &[]).id;

        assert_eq!(
            names(&search(&id, &ExplorerQuery::default()).unwrap()),
            ["larger", "smaller"]
        );
    }

    #[test]
    fn excluded_folders_are_counted_as_a_gap() {
        let (_temp, root) = fixture();
        write(&root, "private/a", 100);
        write(&root, "open/a", 10);

        let result = run(&root, &[root.join("private")]);

        assert_eq!(result.root.logical_bytes, 10);
        assert_eq!(result.gaps.excluded, 1);
    }

    #[cfg(unix)]
    #[test]
    fn links_are_not_followed_and_hard_links_count_once() {
        let (_temp, root) = fixture();
        let file = write(&root, "a/data", 1000);
        fs::create_dir(root.join("b")).unwrap();
        fs::hard_link(&file, root.join("b/data")).unwrap();
        std::os::unix::fs::symlink(&root, root.join("loop")).unwrap();

        let result = run(&root, &[]);

        assert_eq!(result.root.logical_bytes, 1000);
        assert_eq!(result.root.files, 1);
    }

    #[cfg(unix)]
    #[test]
    fn unreadable_folders_are_reported_and_the_rest_is_measured() {
        use std::os::unix::fs::PermissionsExt;

        let (_temp, root) = fixture();
        write(&root, "locked/a", 100);
        write(&root, "open/a", 10);
        let locked = root.join("locked");
        fs::set_permissions(&locked, fs::Permissions::from_mode(0o000)).unwrap();
        let readable_anyway = fs::read_dir(&locked).is_ok();

        let result = run(&root, &[]);
        fs::set_permissions(&locked, fs::Permissions::from_mode(0o700)).unwrap();

        if !readable_anyway {
            assert_eq!(result.root.logical_bytes, 10);
            assert_eq!(result.gaps.unreadable_samples, [locked]);
        }
    }

    #[test]
    fn a_cancelled_walk_says_so() {
        let (_temp, root) = fixture();
        write(&root, "a/b/c", 1);
        let cancellation = CancellationToken::new();
        cancellation.cancel();

        let result = explore(&root, &[], &cancellation, &|_| {}).unwrap();

        assert!(result.cancelled);
        assert_eq!(result.root.logical_bytes, 0);
    }
}
