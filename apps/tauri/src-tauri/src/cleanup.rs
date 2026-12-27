//! Reviewed cleanup commands. The frontend sends opaque identities only.

use std::path::PathBuf;

use dustfril_core::{
    api,
    models::{
        CacheScanProgress, CacheScanRequest, CleanupSummary, GoalSelection, LeftoverReview, Review,
        ReviewPlan, ScanScope,
    },
};
use serde::Serialize;
use tauri::ipc::Channel;

use crate::{
    contract::{cleanup_result_to_dto, CleanupResultResponse, DeleteModeDto},
    operations::Operation,
};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CleanupProgressDto {
    completed: usize,
    total: usize,
}

pub(crate) async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tokio::task::spawn_blocking(work)
        .await
        .map_err(|error| error.to_string())?
}

/// Finds developer caches and offers them for review.
#[tauri::command]
pub(crate) async fn review_developer_caches(
    workspaces: Vec<PathBuf>,
    scope: ScanScope,
    operation_id: String,
    on_progress: Channel<CacheScanProgress>,
) -> Result<Review, String> {
    blocking(move || {
        let operation = Operation::start(operation_id);
        let request = CacheScanRequest {
            workspaces,
            exclusions: api::workspaces::load()
                .map_err(|error| error.to_string())?
                .exclusions,
            scope,
        };
        api::review::review_developer_caches(&request, &operation.cancellation, &|progress| {
            let _ = on_progress.send(progress);
        })
        .map_err(|error| error.to_string())
    })
    .await
}

/// Resolves what belongs to the item the user picked.
#[tauri::command]
pub(crate) async fn review_related(path: PathBuf, operation_id: String) -> Result<Review, String> {
    blocking(move || {
        let operation = Operation::start(operation_id);
        let exclusions = api::workspaces::load()
            .map_err(|error| error.to_string())?
            .exclusions;
        api::review::review_related(&path, &exclusions, &operation.cancellation)
            .map_err(|error| error.to_string())
    })
    .await
}

/// Finds what removed applications left behind and decides what can go.
#[tauri::command]
pub(crate) async fn review_leftovers(
    operation_id: String,
    on_progress: Channel<CacheScanProgress>,
) -> Result<LeftoverReview, String> {
    blocking(move || {
        let operation = Operation::start(operation_id);
        api::leftovers::review(&operation.cancellation, &|progress| {
            let _ = on_progress.send(progress);
        })
        .map_err(|error| error.to_string())
    })
    .await
}

/// Brings a review up to date after a cleanup or a restore. Only what changed
/// is read again. `None` means that the review is still valid as it is.
#[tauri::command]
pub(crate) async fn continue_review(
    review_id: String,
    operation_id: String,
) -> Result<Option<Review>, String> {
    blocking(move || {
        let operation = Operation::start(operation_id);
        api::review::bring_up_to_date(&review_id, &operation.cancellation)
            .map_err(|error| error.to_string())
    })
    .await
}

/// Suggests items that together free the requested space.
#[tauri::command]
pub(crate) async fn suggest_for_goal(
    review_id: String,
    goal_bytes: u64,
) -> Result<GoalSelection, String> {
    blocking(move || {
        api::review::suggest_for_goal(&review_id, goal_bytes).map_err(|error| error.to_string())
    })
    .await
}

/// Groups what the finished checks found by whether it can go.
#[tauri::command]
pub(crate) async fn summarize_cleanup(review_ids: Vec<String>) -> Result<CleanupSummary, String> {
    blocking(move || api::review::summarize(&review_ids).map_err(|error| error.to_string())).await
}

/// Builds the exact plan for a selection without changing anything.
#[tauri::command]
pub(crate) async fn prepare_cleanup(
    review_id: String,
    candidate_ids: Vec<String>,
    mode: DeleteModeDto,
) -> Result<ReviewPlan, String> {
    blocking(move || {
        api::review::prepare(&review_id, &candidate_ids, mode.into())
            .map_err(|error| error.to_string())
    })
    .await
}

/// Executes a prepared plan once.
#[tauri::command]
pub(crate) async fn execute_cleanup(
    token: String,
    acknowledged: bool,
    operation_id: String,
    on_progress: Channel<CleanupProgressDto>,
) -> Result<CleanupResultResponse, String> {
    blocking(move || {
        let operation = Operation::start(operation_id);
        let execution =
            api::review::execute(&token, acknowledged, &operation.cancellation, &|progress| {
                // A closed window must not stop or fail the cleanup.
                let _ = on_progress.send(CleanupProgressDto {
                    completed: progress.completed,
                    total: progress.total,
                });
            })
            .map_err(|error| error.to_string())?;
        Ok(cleanup_result_to_dto(execution))
    })
    .await
}
