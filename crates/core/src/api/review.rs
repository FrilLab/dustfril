//! Reviewed cleanup: review, prepare an exact plan, then execute it once.

use std::path::Path;

pub use crate::review::CleanupProgress;
use crate::{
    developer_cache,
    error::DustResult,
    models::{
        AnalysisResult, DeleteMode, DeveloperCacheDiscovery, Review, ReviewExecution, ReviewPlan,
    },
    operation::CancellationToken,
    review,
};

/// Offers every artifact of an analysis for review.
pub fn review_artifacts(root: &Path, analysis: &AnalysisResult) -> DustResult<Review> {
    review::engine().register(root, review::providers::artifacts(analysis), Vec::new())
}

/// Offers discovered developer caches for review.
pub fn review_developer_caches(discovery: &DeveloperCacheDiscovery) -> DustResult<Review> {
    developer_cache::review(discovery)
}

/// Builds an exact plan from reviewed identities. Nothing is changed.
pub fn prepare(review_id: &str, selected: &[String], mode: DeleteMode) -> DustResult<ReviewPlan> {
    review::engine().prepare(review_id, selected, mode)
}

/// Executes a plan once, reports progress between items, and records one
/// activity. `acknowledged` confirms the categories the plan listed.
pub fn execute(
    token: &str,
    acknowledged: bool,
    cancellation: &CancellationToken,
    progress: &dyn Fn(CleanupProgress),
) -> DustResult<ReviewExecution> {
    review::engine().execute(token, acknowledged, cancellation, progress)
}
