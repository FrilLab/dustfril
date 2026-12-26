//! Opt-in lookup of known vulnerabilities at OSV.dev.

use dustfril_core::{
    api,
    models::{
        VulnerabilityLookupConsent, VulnerabilityLookupPreview, VulnerabilityReport,
        VulnerabilityScanProgress,
    },
};
use tauri::ipc::Channel;

use crate::{cleanup::blocking, contract::RunOptions, operations::Operation, paths::resolve_root};

/// Lists what a lookup would send and what it would leave out. It uses no
/// network.
#[tauri::command]
pub(crate) async fn preview_vulnerability_lookup(
    options: RunOptions,
    operation_id: String,
) -> Result<VulnerabilityLookupPreview, String> {
    let root = resolve_root(options.root)?;
    let ecosystems: Vec<_> = options.ecosystems.into_iter().map(Into::into).collect();
    blocking(move || {
        let operation = Operation::start(operation_id);
        let exclusions = api::workspaces::load()
            .map_err(|error| error.to_string())?
            .exclusions;
        api::vulnerability::preview(&root, &ecosystems, &exclusions, &operation.cancellation)
            .map_err(|error| error.to_string())
    })
    .await
}

/// The only command that uses the network. It runs after the user has seen the
/// list and agreed to it, and sends nothing but package ecosystems, names, and
/// versions. Like the workflow scan, it leaves no activity record.
#[tauri::command]
pub(crate) async fn scan_vulnerabilities(
    options: RunOptions,
    consent: VulnerabilityLookupConsent,
    operation_id: String,
    on_progress: Channel<VulnerabilityScanProgress>,
) -> Result<VulnerabilityReport, String> {
    let root = resolve_root(options.root)?;
    let ecosystems: Vec<_> = options.ecosystems.into_iter().map(Into::into).collect();
    blocking(move || {
        let operation = Operation::start(operation_id);
        let exclusions = api::workspaces::load()
            .map_err(|error| error.to_string())?
            .exclusions;
        api::vulnerability::scan_agreed(
            &root,
            &ecosystems,
            &exclusions,
            &consent,
            &operation.cancellation,
            &|progress| {
                let _ = on_progress.send(progress);
            },
        )
        .map_err(|error| error.to_string())
    })
    .await
}
