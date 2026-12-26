//! Reviewed cleanup: review, prepare an exact plan, then execute it once.

use std::path::{Path, PathBuf};

pub use crate::review::{ChangeMark, CleanupProgress};
use crate::{
    caches,
    error::DustResult,
    models::{
        AnalysisResult, CacheScanProgress, CacheScanRequest, CleanupSummary, DeleteMode,
        GoalSelection, Review, ReviewExecution, ReviewPlan,
    },
    operation::CancellationToken,
    related, review,
};

/// Offers every artifact of an analysis for review.
pub fn review_artifacts(root: &Path, analysis: &AnalysisResult) -> DustResult<Review> {
    review_measured_artifacts(root, analysis, mark())
}

/// Where the cleanups and restores of this program stand. Take it before a
/// measurement that [`review_measured_artifacts`] offers for review.
pub fn mark() -> ChangeMark {
    review::engine().mark()
}

/// Like [`review_artifacts`], for an analysis that was measured after `measured`.
/// A cleanup that finished in between is not taken for one it already reflects.
pub fn review_measured_artifacts(
    root: &Path,
    analysis: &AnalysisResult,
    measured: ChangeMark,
) -> DustResult<Review> {
    review::engine().register_measured(
        root,
        review::providers::artifacts(analysis),
        Vec::new(),
        measured,
    )
}

/// Locates and measures developer caches and offers them for review. Nothing
/// is started, changed, or sent anywhere.
pub fn review_developer_caches(
    request: &CacheScanRequest,
    cancellation: &CancellationToken,
    on_progress: &(dyn Fn(CacheScanProgress) + Sync),
) -> DustResult<Review> {
    caches::review(review::engine(), request, cancellation, on_progress)
}

/// Resolves what belongs to a file, project, tool cache, or application the
/// user picked. Only locations with a documented relationship are looked at.
pub fn review_related(
    target: &Path,
    exclusions: &[PathBuf],
    cancellation: &CancellationToken,
) -> DustResult<Review> {
    related::review(review::engine(), target, exclusions, cancellation)
}

/// Suggests recommended, unshared items that together free `goal_bytes`, and
/// reports what is missing when they cannot. Nothing is changed.
pub fn suggest_for_goal(review_id: &str, goal_bytes: u64) -> DustResult<GoalSelection> {
    review::engine().suggest(review_id, goal_bytes)
}

/// Groups what several reviews found by whether it can go. Nothing is changed.
pub fn summarize(review_ids: &[String]) -> DustResult<CleanupSummary> {
    review::engine().summarize(review_ids)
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

/// Brings a review up to date after a cleanup or a restore. Only what changed
/// is read again. `None` means that nothing in the review was touched, so it
/// is still valid.
pub fn bring_up_to_date(
    review_id: &str,
    cancellation: &CancellationToken,
) -> DustResult<Option<Review>> {
    review::engine().bring_up_to_date(review_id, cancellation)
}
