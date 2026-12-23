use std::{fs, io, path::Path};

use directories::BaseDirs;

use crate::{
    error::DustResult,
    models::{
        CleanupCandidate, CleanupFailure, CleanupFailureReason, CleanupItemOutcome,
        CleanupItemStatus, CleanupPlan, CleanupResult, DeleteMode, VolumeObservation,
    },
    scanner::detector_for,
};

use super::plan::normalize_candidates;

impl CleanupResult {
    fn record_success(&mut self, path: &Path, planned_bytes: u64, mode: DeleteMode) {
        self.deleted_paths.push(path.to_path_buf());
        let (total, status) = match mode {
            DeleteMode::Trash => (
                &mut self.trashed_size_bytes,
                CleanupItemStatus::MovedToTrash,
            ),
            DeleteMode::Permanent => (&mut self.freed_size_bytes, CleanupItemStatus::Removed),
        };
        *total = total.saturating_add(planned_bytes);
        self.items.push(CleanupItemOutcome {
            path: path.to_path_buf(),
            status,
            planned_bytes,
            reason: None,
            trash_path: None,
        });
    }

    fn record_failure(&mut self, path: &Path, planned_bytes: u64, reason: CleanupFailureReason) {
        self.items.push(CleanupItemOutcome {
            path: path.to_path_buf(),
            status: match reason {
                CleanupFailureReason::NotFound => CleanupItemStatus::Missing,
                CleanupFailureReason::UnsafePath | CleanupFailureReason::SymbolicLink => {
                    CleanupItemStatus::Blocked
                }
                CleanupFailureReason::PermissionDenied | CleanupFailureReason::Other(_) => {
                    CleanupItemStatus::Failed
                }
            },
            planned_bytes,
            reason: Some(reason.to_string()),
            trash_path: None,
        });
        self.failed_paths.push(CleanupFailure {
            path: path.to_path_buf(),
            reason,
        });
    }
}

/// Available capacity of every distinct volume holding a set of paths, sampled
/// through a surviving parent directory.
struct VolumeProbe(Vec<(std::path::PathBuf, u64)>);

impl VolumeProbe {
    fn before<'a>(paths: impl IntoIterator<Item = &'a Path>) -> Self {
        let mut devices = Vec::new();
        let mut volumes = Vec::new();
        for parent in paths.into_iter().filter_map(Path::parent) {
            let device = fs::metadata(parent)
                .ok()
                .and_then(|metadata| crate::fs::file_id(&metadata))
                .map(|(device, _)| device);
            if devices.contains(&device) {
                continue;
            }
            if let Ok(available) = fs2::available_space(parent) {
                devices.push(device);
                volumes.push((parent.to_path_buf(), available));
            }
        }
        Self(volumes)
    }

    fn after(self) -> Vec<VolumeObservation> {
        self.0
            .into_iter()
            .filter_map(|(path, available_before_bytes)| {
                Some(VolumeObservation {
                    available_after_bytes: fs2::available_space(&path).ok()?,
                    path,
                    available_before_bytes,
                })
            })
            .collect()
    }
}

/// Processes all paths in a cleanup plan and reports what happened to each.
pub fn execute_cleanup(plan: &CleanupPlan, mode: DeleteMode) -> DustResult<CleanupResult> {
    let mut result = CleanupResult::default();
    let probe = VolumeProbe::before(plan.candidates.iter().map(|item| item.path.as_path()));

    let mut candidates = Vec::with_capacity(plan.candidates.len());
    for candidate in &plan.candidates {
        if let Err(reason) = validate_candidate(candidate) {
            result.record_failure(&candidate.path, candidate.size_bytes, reason);
        } else {
            candidates.push(candidate.clone());
        }
    }

    normalize_candidates(&mut candidates);

    for candidate in &candidates {
        if let Err(reason) = validate_candidate(candidate) {
            result.record_failure(&candidate.path, candidate.size_bytes, reason);
            continue;
        }

        match delete_path(&candidate.path, mode) {
            Ok(()) => result.record_success(&candidate.path, candidate.size_bytes, mode),
            Err(error) => {
                result.record_failure(
                    &candidate.path,
                    candidate.size_bytes,
                    failure_reason(&error),
                );
            }
        }
    }

    result.volumes = probe.after();
    Ok(result)
}

fn delete_path(path: &Path, mode: DeleteMode) -> io::Result<()> {
    match mode {
        DeleteMode::Trash => move_to_trash(path),
        DeleteMode::Permanent => permanently_delete(path),
    }
}

fn permanently_delete(path: &Path) -> io::Result<()> {
    let metadata = fs::symlink_metadata(path)?;

    if metadata.file_type().is_symlink() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "refusing to delete a symbolic link",
        ));
    }

    if !metadata.is_dir() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "refusing to delete a non-directory artifact",
        ));
    }

    fs::remove_dir_all(path)
}

fn move_to_trash(path: &Path) -> io::Result<()> {
    trash::delete(path).map_err(|error| io::Error::other(error.to_string()))?;

    if path.exists() {
        return Err(io::Error::other(
            "trash operation completed but the artifact is still present",
        ));
    }

    Ok(())
}

fn failure_reason(error: &io::Error) -> CleanupFailureReason {
    match error.kind() {
        io::ErrorKind::PermissionDenied => CleanupFailureReason::PermissionDenied,
        io::ErrorKind::NotFound => CleanupFailureReason::NotFound,
        _ => CleanupFailureReason::Other(error.to_string()),
    }
}

fn validate_candidate(candidate: &CleanupCandidate) -> Result<(), CleanupFailureReason> {
    let metadata = fs::symlink_metadata(&candidate.path).map_err(|e| failure_reason(&e))?;
    if metadata.file_type().is_symlink() {
        return Err(CleanupFailureReason::SymbolicLink);
    }

    if !metadata.is_dir() {
        return Err(CleanupFailureReason::UnsafePath);
    }

    if !is_safe_cleanup_candidate(candidate) {
        return Err(CleanupFailureReason::UnsafePath);
    }

    Ok(())
}

fn is_safe_cleanup_candidate(candidate: &CleanupCandidate) -> bool {
    let Some(name) = candidate.path.file_name().and_then(|n| n.to_str()) else {
        return false;
    };

    let Some(detector) = detector_for(candidate.ecosystem) else {
        return false;
    };

    if !detector.artifact_paths().contains(&name) {
        return false;
    }

    let Ok(canonical_path) = fs::canonicalize(&candidate.path) else {
        return false;
    };

    // Never remove a directory directly below a filesystem root, the current
    // working directory, or the user's home directory. The plan does not carry
    // a project root, so these checks provide a conservative final boundary at
    // execution time.
    !is_protected_path(&canonical_path)
}

pub(crate) fn is_protected_path(path: &Path) -> bool {
    path.parent()
        .map(|parent| parent.parent().is_none())
        .unwrap_or(true)
        || std::env::current_dir()
            .map(|current_dir| path == current_dir)
            .unwrap_or(false)
        || BaseDirs::new()
            .map(|base_dirs| path == base_dirs.home_dir())
            .unwrap_or(false)
}

/// Executes validated directory roots for a Core-owned cleanup provider.
/// Provider ownership is checked both before path normalization and again
/// immediately before deletion; the shared protected-path and symlink rules
/// remain in force for every cleanup surface.
pub(crate) fn execute_directory_paths<F>(
    paths: &[(std::path::PathBuf, u64)],
    mode: DeleteMode,
    is_provider_path: F,
) -> CleanupResult
where
    F: Fn(&Path) -> bool,
{
    execute_directory_paths_with(paths, mode, is_provider_path, delete_path)
}

fn execute_directory_paths_with<F, D>(
    paths: &[(std::path::PathBuf, u64)],
    mode: DeleteMode,
    is_provider_path: F,
    delete: D,
) -> CleanupResult
where
    F: Fn(&Path) -> bool,
    D: Fn(&Path, DeleteMode) -> io::Result<()>,
{
    let mut result = CleanupResult::default();
    let probe = VolumeProbe::before(paths.iter().map(|(path, _)| path.as_path()));
    let mut candidates = Vec::with_capacity(paths.len());

    for (path, size_bytes) in paths {
        if let Err(reason) = validate_provider_path(path, &is_provider_path) {
            result.record_failure(path, *size_bytes, reason);
        } else {
            candidates.push((path.clone(), *size_bytes));
        }
    }

    candidates.sort_by_key(|(path, _)| path.components().count());
    let mut roots = Vec::<std::path::PathBuf>::with_capacity(candidates.len());
    candidates.retain(|(path, _)| {
        let covered = roots
            .iter()
            .any(|root| crate::models::path_contains(root, path));
        if !covered {
            roots.push(path.clone());
        }
        !covered
    });

    for (path, size_bytes) in candidates {
        if let Err(reason) = validate_provider_path(&path, &is_provider_path) {
            result.record_failure(&path, size_bytes, reason);
            continue;
        }

        match delete(&path, mode) {
            Ok(()) => result.record_success(&path, size_bytes, mode),
            Err(error) => result.record_failure(&path, size_bytes, failure_reason(&error)),
        }
    }

    result.volumes = probe.after();
    result
}

fn validate_provider_path<F>(path: &Path, is_provider_path: &F) -> Result<(), CleanupFailureReason>
where
    F: Fn(&Path) -> bool,
{
    let metadata = fs::symlink_metadata(path).map_err(|error| failure_reason(&error))?;
    if metadata.file_type().is_symlink() {
        return Err(CleanupFailureReason::SymbolicLink);
    }
    if !metadata.is_dir() {
        return Err(CleanupFailureReason::UnsafePath);
    }

    let canonical_path = fs::canonicalize(path).map_err(|_| CleanupFailureReason::UnsafePath)?;
    if is_protected_path(&canonical_path) || !is_provider_path(path) {
        return Err(CleanupFailureReason::UnsafePath);
    }

    Ok(())
}

#[cfg(test)]
mod provider_cleanup_tests {
    use std::{cell::Cell, io};

    use tempfile::TempDir;

    use super::*;

    #[test]
    fn trash_failure_is_reported_without_a_permanent_delete_retry() {
        let temp = TempDir::new().unwrap();
        let cache = temp.path().join("registry");
        fs::create_dir(&cache).unwrap();
        fs::write(cache.join("entry"), b"keep me").unwrap();
        let attempts = Cell::new(0);

        let result = execute_directory_paths_with(
            &[(cache.clone(), 7)],
            DeleteMode::Trash,
            |_| true,
            |_, mode| {
                attempts.set(attempts.get() + 1);
                assert_eq!(mode, DeleteMode::Trash);
                Err(io::Error::other("Trash is unavailable"))
            },
        );

        assert_eq!(attempts.get(), 1);
        assert!(cache.exists());
        assert!(result.deleted_paths.is_empty());
        assert_eq!(result.failed_paths.len(), 1);
    }

    #[test]
    fn trash_mode_moves_a_disposable_cache_to_the_trash_backend() {
        let temp = TempDir::new().unwrap();
        let cache = temp.path().join("registry");
        let trash_bin = temp.path().join("fake-trash");
        let trashed_cache = trash_bin.join("registry");
        fs::create_dir_all(&cache).unwrap();
        fs::create_dir_all(&trash_bin).unwrap();
        fs::write(cache.join("entry"), b"fixture contents").unwrap();

        let result = execute_directory_paths_with(
            &[(cache.clone(), 16)],
            DeleteMode::Trash,
            |_| true,
            |path, mode| {
                assert_eq!(mode, DeleteMode::Trash);
                fs::rename(path, &trashed_cache)
            },
        );

        assert!(!cache.exists());
        assert_eq!(
            fs::read(trashed_cache.join("entry")).unwrap(),
            b"fixture contents"
        );
        assert_eq!(result.deleted_paths, vec![cache]);
        assert!(result.failed_paths.is_empty());
        assert_eq!(result.trashed_size_bytes, 16);
        assert_eq!(result.freed_size_bytes, 0);
        assert_eq!(result.items[0].status, CleanupItemStatus::MovedToTrash);
        assert_eq!(result.volumes.len(), 1);
    }

    #[test]
    fn permanent_removal_reports_removed_bytes_and_no_trashed_bytes() {
        let temp = TempDir::new().unwrap();
        let cache = temp.path().join("registry");
        fs::create_dir(&cache).unwrap();

        let result = execute_directory_paths(
            &[(cache, 7), (temp.path().join("missing"), 9)],
            DeleteMode::Permanent,
            |_| true,
        );

        assert_eq!(result.freed_size_bytes, 7);
        assert_eq!(result.trashed_size_bytes, 0);
        let statuses: Vec<_> = result.items.iter().map(|item| item.status).collect();
        assert_eq!(
            statuses,
            [CleanupItemStatus::Missing, CleanupItemStatus::Removed]
        );
    }
}
