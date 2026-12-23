use std::path::Path;

use crate::{
    error::DustResult,
    models::{CleanupPlan, CleanupResult, DeleteMode},
    review,
};

/// Processes all paths in a cleanup plan and reports what happened to each.
///
/// Every item goes through the review engine, so identity, ownership, policy,
/// and active use are checked immediately before it is processed.
pub fn execute_cleanup(plan: &CleanupPlan, mode: DeleteMode) -> DustResult<CleanupResult> {
    let drafts = review::providers::plan_candidates(&plan.candidates);
    review::engine().clean_directly(Path::new(""), drafts, mode)
}
