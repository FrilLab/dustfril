//! Opt-in lookup of known vulnerabilities at OSV.dev.

use dustfril_core::{
    api,
    models::{VulnerabilityReport, VulnerabilityScanProgress},
};
use tauri::ipc::Channel;

use crate::{cleanup::blocking, contract::RunOptions, operations::Operation, paths::resolve_root};

/// The only command that uses the network. It runs when the user asks for it
/// and sends nothing but package ecosystems, names, and versions. Like the
/// workflow scan, it leaves no activity record.
#[tauri::command]
pub(crate) async fn scan_vulnerabilities(
    options: RunOptions,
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
        api::vulnerability::scan(
            &root,
            &ecosystems,
            &exclusions,
            &operation.cancellation,
            &|progress| {
                let _ = on_progress.send(progress);
            },
        )
        .map_err(|error| error.to_string())
    })
    .await
}
