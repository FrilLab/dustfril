//! Saved workspaces, volume capacity, and explicit scans.

use std::{
    path::{Path, PathBuf},
    sync::Mutex,
};

use dustfril_core::{
    api::{self, workspaces::PreferenceChange},
    models::{
        AnalysisResult, Ecosystem, MountedVolume, Preferences, ScanPhase, ScanProgress,
        SkippedRoot, WorkspaceScan, WorkspaceScanRequest,
    },
};
use serde::Serialize;
use tauri::ipc::Channel;

use crate::{
    contract::{
        artifact_analysis_to_dto, recommendation_policy, storage_summary_to_dto, AnalysisResponse,
        ArtifactAnalysisDto, RunOptions, StorageSummaryDto, WorkspaceAnalysisResponse,
    },
    format_history_warning, history,
    operations::Operation,
    paths::resolve_root,
    record_artifact_snapshot_if_enabled,
};

/// How much of the requested scope a result covers.
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ScanCoverageDto {
    pub(crate) roots: Vec<PathBuf>,
    pub(crate) skipped: Vec<SkippedRoot>,
    pub(crate) partial: bool,
    pub(crate) cancelled: bool,
    pub(crate) elapsed_ms: u64,
}

/// Coalesced progress with the artifacts measured since the last update.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ScanProgressDto {
    phase: ScanPhase,
    directories: u64,
    artifacts_found: u64,
    artifacts_measured: u64,
    measured_bytes: u64,
    current: String,
    elapsed_ms: u64,
    measured: Vec<ArtifactAnalysisDto>,
}

impl From<ScanProgress> for ScanProgressDto {
    fn from(progress: ScanProgress) -> Self {
        Self {
            phase: progress.phase,
            directories: progress.directories,
            artifacts_found: progress.artifacts_found,
            artifacts_measured: progress.artifacts_measured,
            measured_bytes: progress.measured_bytes,
            current: progress.current,
            elapsed_ms: progress.elapsed_ms,
            measured: progress
                .measured
                .iter()
                .map(artifact_analysis_to_dto)
                .collect(),
        }
    }
}

#[tauri::command]
pub(crate) async fn load_preferences() -> Result<Preferences, String> {
    tokio::task::spawn_blocking(api::workspaces::load)
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) async fn change_preferences(change: PreferenceChange) -> Result<Preferences, String> {
    tokio::task::spawn_blocking(move || api::workspaces::apply(change))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())
}

/// Reads only filesystem capacity. Nothing is scanned.
#[tauri::command]
pub(crate) async fn load_volumes(paths: Vec<PathBuf>) -> Result<Vec<MountedVolume>, String> {
    tokio::task::spawn_blocking(move || api::storage::volumes(&paths))
        .await
        .map_err(|error| error.to_string())
}

/// Scans the requested roots once and derives the analysis, cleanup review,
/// storage summary, and snapshots from that single pass.
#[tauri::command]
pub(crate) async fn analyze_workspace(
    options: RunOptions,
    operation_id: String,
    on_progress: Channel<ScanProgressDto>,
) -> Result<WorkspaceAnalysisResponse, String> {
    let policy = options.recommendation_policy()?;
    let roots = match options.roots {
        // Unavailable roots are reported by the scan instead of failing it.
        Some(roots) if !roots.is_empty() => roots.into_iter().map(PathBuf::from).collect(),
        _ => vec![resolve_root(options.root)?],
    };
    let record_history = options.record_history.unwrap_or(true);
    let record_snapshot = options.record_artifact_snapshot.unwrap_or(true);
    let ecosystems: Vec<Ecosystem> = options.ecosystems.into_iter().map(Into::into).collect();

    tokio::task::spawn_blocking(move || {
        let operation = Operation::start(operation_id);
        let request = WorkspaceScanRequest {
            roots,
            ecosystems,
            policy,
            exclusions: api::workspaces::load()
                .map_err(|error| error.to_string())?
                .exclusions,
        };
        let scan = api::workspaces::scan(&request, &operation.cancellation, &|progress| {
            // A closed window must not fail the scan.
            let _ = on_progress.send(progress.into());
        })
        .map_err(|error| {
            if record_history {
                for root in &request.roots {
                    if let Err(error) = history::record_scan_failure(root, &error.to_string()) {
                        eprintln!("{}", format_history_warning("scan", error));
                    }
                }
            }
            error.to_string()
        })?;
        // A cancelled scan is shown, but never becomes a comparison baseline.
        let records = if scan.cancelled {
            Records::default()
        } else {
            record(&scan, &request, record_history, record_snapshot)
        };
        response(scan, records)
    })
    .await
    .map_err(|error| error.to_string())?
}

/// The last scan with the review that was made from it.
struct LastScan {
    review_id: String,
    scan: WorkspaceScan,
}

static LAST_SCAN: Mutex<Option<LastScan>> = Mutex::new(None);

/// Recommends for another age from what the last scan measured. No project is
/// read again.
#[tauri::command]
pub(crate) async fn change_cleanup_age(
    review_id: String,
    cleanup_age_days: u64,
) -> Result<WorkspaceAnalysisResponse, String> {
    let policy = recommendation_policy(cleanup_age_days)?;
    tokio::task::spawn_blocking(move || {
        let mut scan = LAST_SCAN
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .as_ref()
            .filter(|last| last.review_id == review_id)
            .map(|last| last.scan.clone())
            .ok_or("This result is no longer available. Analyze the workspace again.")?;
        scan.analysis = api::apply_policy(&scan.analysis, policy);
        response(scan, Records::default())
    })
    .await
    .map_err(|error| error.to_string())?
}

#[derive(Default)]
struct Records {
    history_warning: Option<String>,
    snapshot: Option<crate::contract::ArtifactSnapshotResultDto>,
    snapshot_warning: Option<String>,
}

fn record(
    scan: &WorkspaceScan,
    request: &WorkspaceScanRequest,
    record_history: bool,
    record_snapshot: bool,
) -> Records {
    let mut records = Records::default();
    for root in &scan.roots {
        let analysis = scan.analysis_within(&root.path);
        let (snapshot, warning) = record_artifact_snapshot_if_enabled(
            record_snapshot,
            &root.path,
            &analysis,
            &request.ecosystems,
        );
        records.snapshot = snapshot.filter(|_| scan.roots.len() == 1);
        records.snapshot_warning = records.snapshot_warning.or(warning);
        if record_history {
            if let Err(error) =
                history::record_scan(&root.path, &root.scan, analysis.total_size_bytes)
            {
                records.history_warning = Some(format_history_warning("scan", error));
            }
        }
        if let Err(error) = api::workspaces::record_scan(root, &analysis) {
            records.history_warning = Some(format!("The last scan was not saved: {error}"));
        }
    }
    records
}

fn response(scan: WorkspaceScan, records: Records) -> Result<WorkspaceAnalysisResponse, String> {
    let scope = scan
        .roots
        .first()
        .map(|root| root.path.clone())
        .unwrap_or_default();
    let cleanup_plan = crate::cleanup_plan_response(&scope, &scan.analysis)?;
    let partial = scan.is_partial();
    *LAST_SCAN.lock().unwrap_or_else(|error| error.into_inner()) = Some(LastScan {
        review_id: cleanup_plan.review_id.clone(),
        scan: scan.clone(),
    });

    Ok(WorkspaceAnalysisResponse {
        storage_summary: storage_summary(&scope, &scan),
        analysis: AnalysisResponse {
            total_size_bytes: scan.analysis.total_size_bytes,
            history_warning: records.history_warning,
            artifacts: scan
                .analysis
                .artifacts
                .iter()
                .map(artifact_analysis_to_dto)
                .collect(),
        },
        cleanup_plan,
        artifact_snapshot: records.snapshot,
        artifact_snapshot_warning: records.snapshot_warning,
        coverage: ScanCoverageDto {
            partial,
            cancelled: scan.cancelled,
            elapsed_ms: scan.elapsed_ms,
            roots: scan.roots.into_iter().map(|root| root.path).collect(),
            skipped: scan.skipped,
        },
    })
}

/// Relates the scan to the first root's volume. Roots on other volumes are
/// left out, because their sizes are not part of that volume's used space.
fn storage_summary(scope: &Path, scan: &WorkspaceScan) -> StorageSummaryDto {
    let volume_of = |path: &Path| {
        api::storage::volumes(&[path.to_path_buf()])
            .pop()
            .map(|volume| volume.path)
    };
    let volume = volume_of(scope);
    let same_volume = scan
        .roots
        .iter()
        .filter(|root| volume_of(&root.path) == volume)
        .collect::<Vec<_>>();
    let analysis = if same_volume.len() == scan.roots.len() {
        scan.analysis.clone()
    } else {
        let mut combined = AnalysisResult::default();
        for root in &same_volume {
            let part = scan.analysis_within(&root.path);
            combined.total_size_bytes += part.total_size_bytes;
            combined.artifacts.extend(part.artifacts);
        }
        combined
    };
    let mut access = dustfril_core::models::ScanAccessSummary::new(scope);
    access.failures = same_volume
        .iter()
        .map(|root| root.scan.access_summary.failures)
        .sum();

    match api::storage::summarize_with_access_summary(scope, &analysis, Some(&access)) {
        Ok(summary) => storage_summary_to_dto(summary),
        Err(error) => StorageSummaryDto::Unavailable {
            reason: error.to_string(),
        },
    }
}
