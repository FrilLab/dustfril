//! Read-only search for what applications left behind.

use crate::{error::DustResult, leftovers, models::LeftoverReport, operation::CancellationToken};

/// Lists items that no installed application claims, with what this Mac knows
/// about them. Nothing is started, changed, or sent anywhere.
pub fn find(cancellation: &CancellationToken) -> DustResult<LeftoverReport> {
    leftovers::find(cancellation)
}
