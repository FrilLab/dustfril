//! Read-only exploration of a folder the user chose. Nothing found here is a
//! cleanup candidate.

use std::path::{Path, PathBuf};

use crate::{
    error::DustResult,
    explorer,
    models::{Exploration, ExplorerEntry, ExplorerListing, ExplorerProgress, ExplorerQuery},
    operation::CancellationToken,
};

/// Measures a folder. The result can be queried until two newer ones exist.
pub fn explore(
    root: &Path,
    exclusions: &[PathBuf],
    cancellation: &CancellationToken,
    on_progress: &(dyn Fn(ExplorerProgress) + Sync),
) -> DustResult<Exploration> {
    explorer::explore(root, exclusions, cancellation, on_progress)
}

pub fn list(id: &str, folder: &Path) -> DustResult<ExplorerListing> {
    explorer::list(id, folder)
}

pub fn search(id: &str, query: &ExplorerQuery) -> DustResult<Vec<ExplorerEntry>> {
    explorer::search(id, query)
}
