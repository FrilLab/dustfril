//! Read-only browsing of one folder. Nothing listed here is a cleanup
//! candidate.

use std::path::{Path, PathBuf};

use crate::{
    error::DustResult,
    folder,
    models::{FolderListing, FolderMeasurement, FolderSearch, FolderSearchQuery, FolderTotal},
    operation::CancellationToken,
};

/// Lists the direct children of a folder without measuring any of them.
pub fn list(path: &Path, exclusions: &[PathBuf]) -> DustResult<FolderListing> {
    folder::list(path, exclusions)
}

/// Lists saved workspaces next to each other.
pub fn list_roots(roots: &[PathBuf], exclusions: &[PathBuf]) -> FolderListing {
    folder::list_roots(roots, exclusions)
}

/// Measures the listed folders and reports each one when it is finished.
pub fn measure(
    listing: &FolderListing,
    exclusions: &[PathBuf],
    cancellation: &CancellationToken,
    on_measured: &(dyn Fn(FolderMeasurement) + Sync),
) -> FolderTotal {
    folder::measure(listing, exclusions, cancellation, on_measured)
}

/// Looks for a name or a text in everything below a folder.
pub fn search(
    path: &Path,
    query: &FolderSearchQuery,
    exclusions: &[PathBuf],
    cancellation: &CancellationToken,
) -> DustResult<FolderSearch> {
    folder::search(path, query, exclusions, cancellation)
}
