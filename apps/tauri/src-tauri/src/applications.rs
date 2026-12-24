//! Lists installed applications to pick from. Nothing is started or changed.

use dustfril_core::{
    api,
    models::{ApplicationSize, InstalledApplications},
};
use tauri::ipc::Channel;

use crate::{cleanup::blocking, operations::Operation};

#[tauri::command]
pub(crate) async fn list_installed_applications() -> Result<InstalledApplications, String> {
    blocking(|| api::applications::installed().map_err(|error| error.to_string())).await
}

/// Measures the listed applications and sends each size as it is known.
#[tauri::command]
pub(crate) async fn measure_installed_applications(
    operation_id: String,
    on_size: Channel<ApplicationSize>,
) -> Result<(), String> {
    blocking(move || {
        let operation = Operation::start(operation_id);
        api::applications::measure_installed(&operation.cancellation, &|size| {
            let _ = on_size.send(size);
        })
        .map_err(|error| error.to_string())
    })
    .await
}
