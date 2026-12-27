//! Folder browser commands. They only read, and never select anything.

use std::path::PathBuf;

use dustfril_core::{
    api,
    models::{FolderListing, FolderMeasurement, FolderSearch, FolderSearchQuery, FolderTotal},
};
use tauri::ipc::Channel;

use crate::{cleanup::blocking, operations::Operation, paths::resolve_root};

/// Lists one folder, or the saved workspaces when no folder is given.
#[tauri::command]
pub(crate) async fn list_folder(path: Option<String>) -> Result<FolderListing, String> {
    blocking(move || listing(path).map(|(listing, _)| listing)).await
}

/// Measures what `list_folder` returns for the same argument. Every folder is
/// sent as soon as its size is known.
#[tauri::command]
pub(crate) async fn measure_folder(
    path: Option<String>,
    operation_id: String,
    on_measured: Channel<FolderMeasurement>,
) -> Result<FolderTotal, String> {
    // Registered before any work is queued, so that it can be stopped at once.
    let operation = Operation::start(operation_id);
    blocking(move || {
        let (listing, exclusions) = listing(path)?;
        Ok(api::folder::measure(
            &listing,
            &exclusions,
            &operation.cancellation,
            &|measurement| {
                // A closed window must not fail the measurement.
                let _ = on_measured.send(measurement);
            },
        ))
    })
    .await
}

/// Looks for a name or a text in everything below a folder.
#[tauri::command]
pub(crate) async fn search_folder(
    path: String,
    query: FolderSearchQuery,
    operation_id: String,
) -> Result<FolderSearch, String> {
    let operation = Operation::start(operation_id);
    blocking(move || {
        let preferences = api::workspaces::load().map_err(|error| error.to_string())?;
        api::folder::search(
            &resolve_root(Some(path))?,
            &query,
            &preferences.exclusions,
            &operation.cancellation,
        )
        .map_err(|error| error.to_string())
    })
    .await
}

fn listing(path: Option<String>) -> Result<(FolderListing, Vec<PathBuf>), String> {
    let preferences = api::workspaces::load().map_err(|error| error.to_string())?;
    let listing = match path {
        Some(path) => api::folder::list(&resolve_root(Some(path))?, &preferences.exclusions)
            .map_err(|error| error.to_string())?,
        None => {
            let roots: Vec<_> = preferences
                .workspaces
                .into_iter()
                .map(|workspace| workspace.path)
                .collect();
            api::folder::list_roots(&roots, &preferences.exclusions)
        }
    };
    Ok((listing, preferences.exclusions))
}
