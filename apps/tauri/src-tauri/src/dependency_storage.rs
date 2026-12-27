//! Read-only dependency storage, opt-in analyzers, and report export.

use std::path::PathBuf;

use dustfril_core::{
    api,
    models::{
        AnalyzerOption, AnalyzerReport, CacheScanProgress, CacheScanRequest, DependencyStorage,
        ScanScope,
    },
};
use tauri::{ipc::Channel, AppHandle};
use tauri_plugin_dialog::DialogExt;

use crate::{cleanup::blocking, operations::Operation};

#[tauri::command]
pub(crate) async fn scan_dependency_storage(
    workspaces: Vec<PathBuf>,
    scope: ScanScope,
    operation_id: String,
    on_progress: Channel<CacheScanProgress>,
) -> Result<DependencyStorage, String> {
    blocking(move || {
        let operation = Operation::start(operation_id);
        let request = CacheScanRequest {
            workspaces,
            exclusions: api::workspaces::load()
                .map_err(|error| error.to_string())?
                .exclusions,
            scope,
        };
        api::dependency_storage::scan(&request, &operation.cancellation, &|progress| {
            let _ = on_progress.send(progress);
        })
        .map_err(|error| error.to_string())
    })
    .await
}

/// Lists analyzers with their exact commands. Nothing is started.
#[tauri::command]
pub(crate) async fn list_analyzers(path: PathBuf) -> Result<Vec<AnalyzerOption>, String> {
    blocking(move || api::dependency_storage::analyzers(&path).map_err(|error| error.to_string()))
        .await
}

#[tauri::command]
pub(crate) async fn run_analyzer(
    token: String,
    trusted: bool,
    operation_id: String,
) -> Result<AnalyzerReport, String> {
    blocking(move || {
        let operation = Operation::start(operation_id);
        api::dependency_storage::run_analyzer(&token, trusted, &operation.cancellation)
            .map_err(|error| error.to_string())
    })
    .await
}

/// Writes a report to a file. The user picks the location in a native dialog,
/// so the page can never choose where to write.
#[tauri::command]
pub(crate) async fn export_report(
    app: AppHandle,
    file_name: String,
    report: serde_json::Value,
    include_locations: bool,
) -> Result<bool, String> {
    blocking(move || {
        let Some(file) = app
            .dialog()
            .file()
            .set_file_name(file_name)
            .add_filter("JSON", &["json"])
            .blocking_save_file()
        else {
            return Ok(false);
        };
        let path = file.into_path().map_err(|error| error.to_string())?;
        api::export::write_json(&path, &report, include_locations)
            .map_err(|error| error.to_string())?;
        Ok(true)
    })
    .await
}
