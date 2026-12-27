mod applications;
mod checks;
mod cleanup;
mod contract;
mod dependency_storage;
mod explorer;
mod file_manager;
mod folder;
mod history;
mod inventory;
mod operations;
mod paths;
mod terminal;
mod vulnerabilities;
mod workspaces;

use std::{
    fmt::Display,
    path::{Path, PathBuf},
};

use contract::{
    artifact_path, artifact_snapshot_history_to_dto, artifact_snapshot_to_dto,
    dependency_inventory_to_dto, project_identity_to_dto, volume_storage_to_dto,
    CleanupCandidateDto, CleanupPlanResponse, DependencyBaselineAcceptOptions,
    DependencyInventoryResponse, IntegrityScanOptions, IntegrityScanResponse, RunOptions,
    SecurityScanResponse, VolumeStorageDto, WorkflowScanResponse,
};
use dustfril_core::{
    api,
    error::DustError,
    models::{AnalysisResult, DependencyReport, Ecosystem, PutBackChoice, PutBackOutcome},
};
use operations::Operation;
use paths::resolve_root;

/// Offers the analysis for review. Recommendations stay visible on every
/// candidate, but Core decides what is selected by default.
fn cleanup_plan_response(
    root: &Path,
    analysis: &AnalysisResult,
    measured: api::review::ChangeMark,
) -> Result<CleanupPlanResponse, String> {
    let review = api::review::review_measured_artifacts(root, analysis, measured)
        .map_err(|error| error.to_string())?;
    let candidates = analysis
        .artifacts
        .iter()
        .zip(review.candidates)
        .map(|(artifact, candidate)| CleanupCandidateDto {
            id: candidate.id,
            path: artifact_path(&artifact.artifact.path),
            ecosystem: artifact.artifact.ecosystem.into(),
            project: project_identity_to_dto(&artifact.artifact.project),
            size_bytes: artifact.size_bytes,
            age_days: artifact.age_days,
            recommendation: artifact.recommendation.into(),
            selected_by_default: candidate.selected_by_default,
            blocked: candidate.blocked,
            individual_only: candidate.individual_only,
            reclaimable_bytes: candidate.reclaimable_bytes,
            partial: candidate.footprint.partial,
        })
        .collect::<Vec<_>>();

    Ok(CleanupPlanResponse {
        reclaimable_size_bytes: candidates
            .iter()
            .filter(|candidate| candidate.selected_by_default)
            .map(|candidate| candidate.size_bytes)
            .fold(0, u64::saturating_add),
        candidates,
        review_id: review.id,
    })
}

fn verify_dependency_inventory_fingerprint(
    reports: &[DependencyReport],
    expected: &str,
) -> Result<String, String> {
    let actual =
        api::dependency_inventory_fingerprint(reports).map_err(|error| error.to_string())?;
    if actual != expected {
        return Err(
            "Dependency inventory changed since it was reviewed. Compare again before accepting the baseline."
                .to_owned(),
        );
    }

    Ok(actual)
}

fn format_history_warning(operation: &str, error: impl Display) -> String {
    let warning = format!("Failed to record {operation} activity history: {error}");
    eprintln!("{warning}");
    warning
}

fn record_artifact_snapshot_if_enabled(
    enabled: bool,
    root: &Path,
    analysis: &AnalysisResult,
    ecosystems: &[Ecosystem],
) -> (Option<contract::ArtifactSnapshotResultDto>, Option<String>) {
    if !enabled {
        return (None, None);
    }

    match api::artifact_snapshot::record_artifact_snapshot_with_ecosystems(
        root, analysis, ecosystems,
    ) {
        Ok(snapshot) => (Some(artifact_snapshot_to_dto(snapshot)), None),
        Err(error) => {
            let warning = format!("Failed to record artifact snapshot: {error}");
            eprintln!("{warning}");
            (None, Some(warning))
        }
    }
}

/// Reads only filesystem capacity: on launch, on demand, and after cleanup.
/// This does not scan or analyze the workspace.
#[tauri::command]
async fn refresh_storage_volume(root: String) -> Result<VolumeStorageDto, String> {
    let root = resolve_root(Some(root))?;

    tokio::task::spawn_blocking(move || {
        api::storage::volume(&root)
            .map(volume_storage_to_dto)
            .map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn load_activity_history() -> Result<Vec<history::ActivityRecordDto>, String> {
    tokio::task::spawn_blocking(|| history::load_entries().map_err(|error| error.to_string()))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn clear_activity_history() -> Result<(), String> {
    tokio::task::spawn_blocking(history::clear)
        .await
        .map_err(|error| error.to_string())?
}

/// Why the history cannot be understood, or `None` when it can.
#[tauri::command]
async fn damaged_activity_history() -> Result<Option<String>, String> {
    tokio::task::spawn_blocking(history::damage)
        .await
        .map_err(|error| error.to_string())
}

/// Moves an item of a recorded cleanup from the Trash to its old place. The
/// frontend names the record and the position, never a path. When the place is
/// occupied or its folder is gone, nothing moves until the user chooses.
#[tauri::command]
async fn put_back_from_trash(
    record_id: String,
    item: usize,
    choice: Option<PutBackChoice>,
) -> Result<PutBackOutcome, String> {
    tokio::task::spawn_blocking(move || {
        api::history::put_back_as(&record_id, item, choice.unwrap_or_default())
            .map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}

/// Opens a page in the browser. The page asks for it, so Core decides whether
/// the site is one that DustFril links to.
#[tauri::command]
fn open_web_page(url: String) -> Result<(), String> {
    let url = api::links::known_page(&url)
        .ok_or("DustFril does not open this address, because it is not on its list of sites.")?;
    open::that_detached(url).map_err(|error| error.to_string())
}

/// Shows the Trash in Finder. DustFril never empties it.
#[tauri::command]
async fn open_trash() -> Result<(), String> {
    if !cfg!(target_os = "macos") {
        return Err("Open the Trash from your desktop.".to_owned());
    }
    let home = std::env::var_os("HOME").ok_or("The home folder is unknown.")?;
    let trash = PathBuf::from(home).join(".Trash");
    trash.metadata().map_err(|error| error.to_string())?;
    open::that_detached(trash).map_err(|error| error.to_string())
}

/// Selects an item in Finder or the file manager of the desktop.
#[tauri::command]
async fn reveal_in_file_manager(path: PathBuf) -> Result<(), String> {
    tokio::task::spawn_blocking(move || file_manager::reveal(&path))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())
}

/// The application that opens a file, and whether opening could run it.
#[tauri::command]
async fn file_opener(path: PathBuf) -> Result<file_manager::FileOpener, String> {
    tokio::task::spawn_blocking(move || file_manager::opener(&path))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())
}

/// Opens a file with its application. One that could run is only shown.
#[tauri::command]
async fn open_file(path: PathBuf) -> Result<file_manager::FileOpened, String> {
    tokio::task::spawn_blocking(move || file_manager::open_file(&path))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())
}

/// Opens a terminal with a command typed at the prompt. It never runs it.
#[tauri::command]
async fn type_in_terminal(
    command: String,
    directory: Option<PathBuf>,
) -> Result<terminal::TerminalOpened, String> {
    tokio::task::spawn_blocking(move || terminal::type_command(&command, directory.as_deref()))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())
}

/// Keeps a damaged history under another name and starts a new one.
#[tauri::command]
async fn set_aside_activity_history() -> Result<PathBuf, String> {
    tokio::task::spawn_blocking(|| {
        api::history::set_aside_damaged().map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}

/// Loads retained artifact snapshot comparisons without starting a new scan.
#[tauri::command]
async fn load_artifact_snapshot_history(
    root: String,
) -> Result<contract::ArtifactSnapshotHistoryDto, String> {
    let root = resolve_root(Some(root))?;

    tokio::task::spawn_blocking(move || {
        api::artifact_snapshot::load_artifact_snapshot_history(&root)
            .map(artifact_snapshot_history_to_dto)
            .map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn load_dependency_inventory(
    options: RunOptions,
    operation_id: String,
) -> Result<DependencyInventoryResponse, String> {
    let root = resolve_root(options.root)?;
    let ecosystems: Vec<_> = options.ecosystems.into_iter().map(Into::into).collect();

    tokio::task::spawn_blocking(move || {
        let operation = Operation::start(operation_id);
        let reports =
            api::dependency_report_cancellable(&root, &ecosystems, &operation.cancellation)
                .map_err(|error| error.to_string())?;
        let inventory_fingerprint =
            api::dependency_inventory_fingerprint(&reports).map_err(|error| error.to_string())?;
        Ok(dependency_inventory_to_dto(
            &root,
            reports,
            None,
            inventory_fingerprint,
        ))
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn compare_dependency_baseline(
    options: RunOptions,
    operation_id: String,
) -> Result<DependencyInventoryResponse, String> {
    let root = resolve_root(options.root)?;
    let ecosystems: Vec<_> = options.ecosystems.into_iter().map(Into::into).collect();
    let baseline_path = api::dependency_baseline_path().map_err(|error| error.to_string())?;

    tokio::task::spawn_blocking(move || {
        let operation = Operation::start(operation_id);
        let reports =
            api::dependency_report_cancellable(&root, &ecosystems, &operation.cancellation)
                .map_err(|error| error.to_string())?;
        let diff = api::dependency_diff(&root, &reports, &baseline_path)
            .map_err(|error| error.to_string())?;
        let inventory_fingerprint =
            api::dependency_inventory_fingerprint(&reports).map_err(|error| error.to_string())?;
        Ok(dependency_inventory_to_dto(
            &root,
            reports,
            Some(diff),
            inventory_fingerprint,
        ))
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn accept_dependency_baseline(
    options: DependencyBaselineAcceptOptions,
) -> Result<DependencyInventoryResponse, String> {
    let root = resolve_root(options.root)?;
    let ecosystems: Vec<_> = options.ecosystems.into_iter().map(Into::into).collect();
    let expected_inventory_fingerprint = options.expected_inventory_fingerprint;
    let baseline_path = api::dependency_baseline_path().map_err(|error| error.to_string())?;

    tokio::task::spawn_blocking(move || {
        let reports =
            api::dependency_report(&root, &ecosystems).map_err(|error| error.to_string())?;
        let inventory_fingerprint =
            verify_dependency_inventory_fingerprint(&reports, &expected_inventory_fingerprint)?;
        api::accept_dependency_baseline(&root, &reports, &baseline_path)
            .map_err(|error| error.to_string())?;
        let diff = api::dependency_diff(&root, &reports, &baseline_path)
            .map_err(|error| error.to_string())?;
        Ok(dependency_inventory_to_dto(
            &root,
            reports,
            Some(diff),
            inventory_fingerprint,
        ))
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn security_scan(
    options: RunOptions,
    operation_id: String,
) -> Result<SecurityScanResponse, String> {
    let root = resolve_root(options.root)?;
    let ecosystems: Vec<_> = options.ecosystems.into_iter().map(Into::into).collect();

    tokio::task::spawn_blocking(move || {
        let operation = Operation::start(operation_id);
        let exclusions = api::workspaces::load()
            .map_err(|error| error.to_string())?
            .exclusions;
        let report = match api::security_scan_report_cancellable(
            &root,
            &ecosystems,
            &exclusions,
            &operation.cancellation,
        ) {
            Ok(report) => report,
            // Stopping is not a failure that belongs in the history.
            Err(error @ DustError::Cancelled) => return Err(error.to_string()),
            Err(error) => {
                if let Err(history_error) =
                    history::record_security_failure(&root, &ecosystems, &error.to_string())
                {
                    eprintln!("Failed to record security scan history: {history_error}");
                }
                return Err(error.to_string());
            }
        };

        let mut response: SecurityScanResponse = report.clone().into();
        response.history_warning = match history::record_security_scan(&root, &ecosystems, &report)
        {
            Ok(()) => None,
            Err(error) => Some(format_history_warning("security scan", error)),
        };

        Ok(response)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn integrity_scan(
    options: IntegrityScanOptions,
    operation_id: String,
) -> Result<IntegrityScanResponse, String> {
    let baseline_path = api::integrity::state_path()
        .map_err(|error| format!("Failed to determine executable-integrity state path: {error}"))?;
    let tools = options.tools();

    tokio::task::spawn_blocking(move || {
        let operation = Operation::start(operation_id);
        api::integrity::scan_cancellable(&tools, &baseline_path, &operation.cancellation)
            .map(Into::into)
            .map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}

/// Accepts one reported change as the new baseline of a tool. Core refuses
/// when the tool is no longer in the state that was shown.
#[tauri::command]
async fn accept_integrity_change(
    tool: String,
    resolved_path: PathBuf,
    sha256: String,
) -> Result<(), String> {
    tokio::task::spawn_blocking(move || {
        let baseline_path = api::integrity::state_path().map_err(|error| error.to_string())?;
        api::integrity::accept(&tool.into(), &resolved_path, &sha256, &baseline_path)
            .map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}

/// Runs the local, read-only GitHub Actions workflow security scan.
///
/// The command deliberately does not record activity history: workflow
/// security results are transient evidence for this screen, and the Core
/// report contains no operation that should be persisted by the desktop.
#[tauri::command]
async fn workflow_scan(
    options: RunOptions,
    operation_id: String,
) -> Result<WorkflowScanResponse, String> {
    let root = resolve_root(options.root)?;

    tokio::task::spawn_blocking(move || {
        let operation = Operation::start(operation_id);
        api::workflow_security_scan_repositories(
            &root,
            &checks::exclusions()?,
            &operation.cancellation,
        )
        .map(Into::into)
        .map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            paths::default_root,
            paths::resolve_workspace_path,
            paths::suggest_directories,
            dependency_storage::scan_dependency_storage,
            dependency_storage::list_analyzers,
            dependency_storage::run_analyzer,
            dependency_storage::export_report,
            inventory::inspect_docker,
            inventory::list_tool_stores,
            inventory::list_old_files,
            folder::list_folder,
            folder::measure_folder,
            folder::search_folder,
            explorer::explore_folder,
            explorer::list_explored_folder,
            explorer::search_explored,
            workspaces::analyze_workspace,
            workspaces::change_cleanup_age,
            workspaces::continue_workspace,
            workspaces::load_preferences,
            workspaces::change_preferences,
            workspaces::diagnostics,
            workspaces::load_volumes,
            workspaces::load_disk_layout,
            cleanup::suggest_for_goal,
            cleanup::summarize_cleanup,
            cleanup::prepare_cleanup,
            cleanup::execute_cleanup,
            cleanup::continue_review,
            cleanup::review_developer_caches,
            cleanup::review_related,
            cleanup::review_leftovers,
            applications::list_installed_applications,
            applications::measure_installed_applications,
            applications::open_application_website,
            operations::cancel_operation,
            refresh_storage_volume,
            load_activity_history,
            clear_activity_history,
            damaged_activity_history,
            set_aside_activity_history,
            put_back_from_trash,
            open_web_page,
            open_trash,
            reveal_in_file_manager,
            file_opener,
            open_file,
            type_in_terminal,
            load_artifact_snapshot_history,
            load_dependency_inventory,
            compare_dependency_baseline,
            accept_dependency_baseline,
            security_scan,
            vulnerabilities::preview_vulnerability_lookup,
            vulnerabilities::scan_vulnerabilities,
            integrity_scan,
            accept_integrity_change,
            workflow_scan,
            checks::check_environment,
            checks::inspect_project,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn disabled_artifact_snapshot_recording_does_not_touch_snapshot_state() {
        let (snapshot, warning) = record_artifact_snapshot_if_enabled(
            false,
            Path::new("/workspace/snapshot-refresh-test"),
            &AnalysisResult::default(),
            &[Ecosystem::Rust],
        );

        assert!(snapshot.is_none());
        assert!(warning.is_none());
    }

    #[test]
    fn dependency_acceptance_rejects_an_inventory_that_changed_after_review() {
        let original = DependencyReport::unsupported(
            Ecosystem::Node,
            PathBuf::from("/workspace/package.json"),
            "unsupported package manager",
        );
        let expected =
            api::dependency_inventory_fingerprint(std::slice::from_ref(&original)).unwrap();
        let mut changed = original;
        changed.warnings.push("changed after review".to_owned());

        assert!(
            verify_dependency_inventory_fingerprint(std::slice::from_ref(&changed), &expected,)
                .is_err()
        );
        assert_eq!(
            verify_dependency_inventory_fingerprint(std::slice::from_ref(&changed), &expected)
                .unwrap_err(),
            "Dependency inventory changed since it was reviewed. Compare again before accepting the baseline."
        );
    }

    #[test]
    fn every_page_the_interface_links_to_can_be_opened() {
        let pages: Vec<_> = include_str!("../../src/model/documentation.ts")
            .split(['\'', '`', '"'])
            .filter(|text| text.starts_with("https://"))
            .collect();
        assert!(pages.len() > 10);
        for page in pages {
            assert!(api::links::known_page(page).is_some(), "{page}");
        }
    }
}
