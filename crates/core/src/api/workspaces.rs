//! Saved workspaces and explicit, cancellable scans across them.

use std::{
    path::Path,
    time::{SystemTime, UNIX_EPOCH},
};

pub use crate::workspaces::PreferenceChange;
use crate::{
    error::DustResult,
    models::{
        AnalysisResult, Ecosystem, LastScan, Preferences, ScanProgress, ScanResult, ScannedRoot,
        WorkspaceScan, WorkspaceScanRequest,
    },
    operation::CancellationToken,
    workspace_scan, workspaces,
};

pub fn load() -> DustResult<Preferences> {
    workspaces::load()
}

/// Applies one change and returns the saved result.
pub fn apply(change: PreferenceChange) -> DustResult<Preferences> {
    workspaces::apply(change)
}

/// Remembers a completed scan of one root. Does nothing for a folder that is
/// not a saved workspace.
pub fn record_scan(root: &ScannedRoot, analysis: &AnalysisResult) -> DustResult<Preferences> {
    let finished_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_millis() as u64);
    let scan = LastScan {
        finished_ms,
        artifacts: analysis.artifacts.len() as u64,
        logical_bytes: analysis.total_size_bytes,
        partial: root.scan.access_summary.is_incomplete()
            || analysis
                .artifacts
                .iter()
                .any(|artifact| artifact.footprint.partial),
    };
    workspaces::record_scan(&root.path, scan)
}

/// Scans and measures one folder without the folders the user excluded. Fails
/// when the saved exclusions cannot be read. Nothing is written.
pub fn scan_folder(
    root: &Path,
    ecosystems: &[Ecosystem],
) -> DustResult<(ScanResult, AnalysisResult)> {
    workspace_scan::scan_folder(root, ecosystems, &workspaces::load()?.exclusions)
}

/// Scans the requested roots. Nothing is written.
pub fn scan(
    request: &WorkspaceScanRequest,
    cancellation: &CancellationToken,
    on_progress: &(dyn Fn(ScanProgress) + Sync),
) -> DustResult<WorkspaceScan> {
    workspace_scan::scan(request, cancellation, on_progress)
}
