//! Facts about one project, gathered by the checks that DustFril already has.

use std::path::{Path, PathBuf};

use crate::{error::DustResult, models::ProjectReport, operation::CancellationToken, project};

/// Measures one project and checks its lockfiles and lifecycle scripts. Uses no
/// network and changes nothing.
pub fn inspect(
    root: &Path,
    exclusions: &[PathBuf],
    cancellation: &CancellationToken,
) -> DustResult<ProjectReport> {
    project::inspect(root, exclusions, cancellation)
}
