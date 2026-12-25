use std::path::Path;

use crate::{
    error::{DustError, DustResult},
    fs::{WalkOptions, visit_dirs},
    models::{Artifact, Ecosystem, ScanAccessSummary, ScanResult, normalize_artifacts},
    scanner::detector,
};

pub fn scan(root: &Path, ecosystems: &[Ecosystem]) -> DustResult<ScanResult> {
    scan_with(root, ecosystems, &WalkOptions::default())
}

pub(crate) fn scan_with(
    root: &Path,
    ecosystems: &[Ecosystem],
    options: &WalkOptions,
) -> DustResult<ScanResult> {
    let mut result = ScanResult {
        access_summary: ScanAccessSummary::new(root),
        ..ScanResult::default()
    };
    match discover(root, ecosystems, options, &mut result, |_| {}) {
        Ok(()) => Ok(result),
        Err(source @ DustError::InvalidPath(_)) => Err(source),
        Err(source) => Err(DustError::ScanAccess {
            source: Box::new(source),
            access_summary: Box::new(result.access_summary),
        }),
    }
}

/// Finds projects and artifacts, reporting each directory's artifacts as they
/// are found. `result` holds what was found even when the walk ends early.
pub(crate) fn discover(
    root: &Path,
    ecosystems: &[Ecosystem],
    options: &WalkOptions,
    result: &mut ScanResult,
    mut found: impl FnMut(Discovery<'_>),
) -> DustResult<()> {
    let detectors = detector::select_detectors(ecosystems);
    let ScanResult {
        artifacts,
        projects,
        access_summary,
    } = result;

    let walked = visit_dirs(root, options, access_summary, |dir, summary| {
        // An artifact belongs to the project beside it. Nothing inside it is
        // discovered on its own.
        if is_discovery_boundary(dir, summary) {
            return false;
        }
        let first_new = artifacts.len();
        for detector in &detectors {
            let Some(project) = detector.project_with_summary(dir, root, summary) else {
                continue;
            };

            // Shared detectors such as Gradle and pub can resolve to a more
            // specific identity (Kotlin or Flutter). Do not let a broad
            // detector selected for Java/Dart leak the other identity through
            // an explicit ecosystem filter.
            if !ecosystems.is_empty() && !ecosystems.contains(&project.ecosystem) {
                continue;
            }

            artifacts.extend(detector.artifacts_for_project_with_summary(
                dir,
                &project,
                options,
                Some(summary),
            ));
            projects.push(project);
        }
        found(Discovery {
            directories: summary.directories_visited,
            directory: dir,
            artifacts: &artifacts[first_new..],
        });
        true
    });

    *artifacts = normalize_artifacts(std::mem::take(artifacts));
    projects.sort_by(|left, right| {
        left.root
            .cmp(&right.root)
            .then_with(|| left.ecosystem.cmp(&right.ecosystem))
    });
    projects.dedup();
    for _ in artifacts.iter() {
        access_summary.record_artifact_candidate();
    }
    walked
}

/// What one visited directory contributed.
pub(crate) struct Discovery<'a> {
    pub directories: u64,
    pub directory: &'a Path,
    pub artifacts: &'a [Artifact],
}

fn is_discovery_boundary(path: &Path, summary: &mut ScanAccessSummary) -> bool {
    let is_artifact_directory = path
        .file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|_| {
            detector::DETECTORS
                .iter()
                .any(|detector| detector.is_artifact_directory_with_summary(path, summary))
        });

    #[cfg(target_os = "macos")]
    let is_application_bundle = path
        .extension()
        .is_some_and(|extension| extension.eq_ignore_ascii_case("app"));

    #[cfg(not(target_os = "macos"))]
    let is_application_bundle = false;

    is_artifact_directory || is_application_bundle
}
