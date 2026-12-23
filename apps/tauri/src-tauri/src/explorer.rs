//! Read-only storage explorer commands.

use std::path::PathBuf;

use dustfril_core::{
    api,
    models::{Exploration, ExplorerEntry, ExplorerListing, ExplorerProgress, ExplorerQuery},
};
use tauri::ipc::Channel;

use crate::{cleanup::blocking, operations::Operation};

#[tauri::command]
pub(crate) async fn explore_folder(
    path: PathBuf,
    operation_id: String,
    on_progress: Channel<ExplorerProgress>,
) -> Result<Exploration, String> {
    blocking(move || {
        let operation = Operation::start(operation_id);
        let exclusions = api::workspaces::load()
            .map_err(|error| error.to_string())?
            .exclusions;
        api::explorer::explore(&path, &exclusions, &operation.cancellation, &|progress| {
            let _ = on_progress.send(progress);
        })
        .map_err(|error| error.to_string())
    })
    .await
}

#[tauri::command]
pub(crate) async fn list_explored_folder(
    id: String,
    path: PathBuf,
) -> Result<ExplorerListing, String> {
    blocking(move || api::explorer::list(&id, &path).map_err(|error| error.to_string())).await
}

#[tauri::command]
pub(crate) async fn search_explored(
    id: String,
    query: ExplorerQuery,
) -> Result<Vec<ExplorerEntry>, String> {
    blocking(move || api::explorer::search(&id, &query).map_err(|error| error.to_string())).await
}
