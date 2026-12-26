use std::{
    collections::{HashMap, HashSet},
    fs::{self, Metadata},
    hash::{DefaultHasher, Hash, Hasher},
    path::Path,
    time::SystemTime,
};

use walkdir::WalkDir;

use super::walk::MAX_OPEN_DIRECTORIES;
use crate::{models::StorageFootprint, operation::CancellationToken};

/// Maximum number of representative access failures retained for one tree.
pub const MAX_MEASUREMENT_FAILURE_SAMPLES: usize = 8;

/// Physical identity of a file: device plus inode.
pub(crate) type FileId = (u64, u64);

/// One multiply-linked file observed while measuring a tree.
#[derive(Debug, Clone, Copy)]
struct LinkedFile {
    links: u64,
    observed: u64,
    logical: u64,
    allocated: u64,
    exclusive: u64,
}

/// One-pass, no-follow measurement of a directory tree.
#[derive(Debug, Default)]
pub struct DirectoryMeasurement {
    /// Logical bytes. A physical file reachable through several hard links in
    /// this tree is counted once.
    pub size_bytes: u64,
    /// Blocks allocated on disk, or `None` where the platform cannot say.
    pub allocated_bytes: Option<u64>,
    /// Bytes the filesystem reports as private to these files, or `None` where
    /// the filesystem has no such notion. Clones and external hard links are
    /// excluded.
    pub exclusive_bytes: Option<u64>,
    /// Logical bytes of files that are also linked from outside this tree.
    pub externally_linked_bytes: u64,
    pub files: u64,
    /// Cloud placeholders skipped so that measuring never downloads content.
    pub cloud_placeholders: u64,
    /// Nested mount points that were not entered.
    pub mounts_skipped: u64,
    pub latest_modified: Option<SystemTime>,
    pub failures: u64,
    pub failure_samples: Vec<String>,
    pub cancelled: bool,
    /// Sum of one hash per entry, so that the visiting order does not matter.
    fingerprint: u64,
    linked: HashMap<FileId, LinkedFile>,
}

impl DirectoryMeasurement {
    /// Whether some content could not be included in the totals.
    pub fn is_partial(&self) -> bool {
        self.cancelled
            || self.failures > 0
            || self.cloud_placeholders > 0
            || self.mounts_skipped > 0
    }

    pub fn footprint(&self) -> StorageFootprint {
        StorageFootprint {
            logical_bytes: self.size_bytes,
            allocated_bytes: self.allocated_bytes,
            exclusive_bytes: self.exclusive_bytes,
            externally_linked_bytes: self.externally_linked_bytes,
            files: self.files,
            cloud_placeholders: self.cloud_placeholders,
            mounts_skipped: self.mounts_skipped,
            partial: self.is_partial(),
            fingerprint: self.fingerprint,
        }
    }
}

/// Combines measurements of disjoint trees, counting a physical file that is
/// linked from more than one of them once.
pub fn combined_footprint<'a>(
    measurements: impl IntoIterator<Item = &'a DirectoryMeasurement>,
) -> StorageFootprint {
    let mut total = StorageFootprint {
        allocated_bytes: Some(0),
        exclusive_bytes: Some(0),
        ..StorageFootprint::default()
    };
    let mut linked = HashMap::<FileId, LinkedFile>::new();

    for measurement in measurements {
        total = total.plus(&measurement.footprint());
        for (id, file) in &measurement.linked {
            match linked.get_mut(id) {
                None => {
                    linked.insert(*id, *file);
                }
                Some(known) => {
                    known.observed = known.observed.saturating_add(file.observed);
                    total.logical_bytes = total.logical_bytes.saturating_sub(file.logical);
                    total.allocated_bytes = total
                        .allocated_bytes
                        .map(|bytes| bytes.saturating_sub(file.allocated));
                    // Each tree treated this file as linked from outside.
                    total.externally_linked_bytes =
                        total.externally_linked_bytes.saturating_sub(file.logical);
                    if known.observed >= known.links {
                        total.externally_linked_bytes =
                            total.externally_linked_bytes.saturating_sub(known.logical);
                        total.exclusive_bytes = total
                            .exclusive_bytes
                            .map(|bytes| bytes.saturating_add(known.exclusive));
                    }
                }
            }
        }
    }

    total
}

/// Measures file bytes and modification time without retaining all paths.
/// Symbolic links are never followed or counted as file contents.
#[cfg(test)]
pub fn measure_directory(root: &Path) -> DirectoryMeasurement {
    measure_directory_with(root, &CancellationToken::default(), &HashSet::new())
}

/// Measures a tree while honouring cancellation. `excluded` names absolute
/// paths whose subtrees are left out.
pub fn measure_directory_with(
    root: &Path,
    cancellation: &CancellationToken,
    excluded: &HashSet<std::path::PathBuf>,
) -> DirectoryMeasurement {
    let mut measurement = DirectoryMeasurement {
        allocated_bytes: platform::REPORTS_ALLOCATION.then_some(0),
        exclusive_bytes: platform::reports_exclusive_bytes(root).then_some(0),
        ..DirectoryMeasurement::default()
    };
    let root_device = fs::symlink_metadata(root)
        .ok()
        .and_then(|metadata| platform::file_id(&metadata))
        .map(|(device, _)| device);

    let mut entries = WalkDir::new(root)
        .follow_links(false)
        .max_open(MAX_OPEN_DIRECTORIES)
        .into_iter();
    while let Some(entry) = entries.next() {
        if cancellation.is_cancelled() {
            measurement.cancelled = true;
            break;
        }

        let entry = match entry {
            Ok(entry) => entry,
            Err(error) => {
                record_failure(&mut measurement, root, error.path().unwrap_or(root));
                continue;
            }
        };
        let is_directory = entry.file_type().is_dir();
        if is_directory && !excluded.is_empty() && excluded.contains(entry.path()) {
            entries.skip_current_dir();
            continue;
        }

        // walkdir's own metadata lacks the flags that mark cloud content.
        let metadata = match fs::symlink_metadata(entry.path()) {
            Ok(metadata) => metadata,
            Err(_) => {
                record_failure(&mut measurement, root, entry.path());
                continue;
            }
        };

        if is_cloud_placeholder(&metadata) {
            measurement.cloud_placeholders = measurement.cloud_placeholders.saturating_add(1);
            if is_directory {
                entries.skip_current_dir();
            }
            continue;
        }
        if is_directory
            && let (Some(root_device), Some((device, _))) =
                (root_device, platform::file_id(&metadata))
            && device != root_device
        {
            measurement.mounts_skipped = measurement.mounts_skipped.saturating_add(1);
            entries.skip_current_dir();
            continue;
        }

        measurement.fingerprint =
            measurement
                .fingerprint
                .wrapping_add(entry_fingerprint(root, entry.path(), &metadata));
        if metadata.is_file() {
            record_file(&mut measurement, root, entry.path(), &metadata);
        }

        match metadata.modified() {
            Ok(modified) => {
                measurement.latest_modified = measurement.latest_modified.max(Some(modified));
            }
            Err(_) => record_failure(&mut measurement, root, entry.path()),
        }
    }

    settle_linked_files(&mut measurement);
    measurement
}

/// Identifies one entry's place, file, size, and modification time.
///
/// The change time is left out on purpose: removing another hard link to the
/// same file updates it, although this tree did not change.
fn entry_fingerprint(root: &Path, path: &Path, metadata: &Metadata) -> u64 {
    let mut hasher = DefaultHasher::new();
    path.strip_prefix(root).unwrap_or(path).hash(&mut hasher);
    platform::file_id(metadata).hash(&mut hasher);
    metadata.len().hash(&mut hasher);
    metadata.modified().ok().hash(&mut hasher);
    hasher.finish()
}

/// Private bytes of one file. A failed query is recorded like any other
/// unreadable content, so that the tree does not look measured at zero bytes.
fn exclusive_bytes(measurement: &mut DirectoryMeasurement, root: &Path, path: &Path) -> u64 {
    if measurement.exclusive_bytes.is_none() {
        return 0;
    }
    platform::exclusive_bytes(path).unwrap_or_else(|| {
        record_failure(measurement, root, path);
        0
    })
}

fn record_file(
    measurement: &mut DirectoryMeasurement,
    root: &Path,
    path: &Path,
    metadata: &Metadata,
) {
    measurement.files = measurement.files.saturating_add(1);
    let logical = metadata.len();
    let allocated = platform::allocated_bytes(metadata).unwrap_or(0);
    let links = platform::link_count(metadata);

    if links > 1
        && let Some(id) = platform::file_id(metadata)
    {
        if let Some(known) = measurement.linked.get_mut(&id) {
            known.observed = known.observed.saturating_add(1);
            return;
        }
        let exclusive = exclusive_bytes(measurement, root, path);
        measurement.linked.insert(
            id,
            LinkedFile {
                links,
                observed: 1,
                logical,
                allocated,
                exclusive,
            },
        );
    } else {
        let exclusive = exclusive_bytes(measurement, root, path);
        if let Some(total) = measurement.exclusive_bytes.as_mut() {
            *total = total.saturating_add(exclusive);
        }
    }

    measurement.size_bytes = measurement.size_bytes.saturating_add(logical);
    if let Some(total) = measurement.allocated_bytes.as_mut() {
        *total = total.saturating_add(allocated);
    }
}

/// Splits multiply-linked files into those fully contained in the tree, which
/// deleting the tree would release, and those that survive elsewhere.
fn settle_linked_files(measurement: &mut DirectoryMeasurement) {
    // Fully contained files need no further cross-tree reconciliation.
    let linked = std::mem::take(&mut measurement.linked);
    for (id, file) in linked {
        if file.observed >= file.links {
            if let Some(total) = measurement.exclusive_bytes.as_mut() {
                *total = total.saturating_add(file.exclusive);
            }
        } else {
            measurement.externally_linked_bytes = measurement
                .externally_linked_bytes
                .saturating_add(file.logical);
            measurement.linked.insert(id, file);
        }
    }
}

fn record_failure(measurement: &mut DirectoryMeasurement, root: &Path, path: &Path) {
    measurement.failures = measurement.failures.saturating_add(1);
    if measurement.failure_samples.len() < MAX_MEASUREMENT_FAILURE_SAMPLES {
        let sample = path
            .strip_prefix(root)
            .unwrap_or(path)
            .display()
            .to_string();
        measurement.failure_samples.push(sample);
    }
}

/// Whether reading this entry would download it from a cloud provider.
pub(crate) fn is_cloud_placeholder(metadata: &Metadata) -> bool {
    platform::is_dataless(metadata)
}

/// Blocks allocated for a file, where the platform reports them.
pub(crate) fn allocated_bytes(metadata: &Metadata) -> Option<u64> {
    platform::allocated_bytes(metadata)
}

/// Number of names a file has.
pub(crate) fn link_count(metadata: &Metadata) -> u64 {
    platform::link_count(metadata)
}

/// Device and inode of an entry, where the platform exposes them.
pub(crate) fn file_id(metadata: &Metadata) -> Option<FileId> {
    platform::file_id(metadata)
}

#[cfg(unix)]
mod platform {
    use std::{fs::Metadata, os::unix::fs::MetadataExt, path::Path};

    use super::FileId;

    pub const REPORTS_ALLOCATION: bool = true;

    pub fn file_id(metadata: &Metadata) -> Option<FileId> {
        Some((metadata.dev(), metadata.ino()))
    }

    pub fn link_count(metadata: &Metadata) -> u64 {
        metadata.nlink()
    }

    pub fn allocated_bytes(metadata: &Metadata) -> Option<u64> {
        // POSIX `st_blocks` is always expressed in 512-byte units.
        Some(metadata.blocks().saturating_mul(512))
    }

    #[cfg(target_os = "macos")]
    pub fn is_dataless(metadata: &Metadata) -> bool {
        const SF_DATALESS: u32 = 0x4000_0000;
        std::os::macos::fs::MetadataExt::st_flags(metadata) & SF_DATALESS != 0
    }

    #[cfg(not(target_os = "macos"))]
    pub fn is_dataless(_metadata: &Metadata) -> bool {
        false
    }

    #[cfg(target_os = "macos")]
    pub fn reports_exclusive_bytes(root: &Path) -> bool {
        use std::{ffi::CString, mem::MaybeUninit, os::unix::ffi::OsStrExt};

        let Ok(path) = CString::new(root.as_os_str().as_bytes()) else {
            return false;
        };
        let mut stats = MaybeUninit::<libc::statfs>::uninit();
        // SAFETY: `path` is NUL-terminated and `stats` is valid for writes.
        if unsafe { libc::statfs(path.as_ptr(), stats.as_mut_ptr()) } != 0 {
            return false;
        }
        // SAFETY: `statfs` returned success and initialised the structure.
        let stats = unsafe { stats.assume_init() };
        let name = stats.f_fstypename.map(|byte| byte as u8);
        name.starts_with(b"apfs\0")
    }

    #[cfg(not(target_os = "macos"))]
    pub fn reports_exclusive_bytes(_root: &Path) -> bool {
        false
    }

    /// Bytes APFS would release if only this file were removed. Blocks shared
    /// with a clone are not included.
    #[cfg(target_os = "macos")]
    pub fn exclusive_bytes(path: &Path) -> Option<u64> {
        use std::{ffi::CString, os::unix::ffi::OsStrExt};

        const FSOPT_ATTR_CMN_EXTENDED: u32 = 0x20;

        #[repr(C, packed(4))]
        struct Reply {
            length: u32,
            private_size: i64,
        }

        let path = CString::new(path.as_os_str().as_bytes()).ok()?;
        // SAFETY: `attrlist` is plain data for which all-zero is valid.
        let mut request: libc::attrlist = unsafe { std::mem::zeroed() };
        request.bitmapcount = libc::ATTR_BIT_MAP_COUNT;
        request.forkattr = libc::ATTR_CMNEXT_PRIVATESIZE;
        let mut reply = Reply {
            length: 0,
            private_size: 0,
        };
        // SAFETY: every pointer refers to live, correctly sized storage and
        // the kernel writes at most `size_of::<Reply>()` bytes.
        let status = unsafe {
            libc::getattrlist(
                path.as_ptr(),
                (&raw mut request).cast(),
                (&raw mut reply).cast(),
                size_of::<Reply>(),
                libc::FSOPT_NOFOLLOW | FSOPT_ATTR_CMN_EXTENDED,
            )
        };
        let (length, private_size) = (reply.length, reply.private_size);
        (status == 0 && length as usize == size_of::<Reply>())
            .then(|| u64::try_from(private_size).ok())
            .flatten()
    }

    #[cfg(not(target_os = "macos"))]
    pub fn exclusive_bytes(_path: &Path) -> Option<u64> {
        None
    }
}

#[cfg(not(unix))]
mod platform {
    use std::{fs::Metadata, path::Path};

    use super::FileId;

    pub const REPORTS_ALLOCATION: bool = false;

    pub fn file_id(_metadata: &Metadata) -> Option<FileId> {
        None
    }

    pub fn link_count(_metadata: &Metadata) -> u64 {
        1
    }

    pub fn allocated_bytes(_metadata: &Metadata) -> Option<u64> {
        None
    }

    /// OneDrive and similar providers mark entries whose content is recalled
    /// on access.
    pub fn is_dataless(metadata: &Metadata) -> bool {
        #[cfg(windows)]
        {
            use std::os::windows::fs::MetadataExt;
            const RECALL_ON_OPEN: u32 = 0x0004_0000;
            const RECALL_ON_DATA_ACCESS: u32 = 0x0040_0000;
            metadata.file_attributes() & (RECALL_ON_OPEN | RECALL_ON_DATA_ACCESS) != 0
        }
        #[cfg(not(windows))]
        {
            let _ = metadata;
            false
        }
    }

    pub fn reports_exclusive_bytes(_root: &Path) -> bool {
        false
    }

    pub fn exclusive_bytes(_path: &Path) -> Option<u64> {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_failed_private_size_query_leaves_the_estimate_unknown() {
        let temp = tempfile::tempdir().unwrap();
        let file = temp.path().join("file");
        fs::write(&file, vec![1; 8192]).unwrap();
        let metadata = fs::symlink_metadata(&file).unwrap();
        let mut measurement = DirectoryMeasurement {
            allocated_bytes: Some(0),
            exclusive_bytes: Some(0),
            ..DirectoryMeasurement::default()
        };

        // The query fails because the file is gone by then.
        fs::remove_file(&file).unwrap();
        record_file(&mut measurement, temp.path(), &file, &metadata);

        assert_eq!(measurement.failure_samples, ["file"]);
        assert_eq!(measurement.footprint().reclaimable_estimate(), None);
    }

    #[test]
    fn retained_read_failure_samples_are_bounded() {
        let root = Path::new("/cache/root");
        let mut measurement = DirectoryMeasurement::default();

        for index in 0..100 {
            record_failure(&mut measurement, root, &root.join(format!("entry-{index}")));
        }

        assert_eq!(measurement.failures, 100);
        assert_eq!(
            measurement.failure_samples.len(),
            MAX_MEASUREMENT_FAILURE_SAMPLES
        );
        assert_eq!(measurement.failure_samples[0], "entry-0");
        assert_eq!(measurement.failure_samples[7], "entry-7");
    }

    #[test]
    fn a_cancelled_measurement_is_partial_and_stops_immediately() {
        let root = tempfile::tempdir().unwrap();
        fs::write(root.path().join("file"), b"content").unwrap();
        let cancellation = CancellationToken::new();
        cancellation.cancel();

        let measurement = measure_directory_with(root.path(), &cancellation, &HashSet::new());

        assert!(measurement.cancelled);
        assert!(measurement.is_partial());
        assert_eq!(measurement.size_bytes, 0);
    }

    #[test]
    fn excluded_subtrees_are_left_out() {
        let root = tempfile::tempdir().unwrap();
        let keep = root.path().join("keep");
        fs::create_dir(&keep).unwrap();
        fs::write(keep.join("file"), b"12345").unwrap();
        fs::write(root.path().join("file"), b"123").unwrap();

        let measurement = measure_directory_with(
            root.path(),
            &CancellationToken::default(),
            &HashSet::from([keep]),
        );

        assert_eq!(measurement.size_bytes, 3);
    }

    #[cfg(unix)]
    mod unix {
        use std::os::unix::fs::symlink;

        use super::*;

        fn incompressible(length: usize) -> Vec<u8> {
            let mut state = 0x9e37_79b9_u32;
            (0..length)
                .map(|_| {
                    state ^= state << 13;
                    state ^= state >> 17;
                    state ^= state << 5;
                    state as u8
                })
                .collect()
        }

        #[test]
        fn internal_hard_links_are_counted_once() {
            let root = tempfile::tempdir().unwrap();
            let first = root.path().join("first");
            fs::write(&first, incompressible(64 * 1024)).unwrap();
            fs::hard_link(&first, root.path().join("second")).unwrap();

            let measurement = measure_directory(root.path());

            assert_eq!(measurement.size_bytes, 64 * 1024);
            assert_eq!(measurement.externally_linked_bytes, 0);
            assert_eq!(measurement.files, 2);
        }

        #[test]
        fn links_outside_the_tree_are_reported_as_shared() {
            let root = tempfile::tempdir().unwrap();
            let tree = root.path().join("tree");
            fs::create_dir(&tree).unwrap();
            let outside = root.path().join("store-entry");
            fs::write(&outside, incompressible(64 * 1024)).unwrap();
            fs::hard_link(&outside, tree.join("linked")).unwrap();

            let measurement = measure_directory(&tree);

            assert_eq!(measurement.size_bytes, 64 * 1024);
            assert_eq!(measurement.externally_linked_bytes, 64 * 1024);
            assert_ne!(measurement.exclusive_bytes, Some(64 * 1024));
            assert_eq!(measurement.footprint().reclaimable_estimate(), None);
        }

        #[test]
        fn a_file_linked_from_two_trees_is_counted_once_in_the_total() {
            let root = tempfile::tempdir().unwrap();
            let (left, right) = (root.path().join("left"), root.path().join("right"));
            fs::create_dir(&left).unwrap();
            fs::create_dir(&right).unwrap();
            fs::write(left.join("shared"), incompressible(32 * 1024)).unwrap();
            fs::hard_link(left.join("shared"), right.join("shared")).unwrap();
            fs::write(right.join("own"), b"own").unwrap();

            let measurements = [measure_directory(&left), measure_directory(&right)];
            let total = combined_footprint(&measurements);

            assert_eq!(measurements[0].externally_linked_bytes, 32 * 1024);
            assert_eq!(total.logical_bytes, 32 * 1024 + 3);
            assert_eq!(total.externally_linked_bytes, 0);
        }

        #[test]
        fn sparse_files_allocate_less_than_their_logical_size() {
            let root = tempfile::tempdir().unwrap();
            let file = fs::File::create(root.path().join("sparse")).unwrap();
            file.set_len(64 * 1024 * 1024).unwrap();
            drop(file);

            let measurement = measure_directory(root.path());

            assert_eq!(measurement.size_bytes, 64 * 1024 * 1024);
            assert!(measurement.allocated_bytes.unwrap() < 1024 * 1024);
        }

        #[test]
        fn symlinks_and_symlink_loops_are_not_followed() {
            let root = tempfile::tempdir().unwrap();
            let outside = tempfile::tempdir().unwrap();
            fs::write(outside.path().join("secret"), b"outside bytes").unwrap();
            symlink(outside.path(), root.path().join("escape")).unwrap();
            symlink(root.path(), root.path().join("loop")).unwrap();

            let measurement = measure_directory(root.path());

            assert_eq!(measurement.size_bytes, 0);
            assert_eq!(measurement.failures, 0);
        }

        #[cfg(target_os = "macos")]
        #[test]
        fn apfs_clones_do_not_count_as_exclusive_bytes() {
            let root = tempfile::tempdir().unwrap();
            let original = root.path().join("original");
            let mut file = fs::File::create(&original).unwrap();
            std::io::Write::write_all(&mut file, &incompressible(1024 * 1024)).unwrap();
            file.sync_all().unwrap();
            drop(file);
            let alone = measure_directory(root.path());
            // `fs::copy` uses `fclonefileat` on APFS.
            let clones = root.path().join("clones");
            fs::create_dir(&clones).unwrap();
            fs::copy(&original, clones.join("clone")).unwrap();

            let Some(alone) = alone.exclusive_bytes else {
                return; // The temporary directory is not on APFS.
            };
            let clone = measure_directory(&clones);

            assert_eq!(alone, 1024 * 1024);
            assert_eq!(clone.size_bytes, 1024 * 1024);
            assert!(clone.exclusive_bytes.unwrap() < 1024 * 1024);
        }
    }
}
