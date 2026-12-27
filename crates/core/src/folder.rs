//! Read-only listing of one folder, with folder sizes measured on request.
//!
//! Unlike the explorer, which measures a whole tree before showing it, this
//! shows the direct children at once and fills in their sizes one by one.

mod search;

pub(crate) use search::search;

use std::{
    collections::HashSet,
    fs::{self, Metadata},
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};

use rayon::prelude::*;

use crate::{
    error::{DustError, DustResult},
    explorer::{archive_label, directory_label},
    fs::{combined_footprint, file_id, is_cloud_placeholder, measure_directory_with},
    models::{
        FolderEntry, FolderEntryKind, FolderListing, FolderMeasurement, FolderTotal,
        UnmeasuredReason, path_contains,
    },
    operation::CancellationToken,
};

/// Lists the direct children of `folder`, hidden ones included.
pub(crate) fn list(folder: &Path, exclusions: &[PathBuf]) -> DustResult<FolderListing> {
    let metadata =
        fs::symlink_metadata(folder).map_err(|_| DustError::InvalidPath(folder.to_path_buf()))?;
    if !metadata.is_dir() {
        return Err(DustError::InvalidPath(folder.to_path_buf()));
    }
    let folder = fs::canonicalize(folder)?;
    let device = device(&metadata);

    let mut listing = FolderListing {
        parent: folder.parent().map(Path::to_path_buf),
        ..FolderListing::default()
    };
    for child in fs::read_dir(&folder)? {
        // `DirEntry::metadata` does not follow links.
        let Ok((path, metadata)) =
            child.and_then(|child| child.metadata().map(|metadata| (child.path(), metadata)))
        else {
            listing.unreadable += 1;
            continue;
        };
        listing
            .entries
            .push(entry(path, &metadata, device, exclusions));
    }
    listing
        .entries
        .sort_by(|left, right| left.path.cmp(&right.path));
    listing.path = Some(folder);
    Ok(listing)
}

/// Lists the given folders themselves. A missing one stays in the list.
pub(crate) fn list_roots(roots: &[PathBuf], exclusions: &[PathBuf]) -> FolderListing {
    let entries = roots
        .iter()
        .map(|root| match fs::symlink_metadata(root) {
            Ok(metadata) if metadata.is_dir() => {
                entry(root.clone(), &metadata, device(&metadata), exclusions)
            }
            _ => FolderEntry {
                name: name_of(root),
                path: root.clone(),
                kind: FolderEntryKind::Directory,
                hidden: false,
                modified_ms: None,
                size_bytes: None,
                unmeasured: Some(UnmeasuredReason::Unavailable),
                label: None,
                ecosystem: None,
            },
        })
        .collect();
    FolderListing {
        entries,
        ..FolderListing::default()
    }
}

/// Measures every listed folder and reports each one as soon as it is done.
///
/// Files are measured as well, because the total must count a file with
/// several names once, but only folders are reported.
pub(crate) fn measure(
    listing: &FolderListing,
    exclusions: &[PathBuf],
    cancellation: &CancellationToken,
    on_measured: &(dyn Fn(FolderMeasurement) + Sync),
) -> FolderTotal {
    let excluded: HashSet<PathBuf> = exclusions.iter().cloned().collect();
    let measurements: Vec<_> = listing
        .entries
        .par_iter()
        // Sizes differ by orders of magnitude, so folders are not batched.
        .with_max_len(1)
        .filter(|entry| entry.unmeasured.is_none())
        .filter_map(|entry| {
            if cancellation.is_cancelled() {
                return None;
            }
            let measurement = measure_directory_with(&entry.path, cancellation, &excluded);
            // A size that stopped halfway would look like a finished one.
            if measurement.cancelled {
                return None;
            }
            if entry.kind == FolderEntryKind::Directory {
                on_measured(FolderMeasurement {
                    path: entry.path.clone(),
                    footprint: measurement.footprint(),
                });
            }
            Some((entry, measurement))
        })
        .collect();

    // One saved workspace can lie inside another.
    let nested = |entry: &FolderEntry| {
        listing.path.is_none()
            && measurements.iter().any(|(other, _)| {
                other.path != entry.path && path_contains(&other.path, &entry.path)
            })
    };
    let outermost = measurements.iter().filter(|(entry, _)| !nested(entry));
    FolderTotal {
        footprint: combined_footprint(outermost.map(|(_, measurement)| measurement)),
        cancelled: cancellation.is_cancelled(),
    }
}

fn entry(
    path: PathBuf,
    metadata: &Metadata,
    parent_device: Option<u64>,
    exclusions: &[PathBuf],
) -> FolderEntry {
    let kind = if metadata.is_symlink() {
        FolderEntryKind::SymbolicLink
    } else if metadata.is_dir() {
        FolderEntryKind::Directory
    } else if metadata.is_file() {
        FolderEntryKind::File
    } else {
        FolderEntryKind::Other
    };
    let unmeasured = if matches!(kind, FolderEntryKind::SymbolicLink | FolderEntryKind::Other) {
        Some(UnmeasuredReason::NoContent)
    } else if is_cloud_placeholder(metadata) {
        Some(UnmeasuredReason::InCloud)
    } else if kind == FolderEntryKind::Directory
        && exclusions
            .iter()
            .any(|excluded| path_contains(excluded, &path))
    {
        Some(UnmeasuredReason::Excluded)
    } else if kind == FolderEntryKind::Directory && device(metadata) != parent_device {
        Some(UnmeasuredReason::OtherVolume)
    } else {
        None
    };
    let name = name_of(&path);
    let (label, ecosystem) = match kind {
        // What is left alone is not looked into either.
        _ if unmeasured.is_some() => (None, None),
        FolderEntryKind::Directory => directory_label(&path, &name),
        _ => (archive_label(&name), None),
    };
    FolderEntry {
        hidden: name.starts_with('.'),
        name,
        path,
        kind,
        modified_ms: metadata
            .modified()
            .ok()
            .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
            .map(|elapsed| elapsed.as_millis() as u64),
        size_bytes: (kind == FolderEntryKind::File && unmeasured.is_none())
            .then_some(metadata.len()),
        unmeasured,
        label,
        ecosystem,
    }
}

fn device(metadata: &Metadata) -> Option<u64> {
    file_id(metadata).map(|(device, _)| device)
}

fn name_of(path: &Path) -> String {
    path.file_name()
        .unwrap_or(path.as_os_str())
        .to_string_lossy()
        .into_owned()
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use tempfile::TempDir;

    use super::*;
    use crate::models::{Ecosystem, ExplorerLabel};

    fn fixture() -> (TempDir, PathBuf) {
        let temp = TempDir::new().unwrap();
        let root = fs::canonicalize(temp.path()).unwrap();
        (temp, root)
    }

    fn write(root: &Path, relative: &str, bytes: usize) {
        let path = root.join(relative);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, vec![1; bytes]).unwrap();
    }

    fn find<'a>(listing: &'a FolderListing, name: &str) -> &'a FolderEntry {
        listing
            .entries
            .iter()
            .find(|entry| entry.name == name)
            .unwrap()
    }

    fn sizes(
        listing: &FolderListing,
        exclusions: &[PathBuf],
        cancellation: &CancellationToken,
    ) -> (Vec<(String, u64)>, FolderTotal) {
        let measured = Mutex::new(Vec::new());
        let total = measure(listing, exclusions, cancellation, &|measurement| {
            measured.lock().unwrap().push((
                name_of(&measurement.path),
                measurement.footprint.logical_bytes,
            ));
        });
        let mut measured = measured.into_inner().unwrap();
        measured.sort();
        (measured, total)
    }

    #[test]
    fn hidden_entries_are_listed_and_folders_have_no_size_yet() {
        let (_temp, root) = fixture();
        write(&root, "src/main.rs", 10);
        write(&root, ".git/objects/a", 20);
        write(&root, ".env", 5);
        write(&root, "notes.txt", 0);

        let listing = list(&root, &[]).unwrap();

        let names: Vec<_> = listing.entries.iter().map(|entry| &entry.name).collect();
        assert_eq!(names, [".env", ".git", "notes.txt", "src"]);
        assert_eq!(listing.path.as_deref(), Some(root.as_path()));
        assert_eq!(listing.parent.as_deref(), root.parent());
        assert!(find(&listing, ".env").hidden && find(&listing, ".git").hidden);
        assert!(!find(&listing, "src").hidden);
        assert_eq!(find(&listing, ".env").size_bytes, Some(5));
        assert_eq!(find(&listing, "notes.txt").size_bytes, Some(0));
        // An unmeasured folder must not look like an empty one.
        assert_eq!(find(&listing, "src").size_bytes, None);
        assert_eq!(find(&listing, "src").unmeasured, None);
        assert!(find(&listing, "src").modified_ms.is_some());
    }

    #[test]
    fn entries_say_what_they_are_unless_they_are_left_alone() {
        let (_temp, root) = fixture();
        write(&root, "package.json", 2);
        write(&root, "node_modules/a", 1);
        write(&root, "photos.zip", 1);
        write(&root, "src/main.ts", 1);

        let listing = list(&root, &[]).unwrap();
        let excluded = list(&root, &[root.join("node_modules")]).unwrap();

        let modules = find(&listing, "node_modules");
        assert_eq!(modules.label, Some(ExplorerLabel::ProjectArtifact));
        assert_eq!(modules.ecosystem, Some(Ecosystem::Node));
        assert_eq!(
            find(&listing, "photos.zip").label,
            Some(ExplorerLabel::Archive)
        );
        assert_eq!(find(&listing, "src").label, None);
        assert_eq!(find(&excluded, "node_modules").label, None);
    }

    #[test]
    fn only_a_real_folder_can_be_listed() {
        let (_temp, root) = fixture();
        write(&root, "file", 1);

        assert!(list(&root.join("missing"), &[]).is_err());
        assert!(list(&root.join("file"), &[]).is_err());
    }

    #[test]
    fn every_folder_is_reported_on_its_own_and_counted_in_the_total() {
        let (_temp, root) = fixture();
        write(&root, "large/a/b", 300);
        write(&root, ".cache/c", 40);
        write(&root, "file", 7);
        fs::create_dir(root.join("empty")).unwrap();

        let listing = list(&root, &[]).unwrap();
        let (measured, total) = sizes(&listing, &[], &CancellationToken::default());

        assert_eq!(
            measured,
            [
                (".cache".to_owned(), 40),
                ("empty".to_owned(), 0),
                ("large".to_owned(), 300)
            ]
        );
        assert_eq!(total.footprint.logical_bytes, 347);
        assert!(!total.cancelled && !total.footprint.partial);
    }

    #[test]
    fn excluded_folders_are_listed_but_never_measured() {
        let (_temp, root) = fixture();
        write(&root, "kept/inner/file", 10);
        write(&root, "kept/private/file", 100);
        write(&root, "secret/deep/file", 1000);
        let exclusions = [root.join("secret"), root.join("kept/private")];

        let listing = list(&root, &exclusions).unwrap();
        let (measured, total) = sizes(&listing, &exclusions, &CancellationToken::default());
        let inside = list(&root.join("secret"), &exclusions).unwrap();

        assert_eq!(
            find(&listing, "secret").unmeasured,
            Some(UnmeasuredReason::Excluded)
        );
        assert_eq!(measured, [("kept".to_owned(), 10)]);
        assert_eq!(total.footprint.logical_bytes, 10);
        assert_eq!(
            find(&inside, "deep").unmeasured,
            Some(UnmeasuredReason::Excluded)
        );
    }

    #[test]
    fn cancelling_stops_without_reporting_unfinished_sizes() {
        let (_temp, root) = fixture();
        for index in 0..20 {
            write(&root, &format!("folder-{index}/file"), 10);
        }
        let listing = list(&root, &[]).unwrap();

        let cancelled = CancellationToken::new();
        cancelled.cancel();
        let (measured, total) = sizes(&listing, &[], &cancelled);
        assert!(measured.is_empty());
        assert!(total.cancelled);

        // Every worker finishes at most the folder it already started.
        let token = CancellationToken::new();
        let reported = Mutex::new(0);
        rayon::ThreadPoolBuilder::new()
            .num_threads(1)
            .build()
            .unwrap()
            .install(|| {
                measure(&listing, &[], &token, &|_| {
                    *reported.lock().unwrap() += 1;
                    token.cancel();
                })
            });
        assert_eq!(*reported.lock().unwrap(), 1);
    }

    #[test]
    fn saved_workspaces_are_listed_themselves_and_nested_ones_count_once() {
        let (_temp, root) = fixture();
        write(&root, "code/app/file", 10);
        write(&root, "code/file", 5);
        let roots = [
            root.join("code"),
            root.join("code/app"),
            root.join("missing"),
        ];

        let listing = list_roots(&roots, &[]);
        let (measured, total) = sizes(&listing, &[], &CancellationToken::default());

        assert_eq!(listing.path, None);
        assert_eq!(
            find(&listing, "missing").unmeasured,
            Some(UnmeasuredReason::Unavailable)
        );
        assert_eq!(measured, [("app".to_owned(), 10), ("code".to_owned(), 15)]);
        assert_eq!(total.footprint.logical_bytes, 15);
    }

    #[cfg(unix)]
    #[test]
    fn links_are_listed_without_being_followed_and_hard_links_count_once() {
        let (_temp, root) = fixture();
        write(&root, "real/file", 100);
        std::os::unix::fs::symlink(root.join("real"), root.join("link")).unwrap();
        fs::hard_link(root.join("real/file"), root.join("again")).unwrap();

        let listing = list(&root, &[]).unwrap();
        let (measured, total) = sizes(&listing, &[], &CancellationToken::default());

        let link = find(&listing, "link");
        assert_eq!(link.kind, FolderEntryKind::SymbolicLink);
        assert_eq!(link.unmeasured, Some(UnmeasuredReason::NoContent));
        assert_eq!(link.size_bytes, None);
        assert_eq!(measured, [("real".to_owned(), 100)]);
        assert_eq!(total.footprint.logical_bytes, 100);
        assert!(list(&root.join("link"), &[]).is_err());
    }
}
