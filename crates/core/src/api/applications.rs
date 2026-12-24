//! Read-only list of installed applications.

use crate::{
    caches::Environment,
    error::{DustError, DustResult},
    models::{ApplicationSize, InstalledApplications},
    operation::CancellationToken,
    related::installed,
};

fn environment() -> DustResult<Environment> {
    Environment::current().ok_or_else(|| {
        DustError::Preferences("the home directory could not be determined".to_owned())
    })
}

/// Lists applications in `/Applications` and `~/Applications` from their
/// metadata. Applications from Apple are left out. Nothing is started.
pub fn installed() -> DustResult<InstalledApplications> {
    Ok(installed::list(&environment()?))
}

/// Measures the listed applications one by one until cancelled.
pub fn measure_installed(
    cancellation: &CancellationToken,
    on_size: &dyn Fn(ApplicationSize),
) -> DustResult<()> {
    installed::measure(&environment()?, cancellation, on_size);
    Ok(())
}
