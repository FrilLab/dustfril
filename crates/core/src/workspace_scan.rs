//! Multi-root scanning that measures artifacts while it is still discovering
//! them, reports coalesced progress, and stops promptly when cancelled.

use std::{
    collections::{HashMap, HashSet},
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
    time::{Duration, Instant},
};

use crate::{
    analyzer::Analyzer,
    error::{DustError, DustResult},
    fs::{DirectoryMeasurement, WalkOptions, file_id},
    models::{
        AnalysisResult, Artifact, ArtifactAnalysis, Ecosystem, ScanAccessSummary, ScanPhase,
        ScanProgress, ScanResult, ScannedRoot, SkippedRoot, WorkspaceScan, WorkspaceScanRequest,
        normalize_artifacts,
    },
    operation::CancellationToken,
    scanner,
};

const PROGRESS_INTERVAL: Duration = Duration::from_millis(100);

type Measured = (ArtifactAnalysis, DirectoryMeasurement);

/// Scans every distinct root. A root that cannot be read is reported and does
/// not stop the others; the scan fails only when no root could be scanned.
pub(crate) fn scan(
    request: &WorkspaceScanRequest,
    cancellation: &CancellationToken,
    on_progress: &(dyn Fn(ScanProgress) + Sync),
) -> DustResult<WorkspaceScan> {
    let reporter = Reporter::new(on_progress);
    let (roots, mut skipped) = distinct_roots(&request.roots, &request.exclusions);
    let measured = Mutex::new(HashMap::<PathBuf, Measured>::new());
    let mut scanned = Vec::new();
    let mut first_error = None;

    let exclusions: Vec<HashSet<PathBuf>> = roots
        .iter()
        .map(|root| exclusions_within(root, &request.exclusions))
        .collect();
    // Measuring runs on the shared pool while this thread keeps discovering,
    // so the first sizes appear long before discovery ends.
    rayon::in_place_scope(|scope| {
        for (root, excluded) in roots.iter().zip(&exclusions) {
            if cancellation.is_cancelled() {
                break;
            }
            let options = WalkOptions {
                excluded: excluded.clone(),
                cancellation: cancellation.clone(),
                tolerant: true,
            };
            let mut result = ScanResult {
                access_summary: ScanAccessSummary::new(root),
                ..ScanResult::default()
            };
            let mut queued = HashSet::<PathBuf>::new();
            let outcome = scanner::discover(
                root,
                &request.ecosystems,
                &options,
                &mut result,
                |discovery| {
                    reporter.discovered(&discovery);
                    for artifact in discovery.artifacts {
                        // Two detectors can claim one directory, and Python
                        // caches can be found below an artifact.
                        if artifact
                            .path
                            .ancestors()
                            .any(|ancestor| queued.contains(ancestor))
                        {
                            continue;
                        }
                        queued.insert(artifact.path.clone());
                        let (artifact, reporter, measured) =
                            (artifact.clone(), &reporter, &measured);
                        scope.spawn(move |_| {
                            if let Some(outcome) =
                                measure(artifact, request, cancellation, excluded)
                            {
                                reporter.measured(&outcome.0);
                                lock(measured).insert(outcome.0.artifact.path.clone(), outcome);
                            }
                        });
                    }
                },
            );
            match outcome {
                Ok(()) | Err(DustError::Cancelled) => scanned.push(ScannedRoot {
                    path: root.clone(),
                    scan: result,
                }),
                Err(error) => {
                    skipped.push(SkippedRoot {
                        path: root.clone(),
                        reason: error.to_string(),
                        covered: false,
                    });
                    first_error.get_or_insert(error);
                }
            }
        }
        reporter.discovery_finished();
    });

    if scanned.is_empty()
        && !cancellation.is_cancelled()
        && let Some(error) = first_error
    {
        return Err(error);
    }

    let mut measured = measured
        .into_inner()
        .unwrap_or_else(|error| error.into_inner());
    // Normalisation decides which detector's identity represents a directory,
    // exactly as it does for a single scan.
    let artifacts = normalize_artifacts(
        scanned
            .iter()
            .flat_map(|root| root.scan.artifacts.iter().cloned())
            .collect(),
    );
    let analyzed = artifacts
        .into_iter()
        .filter_map(|artifact| {
            let (mut analysis, measurement) = measured.remove(&artifact.path)?;
            analysis.artifact = artifact;
            Some((analysis, measurement))
        })
        .collect();

    reporter.flush();
    Ok(WorkspaceScan {
        roots: scanned,
        skipped,
        analysis: Analyzer::combine(analyzed),
        cancelled: cancellation.is_cancelled(),
        elapsed_ms: reporter.elapsed_ms(),
        first_result_ms: reporter.first_result_ms(),
    })
}

/// Scans and measures one folder without what the user excluded. Unlike a scan
/// of saved workspaces, it fails when a folder below `root` cannot be read.
pub(crate) fn scan_folder(
    root: &Path,
    ecosystems: &[Ecosystem],
    exclusions: &[PathBuf],
) -> DustResult<(ScanResult, AnalysisResult)> {
    let canonical = fs::canonicalize(root).unwrap_or_else(|_| root.to_path_buf());
    if let Some(excluded) = exclusions.iter().find(|path| canonical.starts_with(path)) {
        return Err(DustError::Excluded(excluded.clone()));
    }
    let options = WalkOptions {
        excluded: exclusions_within(root, exclusions),
        ..WalkOptions::default()
    };
    let scan = scanner::scan_with(root, ecosystems, &options)?;
    let analysis = Analyzer::analyze_excluding(scan.clone(), &options.excluded)?;
    Ok((scan, analysis))
}

/// Measures one artifact, or returns `None` when a cancelled measurement would
/// be too small.
fn measure(
    artifact: Artifact,
    request: &WorkspaceScanRequest,
    cancellation: &CancellationToken,
    excluded: &HashSet<PathBuf>,
) -> Option<Measured> {
    if cancellation.is_cancelled() {
        return None;
    }
    let outcome = Analyzer::analyze_artifact_with(artifact, request.policy, cancellation, excluded);
    (!outcome.1.cancelled).then_some(outcome)
}

/// Canonical roots to walk for a request, with a warning for each one that is
/// left out although it is not part of another root.
pub(crate) fn scannable_roots(
    requested: &[PathBuf],
    exclusions: &[PathBuf],
    warnings: &mut Vec<String>,
) -> Vec<PathBuf> {
    let (roots, skipped) = distinct_roots(requested, exclusions);
    warnings.extend(
        skipped
            .into_iter()
            .filter(|skipped| !skipped.covered)
            .map(|skipped| {
                format!(
                    "{} was not scanned: {}",
                    skipped.path.display(),
                    skipped.reason
                )
            }),
    );
    roots
        .into_iter()
        .map(|root| fs::canonicalize(&root).unwrap_or(root))
        .collect()
}

/// Drops excluded, repeated, and nested roots, however they are spelled.
fn distinct_roots(
    requested: &[PathBuf],
    exclusions: &[PathBuf],
) -> (Vec<PathBuf>, Vec<SkippedRoot>) {
    distinct_roots_on(requested, exclusions, |path| {
        let metadata = fs::symlink_metadata(path).ok()?;
        file_id(&metadata).map(|(device, _)| device)
    })
}

fn distinct_roots_on(
    requested: &[PathBuf],
    exclusions: &[PathBuf],
    device: impl Fn(&Path) -> Option<u64>,
) -> (Vec<PathBuf>, Vec<SkippedRoot>) {
    let mut skipped = Vec::new();
    let mut resolved = Vec::<(PathBuf, PathBuf)>::new();
    for path in requested {
        match fs::canonicalize(path) {
            Ok(canonical) => match exclusions.iter().find(|kept| canonical.starts_with(kept)) {
                Some(excluded) => skipped.push(SkippedRoot {
                    path: path.clone(),
                    reason: format!("{} is excluded from scans", excluded.display()),
                    covered: false,
                }),
                None => resolved.push((canonical, path.clone())),
            },
            Err(error) => skipped.push(SkippedRoot {
                path: path.clone(),
                reason: error.to_string(),
                covered: false,
            }),
        }
    }
    resolved.sort_by_key(|(canonical, _)| canonical.components().count());

    let mut roots = Vec::<(PathBuf, PathBuf)>::new();
    for (canonical, path) in resolved {
        // A walk stays on the volume of its root, so a volume mounted inside
        // another root is not covered by it.
        let covers = |root: &Path| {
            canonical.starts_with(root)
                && canonical
                    .ancestors()
                    .take_while(|ancestor| *ancestor != root)
                    .all(|ancestor| device(ancestor) == device(root))
        };
        if let Some((_, covering)) = roots.iter().find(|(root, _)| covers(root)) {
            skipped.push(SkippedRoot {
                reason: format!("already included in {}", covering.display()),
                path,
                covered: true,
            });
        } else {
            roots.push((canonical, path));
        }
    }
    (roots.into_iter().map(|(_, path)| path).collect(), skipped)
}

/// Exclusions are stored canonically. Spell them the way this walk will.
pub(crate) fn exclusions_within(root: &Path, exclusions: &[PathBuf]) -> HashSet<PathBuf> {
    let canonical = fs::canonicalize(root).unwrap_or_else(|_| root.to_path_buf());
    exclusions
        .iter()
        .filter_map(|excluded| Some(root.join(excluded.strip_prefix(&canonical).ok()?)))
        .collect()
}

struct Reporter<'a> {
    started: Instant,
    state: Mutex<ReporterState>,
    send: &'a (dyn Fn(ScanProgress) + Sync),
}

struct ReporterState {
    last_sent: Option<Instant>,
    first_result: Option<Duration>,
    /// Directories visited in roots that are already finished.
    finished_directories: u64,
    current_directories: u64,
    progress: ScanProgress,
}

impl<'a> Reporter<'a> {
    fn new(send: &'a (dyn Fn(ScanProgress) + Sync)) -> Self {
        Self {
            started: Instant::now(),
            state: Mutex::new(ReporterState {
                last_sent: None,
                first_result: None,
                finished_directories: 0,
                current_directories: 0,
                progress: ScanProgress {
                    phase: ScanPhase::Discovering,
                    directories: 0,
                    artifacts_found: 0,
                    artifacts_measured: 0,
                    measured_bytes: 0,
                    current: String::new(),
                    elapsed_ms: 0,
                    measured: Vec::new(),
                },
            }),
            send,
        }
    }

    fn discovered(&self, discovery: &scanner::Discovery<'_>) {
        let mut state = lock(&self.state);
        if discovery.directories < state.current_directories {
            state.finished_directories += state.current_directories;
        }
        state.current_directories = discovery.directories;
        state.progress.directories = state.finished_directories + state.current_directories;
        state.progress.artifacts_found += discovery.artifacts.len() as u64;
        if state.is_due() {
            state.progress.current = discovery
                .directory
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned();
            self.send(&mut state);
        }
    }

    fn measured(&self, analysis: &ArtifactAnalysis) {
        let mut state = lock(&self.state);
        state.first_result.get_or_insert(self.started.elapsed());
        state.progress.artifacts_measured += 1;
        state.progress.measured_bytes = state
            .progress
            .measured_bytes
            .saturating_add(analysis.size_bytes);
        state.progress.measured.push(analysis.clone());
        if state.is_due() {
            self.send(&mut state);
        }
    }

    fn discovery_finished(&self) {
        let mut state = lock(&self.state);
        state.progress.phase = ScanPhase::Measuring;
        state.progress.current.clear();
        self.send(&mut state);
    }

    fn flush(&self) {
        self.send(&mut lock(&self.state));
    }

    /// Sends while holding the lock, so updates arrive in order.
    fn send(&self, state: &mut ReporterState) {
        state.last_sent = Some(Instant::now());
        state.progress.elapsed_ms = self.elapsed_ms();
        let update = ScanProgress {
            measured: std::mem::take(&mut state.progress.measured),
            ..state.progress.clone()
        };
        (self.send)(update);
    }

    fn elapsed_ms(&self) -> u64 {
        self.started.elapsed().as_millis() as u64
    }

    fn first_result_ms(&self) -> Option<u64> {
        lock(&self.state)
            .first_result
            .map(|elapsed| elapsed.as_millis() as u64)
    }
}

impl ReporterState {
    fn is_due(&self) -> bool {
        self.last_sent
            .is_none_or(|sent| sent.elapsed() >= PROGRESS_INTERVAL)
    }
}

fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|error| error.into_inner())
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use super::*;
    use crate::models::Ecosystem;

    fn project(root: &Path, name: &str, bytes: usize) -> PathBuf {
        let target = root.join(name).join("target");
        fs::create_dir_all(&target).unwrap();
        fs::write(root.join(name).join("Cargo.toml"), "[package]").unwrap();
        fs::write(target.join("blob"), vec![1; bytes]).unwrap();
        target
    }

    fn request(roots: &[&Path]) -> WorkspaceScanRequest {
        WorkspaceScanRequest {
            roots: roots.iter().map(|root| root.to_path_buf()).collect(),
            ..WorkspaceScanRequest::default()
        }
    }

    fn run(request: &WorkspaceScanRequest) -> WorkspaceScan {
        scan(request, &CancellationToken::default(), &|_| {}).unwrap()
    }

    #[test]
    fn several_roots_produce_one_total_with_overlaps_counted_once() {
        let temp = TempDir::new().unwrap();
        let (left, right) = (temp.path().join("left"), temp.path().join("right"));
        project(&left, "a", 100);
        project(&right, "b", 50);

        let result = run(&request(&[&left, &right, &left, &left.join("a")]));

        assert_eq!(result.analysis.total_size_bytes, 150);
        assert_eq!(result.analysis.artifacts.len(), 2);
        assert_eq!(result.roots.len(), 2);
        assert_eq!(result.skipped.len(), 2);
        assert!(result.skipped.iter().all(|root| root.covered));
        assert!(!result.is_partial());
        assert!(result.first_result_ms.is_some());
    }

    #[test]
    fn a_disconnected_root_is_reported_without_losing_the_others() {
        let temp = TempDir::new().unwrap();
        project(temp.path(), "a", 10);
        let missing = temp.path().join("unmounted");

        let result = run(&request(&[&missing, temp.path()]));

        assert_eq!(result.analysis.total_size_bytes, 10);
        assert_eq!(result.skipped[0].path, missing);
        assert!(result.is_partial());
    }

    #[test]
    fn excluded_folders_are_not_scanned() {
        let temp = TempDir::new().unwrap();
        project(temp.path(), "a", 10);
        project(temp.path(), "b", 20);
        let mut request = request(&[temp.path()]);
        request.exclusions = vec![fs::canonicalize(temp.path().join("b")).unwrap()];

        let result = run(&request);

        assert_eq!(result.analysis.total_size_bytes, 10);
        assert_eq!(result.roots[0].scan.access_summary.excluded_skipped, 1);
        assert!(!result.is_partial(), "an exclusion is a choice");
    }

    #[test]
    fn a_root_inside_an_excluded_folder_is_not_scanned() {
        let temp = TempDir::new().unwrap();
        let (kept, other) = (temp.path().join("kept"), temp.path().join("other"));
        project(&kept.join("deep"), "a", 10);
        project(&other, "b", 20);
        let mut request = request(&[&kept, &kept.join("deep"), &other]);
        request.exclusions = vec![fs::canonicalize(&kept).unwrap()];

        let result = run(&request);

        assert_eq!(result.analysis.total_size_bytes, 20);
        assert_eq!(result.roots.len(), 1);
        let skipped = result.skipped.iter().map(|root| &root.path);
        assert_eq!(skipped.collect::<Vec<_>>(), [&kept, &kept.join("deep")]);
        assert!(result.skipped[0].reason.contains("excluded"));
    }

    #[test]
    fn a_volume_mounted_inside_another_root_is_its_own_root() {
        let temp = TempDir::new().unwrap();
        let root = fs::canonicalize(temp.path()).unwrap();
        let mounted = root.join("mounted");
        fs::create_dir_all(mounted.join("inner")).unwrap();
        fs::create_dir_all(root.join("plain")).unwrap();
        let requested = ["", "mounted", "mounted/inner", "plain"].map(|path| root.join(path));

        let (roots, skipped) = distinct_roots_on(&requested, &[], |path| {
            Some(u64::from(path.starts_with(&mounted)))
        });

        assert_eq!(roots, [root.join(""), mounted.clone()]);
        let skipped = skipped.into_iter().map(|root| root.path);
        assert_eq!(
            skipped.collect::<Vec<_>>(),
            [root.join("plain"), mounted.join("inner")]
        );
    }

    #[test]
    fn exclusions_apply_to_python_caches_inside_a_project() {
        let temp = TempDir::new().unwrap();
        fs::write(temp.path().join("pyproject.toml"), "[project]").unwrap();
        for folder in ["src/pkg", "tests"] {
            let cache = temp.path().join(folder).join("__pycache__");
            fs::create_dir_all(&cache).unwrap();
            fs::write(cache.join("a.pyc"), "x").unwrap();
        }
        let mut request = request(&[temp.path()]);
        request.exclusions = vec![fs::canonicalize(temp.path().join("src")).unwrap()];

        let result = run(&request);

        let found = result.analysis.artifacts.iter();
        let found = found.map(|item| item.artifact.path.clone());
        assert_eq!(
            found.collect::<Vec<_>>(),
            [temp.path().join("tests/__pycache__")]
        );
    }

    #[test]
    fn progress_delivers_every_measured_artifact_once() {
        let temp = TempDir::new().unwrap();
        for index in 0..40 {
            project(temp.path(), &format!("p{index}"), index + 1);
        }
        let updates = Mutex::new(Vec::new());

        let result = scan(
            &request(&[temp.path()]),
            &CancellationToken::default(),
            &|update| lock(&updates).push(update),
        )
        .unwrap();

        let updates = updates.into_inner().unwrap();
        let mut delivered: Vec<_> = updates
            .iter()
            .flat_map(|update| {
                update
                    .measured
                    .iter()
                    .map(|item| item.artifact.path.clone())
            })
            .collect();
        delivered.sort();
        delivered.dedup();
        assert_eq!(delivered.len(), 40);
        let last = updates.last().unwrap();
        assert_eq!(last.artifacts_measured, last.artifacts_found);
        assert_eq!(last.measured_bytes, result.analysis.total_size_bytes);
        assert!(updates.iter().all(|update| !update.current.contains('/')));
    }

    #[test]
    fn a_cancelled_scan_keeps_only_complete_measurements() {
        let temp = TempDir::new().unwrap();
        for index in 0..50 {
            project(temp.path(), &format!("p{index}"), 8);
        }
        let cancellation = CancellationToken::new();

        let result = scan(&request(&[temp.path()]), &cancellation, &|_| {
            cancellation.cancel();
        })
        .unwrap();

        assert!(result.cancelled);
        assert!(result.is_partial());
        assert!(result.analysis.artifacts.len() < 50);
        assert!(
            result
                .analysis
                .artifacts
                .iter()
                .all(|artifact| artifact.size_bytes == 8)
        );
    }

    #[test]
    fn the_result_matches_a_single_scan() {
        let temp = TempDir::new().unwrap();
        project(temp.path(), "a", 10);
        let node = temp.path().join("web");
        fs::create_dir_all(node.join("node_modules/pkg/node_modules")).unwrap();
        fs::write(node.join("package.json"), "{}").unwrap();
        fs::write(node.join("node_modules/pkg/index.js"), "x").unwrap();
        fs::write(node.join("pyproject.toml"), "[project]").unwrap();
        fs::create_dir_all(node.join("src/__pycache__")).unwrap();

        let result = run(&request(&[temp.path()]));
        let single = Analyzer::analyze(scanner::scan(temp.path(), &[]).unwrap()).unwrap();

        let summary = |analysis: &crate::models::AnalysisResult| {
            let mut items: Vec<(PathBuf, Ecosystem, u64)> = analysis
                .artifacts
                .iter()
                .map(|item| {
                    (
                        item.artifact.path.clone(),
                        item.artifact.ecosystem,
                        item.size_bytes,
                    )
                })
                .collect();
            items.sort();
            items
        };
        assert_eq!(summary(&result.analysis), summary(&single));
    }
}
