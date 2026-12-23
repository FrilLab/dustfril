//! Read-only reports on where dependencies take up space, and opt-in runs of
//! analyzers the user installed.

use std::path::Path;

use crate::{
    dependency_storage::{self, analyzers},
    error::DustResult,
    models::{
        AnalyzerOption, AnalyzerReport, CacheScanProgress, CacheScanRequest, DependencyStorage,
    },
    operation::CancellationToken,
};

/// Measures installed packages, cached crate sources, and global packages.
pub fn scan(
    request: &CacheScanRequest,
    cancellation: &CancellationToken,
    on_progress: &(dyn Fn(CacheScanProgress) + Sync),
) -> DustResult<DependencyStorage> {
    dependency_storage::scan(request, cancellation, on_progress)
}

/// Lists analyzers for a project with the exact command each would run.
/// Nothing is started.
pub fn analyzers(root: &Path) -> DustResult<Vec<AnalyzerOption>> {
    analyzers::options(root)
}

/// Runs one listed command once. The user must have confirmed that they trust
/// the project.
pub fn run_analyzer(
    token: &str,
    trusted: bool,
    cancellation: &CancellationToken,
) -> DustResult<AnalyzerReport> {
    analyzers::run(token, trusted, cancellation)
}
