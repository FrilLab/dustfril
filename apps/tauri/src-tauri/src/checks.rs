//! Explicit, local, read-only checks of a project and of this computer.

use std::path::PathBuf;

use dustfril_core::{
    api,
    models::{EnvironmentReport, ProjectReport},
};

use crate::{cleanup::blocking, operations::Operation};

pub(crate) fn exclusions() -> Result<Vec<PathBuf>, String> {
    Ok(api::workspaces::load()
        .map_err(|error| error.to_string())?
        .exclusions)
}

#[tauri::command]
pub(crate) async fn check_environment(
    folders: Vec<PathBuf>,
    operation_id: String,
) -> Result<EnvironmentReport, String> {
    blocking(move || {
        let operation = Operation::start(operation_id);
        api::developer_environment::check(&folders, &exclusions()?, &operation.cancellation)
            .map_err(|error| error.to_string())
    })
    .await
}

#[tauri::command]
pub(crate) async fn inspect_project(
    path: PathBuf,
    operation_id: String,
) -> Result<ProjectReport, String> {
    blocking(move || {
        let operation = Operation::start(operation_id);
        api::project::inspect(&path, &exclusions()?, &operation.cancellation)
            .map_err(|error| error.to_string())
    })
    .await
}
