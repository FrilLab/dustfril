//! Read-only inventories. None of them has a command that removes something.

use std::path::PathBuf;

use dustfril_core::{
    api,
    models::{CacheScanProgress, CacheScanRequest, DockerReport, OldFiles, ToolStores},
};
use tauri::ipc::Channel;

use crate::{cleanup::blocking, operations::Operation};

#[tauri::command]
pub(crate) async fn inspect_docker(
    context: Option<String>,
    operation_id: String,
) -> Result<DockerReport, String> {
    blocking(move || {
        let operation = Operation::start(operation_id);
        api::inventory::docker(context.as_deref(), &operation.cancellation)
            .map_err(|error| error.to_string())
    })
    .await
}

#[tauri::command]
pub(crate) async fn list_tool_stores(operation_id: String) -> Result<ToolStores, String> {
    blocking(move || {
        let operation = Operation::start(operation_id);
        api::inventory::tool_stores(&operation.cancellation).map_err(|error| error.to_string())
    })
    .await
}

#[tauri::command]
pub(crate) async fn list_old_files(
    folders: Vec<PathBuf>,
    operation_id: String,
    on_progress: Channel<CacheScanProgress>,
) -> Result<OldFiles, String> {
    blocking(move || {
        let operation = Operation::start(operation_id);
        let request = CacheScanRequest {
            workspaces: folders,
            exclusions: api::workspaces::load()
                .map_err(|error| error.to_string())?
                .exclusions,
            ..CacheScanRequest::default()
        };
        Ok(api::inventory::old_files(
            &request,
            &operation.cancellation,
            &|progress| {
                let _ = on_progress.send(progress);
            },
        ))
    })
    .await
}
