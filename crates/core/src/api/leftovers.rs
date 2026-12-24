//! Search for what applications left behind, with a verdict about each item.

use crate::{error::DustResult, leftovers, models::LeftoverReview, operation::CancellationToken};

/// Lists items that no installed application claims, decides for each whether
/// it can be removed, and offers them for review. Nothing is started, changed,
/// or sent anywhere.
pub fn review(cancellation: &CancellationToken) -> DustResult<LeftoverReview> {
    leftovers::review(cancellation)
}
