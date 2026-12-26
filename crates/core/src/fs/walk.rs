use std::{
    collections::HashSet,
    fs, io,
    path::{Path, PathBuf},
};

use walkdir::WalkDir;

use super::measure::{file_id, is_cloud_placeholder};
use crate::{
    error::{DustError, DustResult},
    models::ScanAccessSummary,
    operation::CancellationToken,
};

/// Directories an unbounded walk keeps open at once. Applications started from
/// the macOS Dock may open only 256 files, and several walks run in parallel.
pub(crate) const MAX_OPEN_DIRECTORIES: usize = 10;

/// Collect all directories in a filesystem tree.
///
/// Invalid or symbolic-link roots and traversal errors are returned instead of
/// being silently omitted from the result.
pub fn walk_dirs(root: &Path) -> DustResult<Vec<PathBuf>> {
    walk_dirs_with_summary(root, &mut ScanAccessSummary::default())
}

/// Collects directories while recording traversal access in an existing
/// scan-level summary.
///
/// The traversal does not follow symbolic links. A traversal error remains an
/// error, preserving the scanner's existing failure semantics, but is added to
/// the in-memory summary before it is returned.
pub fn walk_dirs_with_summary(
    root: &Path,
    summary: &mut ScanAccessSummary,
) -> DustResult<Vec<PathBuf>> {
    let mut directories = Vec::new();
    visit_dirs(root, &WalkOptions::default(), summary, |path, _| {
        directories.push(path.to_path_buf());
        true
    })?;
    Ok(directories)
}

/// How a traversal treats places it should not or cannot enter.
#[derive(Debug, Clone, Default)]
pub struct WalkOptions {
    /// Absolute paths whose subtrees are left out.
    pub excluded: HashSet<PathBuf>,
    pub cancellation: CancellationToken,
    /// Records unreadable places and continues instead of stopping.
    pub tolerant: bool,
}

/// Visits directories top-down without following links and without retaining
/// them.
///
/// `visit` returns whether to enter the directory. Every directory is counted,
/// except those that are never entered: Git data, other volumes, content
/// stored in the cloud, and excluded paths. A cancelled walk returns
/// [`DustError::Cancelled`].
pub fn visit_dirs(
    root: &Path,
    options: &WalkOptions,
    summary: &mut ScanAccessSummary,
    mut visit: impl FnMut(&Path, &mut ScanAccessSummary) -> bool,
) -> DustResult<()> {
    let root_metadata = match fs::symlink_metadata(root) {
        Ok(metadata) if metadata.is_dir() => metadata,
        Ok(_) => return Err(DustError::InvalidPath(root.to_path_buf())),
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            return Err(DustError::InvalidPath(root.to_path_buf()));
        }
        Err(error) => return Err(DustError::Io(error)),
    };
    let root_device = file_id(&root_metadata).map(|(device, _)| device);

    let mut entries = WalkDir::new(root)
        .max_open(MAX_OPEN_DIRECTORIES)
        .into_iter();
    while let Some(entry) = entries.next() {
        if options.cancellation.is_cancelled() {
            return Err(DustError::Cancelled);
        }
        let entry = match entry {
            Ok(entry) => entry,
            Err(error) => {
                summary.record_failure(error.path().unwrap_or(root), &error.to_string());
                if options.tolerant && error.depth() > 0 {
                    continue;
                }
                return Err(DustError::Io(io::Error::other(error)));
            }
        };

        if entry.file_type().is_symlink() {
            summary.record_symlink_skipped();
            continue;
        }
        if !entry.file_type().is_dir() {
            continue;
        }
        if entry.depth() > 0 {
            if entry.file_name() == ".git" {
                entries.skip_current_dir();
                continue;
            }
            if options.excluded.contains(entry.path()) {
                summary.excluded_skipped = summary.excluded_skipped.saturating_add(1);
                entries.skip_current_dir();
                continue;
            }
            // walkdir's own metadata lacks the flags that mark cloud content.
            if let Ok(metadata) = fs::symlink_metadata(entry.path()) {
                if is_cloud_placeholder(&metadata) {
                    summary.cloud_skipped = summary.cloud_skipped.saturating_add(1);
                    entries.skip_current_dir();
                    continue;
                }
                if file_id(&metadata).map(|(device, _)| device) != root_device {
                    summary.mounts_skipped = summary.mounts_skipped.saturating_add(1);
                    entries.skip_current_dir();
                    continue;
                }
            }
        }

        summary.record_directory();
        if !visit(entry.path(), summary) {
            entries.skip_current_dir();
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use super::*;

    #[test]
    fn walk_dirs_returns_root_and_nested_directories() {
        let temp_dir = TempDir::new().unwrap();
        let nested = temp_dir.path().join("a").join("b");
        std::fs::create_dir_all(&nested).unwrap();

        let dirs = walk_dirs(temp_dir.path()).unwrap();

        assert!(dirs.iter().any(|path| path == temp_dir.path()));
        assert!(dirs.iter().any(|path| path == &temp_dir.path().join("a")));
        assert!(dirs.iter().any(|path| path == &nested));
    }

    #[test]
    fn walk_dirs_with_summary_counts_visited_directories() {
        let temp_dir = TempDir::new().unwrap();
        std::fs::create_dir(temp_dir.path().join("nested")).unwrap();
        let mut summary = ScanAccessSummary::new(temp_dir.path());

        let dirs = walk_dirs_with_summary(temp_dir.path(), &mut summary).unwrap();

        assert_eq!(dirs.len(), 2);
        assert_eq!(summary.directories_visited, 2);
        assert_eq!(summary.symlinks_skipped, 0);
        assert_eq!(summary.failures, 0);
    }

    #[test]
    fn walk_dirs_rejects_missing_roots() {
        let temp_dir = TempDir::new().unwrap();
        let missing = temp_dir.path().join("missing");

        assert!(matches!(
            walk_dirs(&missing),
            Err(DustError::InvalidPath(path)) if path == missing
        ));
    }

    #[test]
    fn walk_dirs_rejects_file_roots() {
        let temp_dir = TempDir::new().unwrap();
        let file = temp_dir.path().join("file");
        std::fs::write(&file, "not a directory").unwrap();

        assert!(matches!(
            walk_dirs(&file),
            Err(DustError::InvalidPath(path)) if path == file
        ));
    }

    #[cfg(unix)]
    #[test]
    fn walk_dirs_rejects_symlink_roots() {
        use std::os::unix::fs::symlink;

        let temp_dir = TempDir::new().unwrap();
        let real_root = temp_dir.path().join("real-root");
        let link = temp_dir.path().join("link");
        std::fs::create_dir(&real_root).unwrap();
        symlink(&real_root, &link).unwrap();

        assert!(matches!(
            walk_dirs(&link),
            Err(DustError::InvalidPath(path)) if path == link
        ));
    }

    #[test]
    fn git_data_and_excluded_paths_are_not_entered() {
        let temp_dir = TempDir::new().unwrap();
        let root = temp_dir.path();
        for path in [".git/objects", "kept/inner", "skipped/inner"] {
            std::fs::create_dir_all(root.join(path)).unwrap();
        }
        let options = WalkOptions {
            excluded: HashSet::from([root.join("skipped")]),
            ..WalkOptions::default()
        };
        let mut summary = ScanAccessSummary::new(root);
        let mut visited = Vec::new();

        visit_dirs(root, &options, &mut summary, |path, _| {
            visited.push(path.strip_prefix(root).unwrap().to_path_buf());
            true
        })
        .unwrap();

        visited.sort();
        assert_eq!(visited, ["", "kept", "kept/inner"].map(PathBuf::from));
        assert_eq!(summary.excluded_skipped, 1);
    }

    #[test]
    fn cancellation_stops_the_walk() {
        let temp_dir = TempDir::new().unwrap();
        std::fs::create_dir_all(temp_dir.path().join("a/b/c")).unwrap();
        let options = WalkOptions::default();
        let mut visited = 0;

        let result = visit_dirs(
            temp_dir.path(),
            &options,
            &mut ScanAccessSummary::default(),
            |_, _| {
                visited += 1;
                options.cancellation.cancel();
                true
            },
        );

        assert!(matches!(result, Err(DustError::Cancelled)));
        assert_eq!(visited, 1);
    }

    #[cfg(unix)]
    #[test]
    fn a_tolerant_walk_records_unreadable_places_and_continues() {
        use std::os::unix::fs::PermissionsExt;

        let temp_dir = TempDir::new().unwrap();
        let locked = temp_dir.path().join("a-locked");
        std::fs::create_dir(&locked).unwrap();
        std::fs::create_dir(temp_dir.path().join("b-open")).unwrap();
        std::fs::set_permissions(&locked, std::fs::Permissions::from_mode(0o000)).unwrap();
        let readable_anyway = std::fs::read_dir(&locked).is_ok();
        let mut summary = ScanAccessSummary::new(temp_dir.path());
        let mut visited = Vec::new();

        let result = visit_dirs(
            temp_dir.path(),
            &WalkOptions {
                tolerant: true,
                ..WalkOptions::default()
            },
            &mut summary,
            |path, _| {
                visited.push(path.to_path_buf());
                true
            },
        );
        std::fs::set_permissions(&locked, std::fs::Permissions::from_mode(0o700)).unwrap();

        result.unwrap();
        assert!(visited.contains(&temp_dir.path().join("b-open")));
        assert_eq!(summary.failures, u64::from(!readable_anyway));
    }

    #[cfg(unix)]
    #[test]
    fn walk_dirs_with_summary_counts_skipped_symbolic_links() {
        use std::os::unix::fs::symlink;

        let temp_dir = TempDir::new().unwrap();
        let target = temp_dir.path().join("target");
        std::fs::create_dir(&target).unwrap();
        symlink(&target, temp_dir.path().join("link")).unwrap();
        let mut summary = ScanAccessSummary::new(temp_dir.path());

        walk_dirs_with_summary(temp_dir.path(), &mut summary).unwrap();

        assert_eq!(summary.directories_visited, 2);
        assert_eq!(summary.symlinks_skipped, 1);
    }
}
