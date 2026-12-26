//! Explicit, local checks of the developer environment. Nothing is started,
//! changed, or sent anywhere.

use std::path::PathBuf;

use crate::{
    caches::Environment, developer_environment, error::DustResult, models::EnvironmentReport,
    operation::CancellationToken,
};

/// Checks the repositories and files below `roots`, the folders in which
/// programs are looked for, and the usual files with sign-in data.
///
/// A finding names a place and a kind. It never repeats a secret. Whether a
/// token still works is not known, because that would need the network.
pub fn check(
    roots: &[PathBuf],
    exclusions: &[PathBuf],
    cancellation: &CancellationToken,
) -> DustResult<EnvironmentReport> {
    developer_environment::check(
        roots,
        exclusions,
        Environment::current().as_ref(),
        cancellation,
    )
}
