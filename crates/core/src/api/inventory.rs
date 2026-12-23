//! Read-only inventories. Removal is left to the owning tool or the user.

use crate::{
    caches::Environment,
    error::{DustError, DustResult},
    inventory::{docker, old_files, tool_stores},
    models::{CacheScanProgress, CacheScanRequest, DockerReport, OldFiles, ToolStores},
    operation::CancellationToken,
};

fn environment() -> DustResult<Environment> {
    Environment::current().ok_or_else(|| {
        DustError::Preferences("the home directory could not be determined".to_owned())
    })
}

/// Asks the local Docker daemon behind `context`, or behind the current
/// context, for its disk usage. Docker is never started.
pub fn docker(context: Option<&str>, cancellation: &CancellationToken) -> DustResult<DockerReport> {
    Ok(docker::report(&environment()?, context, cancellation))
}

/// Lists models and test browsers in the stores of their tools.
pub fn tool_stores(cancellation: &CancellationToken) -> DustResult<ToolStores> {
    Ok(tool_stores::report(&environment()?, cancellation))
}

/// Lists repositories, worktrees, large archives, and installers.
pub fn old_files(
    request: &CacheScanRequest,
    cancellation: &CancellationToken,
    on_progress: &(dyn Fn(CacheScanProgress) + Sync),
) -> OldFiles {
    old_files::report(request, cancellation, on_progress)
}
