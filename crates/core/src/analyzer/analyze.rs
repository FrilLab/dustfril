use std::{collections::HashSet, path::PathBuf, time::SystemTime};

use crate::error::{DustError, DustResult};
use crate::fs::{DirectoryMeasurement, combined_footprint, measure_directory_with};
use crate::models::{
    AnalysisResult, Artifact, ArtifactAnalysis, RecommendationPolicy, ScanResult, StorageFootprint,
    normalize_artifacts,
};
use crate::operation::CancellationToken;
use rayon::prelude::*;

pub struct Analyzer;

impl Analyzer {
    /// Computes per-artifact size and freshness metadata for a scan result.
    pub fn analyze(scan_result: ScanResult) -> DustResult<AnalysisResult> {
        Self::analyze_with_policy(scan_result, RecommendationPolicy::default())
    }

    /// Computes per-artifact metadata using the supplied cleanup policy.
    pub fn analyze_with_policy(
        scan_result: ScanResult,
        policy: RecommendationPolicy,
    ) -> DustResult<AnalysisResult> {
        Self::measure(scan_result, policy, &HashSet::new())
    }

    /// Computes per-artifact metadata without reading excluded folders.
    pub(crate) fn analyze_excluding(
        scan_result: ScanResult,
        excluded: &HashSet<PathBuf>,
    ) -> DustResult<AnalysisResult> {
        Self::measure(scan_result, RecommendationPolicy::default(), excluded)
    }

    fn measure(
        scan_result: ScanResult,
        policy: RecommendationPolicy,
        excluded: &HashSet<PathBuf>,
    ) -> DustResult<AnalysisResult> {
        let analyzed_artifacts: Vec<(ArtifactAnalysis, DirectoryMeasurement)> =
            normalize_artifacts(scan_result.artifacts)
                .into_par_iter()
                .map(|artifact| {
                    let cancellation = CancellationToken::default();
                    Self::analyze_artifact_with(artifact, policy, &cancellation, excluded)
                })
                .collect();

        Ok(Self::combine(analyzed_artifacts))
    }

    /// Replaces the recommendations, which follow from the known ages.
    pub(crate) fn apply_policy(
        analysis: &AnalysisResult,
        policy: RecommendationPolicy,
    ) -> AnalysisResult {
        let mut analysis = analysis.clone();
        let mut gone = 0_u64;
        analysis.artifacts.retain_mut(|artifact| {
            artifact.recommendation = policy.recommendation(artifact.age_days);
            let exists = std::fs::symlink_metadata(&artifact.artifact.path).is_ok();
            if !exists {
                gone = gone.saturating_add(artifact.size_bytes);
            }
            exists
        });
        analysis.total_size_bytes = analysis.total_size_bytes.saturating_sub(gone);
        analysis
    }

    /// Brings an analysis up to date after something at the `changed` paths was
    /// removed or put back, and moves artifacts between it and the `gone` ones.
    /// Only touched artifacts are measured again. When one of them shares files
    /// with others, those are as well, because a total counts such a file once.
    pub(crate) fn after_changes(
        analysis: &AnalysisResult,
        gone: &[ArtifactAnalysis],
        changed: &[PathBuf],
        policy: RecommendationPolicy,
        excluded: &HashSet<PathBuf>,
        cancellation: &CancellationToken,
    ) -> DustResult<(AnalysisResult, Vec<ArtifactAnalysis>)> {
        let is_touched = |artifact: &ArtifactAnalysis| {
            let path = &artifact.artifact.path;
            changed
                .iter()
                .any(|changed| changed.starts_with(path) || path.starts_with(changed))
        };
        let exists = |artifact: &ArtifactAnalysis| {
            std::fs::symlink_metadata(&artifact.artifact.path).is_ok()
        };
        let shares = |artifact: &ArtifactAnalysis| artifact.footprint.externally_linked_bytes > 0;

        let (touched, untouched): (Vec<_>, Vec<_>) =
            analysis.artifacts.iter().cloned().partition(is_touched);
        let (back, still_gone): (Vec<_>, Vec<_>) = gone.iter().cloned().partition(exists);
        let counts_shared = touched.iter().chain(&back).any(shares);
        let (shared, known): (Vec<_>, Vec<_>) = untouched
            .into_iter()
            .partition(|artifact| counts_shared && shares(artifact));
        let mut footprint = analysis.footprint.clone();
        for artifact in &touched {
            footprint = footprint.minus(&artifact.footprint);
        }

        let (again, removed): (Vec<_>, Vec<_>) = touched
            .into_iter()
            .chain(back)
            .chain(shared)
            .partition(exists);
        let measured = again
            .into_par_iter()
            .map(|artifact| {
                Self::analyze_artifact_with(artifact.artifact, policy, cancellation, excluded)
            })
            .collect::<Vec<_>>();
        if cancellation.is_cancelled() {
            return Err(DustError::Cancelled);
        }

        let mut result = Self::combine(measured);
        if counts_shared {
            // What is left shares nothing, so it can be added up.
            footprint = known
                .iter()
                .fold(StorageFootprint::none(), |sum, artifact| {
                    sum.plus(&artifact.footprint)
                });
        }
        result.footprint = result.footprint.plus(&footprint);
        result.total_size_bytes = result.footprint.logical_bytes;
        result.measurement_failures = analysis.measurement_failures;
        result
            .artifacts
            .extend(known.into_iter().map(|mut artifact| {
                artifact.recommendation = policy.recommendation(artifact.age_days);
                artifact
            }));
        result
            .artifacts
            .sort_by_key(|artifact| std::cmp::Reverse(artifact.size_bytes));
        Ok((result, still_gone.into_iter().chain(removed).collect()))
    }

    /// Totals disjoint artifacts, counting shared files once.
    pub(crate) fn combine(
        analyzed_artifacts: Vec<(ArtifactAnalysis, DirectoryMeasurement)>,
    ) -> AnalysisResult {
        let measurement_failures = analyzed_artifacts
            .iter()
            .map(|(_, measurement)| measurement.failures)
            .fold(0, u64::saturating_add);
        let footprint = combined_footprint(
            analyzed_artifacts
                .iter()
                .map(|(_, measurement)| measurement),
        );
        let mut artifacts: Vec<ArtifactAnalysis> = analyzed_artifacts
            .into_iter()
            .map(|(artifact, _)| artifact)
            .collect();
        artifacts.sort_by_key(|artifact| std::cmp::Reverse(artifact.size_bytes));

        AnalysisResult {
            artifacts,
            total_size_bytes: footprint.logical_bytes,
            measurement_failures,
            footprint,
        }
    }

    /// Measures one artifact. Check the measurement's `cancelled` flag before
    /// using the result.
    pub(crate) fn analyze_artifact_with(
        artifact: Artifact,
        policy: RecommendationPolicy,
        cancellation: &CancellationToken,
        excluded: &HashSet<PathBuf>,
    ) -> (ArtifactAnalysis, DirectoryMeasurement) {
        let measurement = measure_directory_with(&artifact.path, cancellation, excluded);
        let age_days = calculate_age_days(measurement.latest_modified);

        (
            ArtifactAnalysis {
                artifact,
                size_bytes: measurement.size_bytes,
                last_modified: measurement.latest_modified,
                age_days,
                recommendation: policy.recommendation(age_days),
                footprint: measurement.footprint(),
            },
            measurement,
        )
    }
}

fn calculate_age_days(modified: Option<SystemTime>) -> Option<u64> {
    let modified = modified?;
    let duration = SystemTime::now().duration_since(modified).ok()?;

    const SECONDS_PER_DAY: u64 = 60 * 60 * 24;

    Some(duration.as_secs() / SECONDS_PER_DAY)
}

#[cfg(test)]
mod tests {
    use super::calculate_age_days;
    use crate::analyzer::Analyzer;
    use crate::models::{CleanupRecommendation, RecommendationPolicy};
    use tempfile::TempDir;

    #[test]
    fn cleanup_recommendations_use_documented_age_boundaries() {
        let policy = RecommendationPolicy::default();

        assert_eq!(
            policy.recommendation(None),
            CleanupRecommendation::NeedsReview
        );
        assert_eq!(policy.recommendation(Some(14)), CleanupRecommendation::Keep);
        assert_eq!(
            policy.recommendation(Some(15)),
            CleanupRecommendation::NeedsReview
        );
        assert_eq!(
            policy.recommendation(Some(29)),
            CleanupRecommendation::NeedsReview
        );
        assert_eq!(
            policy.recommendation(Some(30)),
            CleanupRecommendation::SafeToClean
        );
    }

    #[test]
    fn another_policy_uses_the_known_measurements() {
        let root = TempDir::new().unwrap();
        let artifact = |name: &str| {
            let path = root.path().join(name);
            std::fs::create_dir(&path).unwrap();
            std::fs::write(path.join("file"), "12345").unwrap();
            crate::models::Artifact::new(path, crate::models::Ecosystem::Rust)
        };
        let mut analysis = Analyzer::analyze(crate::models::ScanResult {
            artifacts: vec![artifact("kept"), artifact("removed")],
            ..crate::models::ScanResult::default()
        })
        .unwrap();
        for artifact in &mut analysis.artifacts {
            artifact.age_days = Some(10);
        }
        std::fs::remove_dir_all(root.path().join("removed")).unwrap();
        // A new measurement would find this.
        std::fs::write(root.path().join("kept/other"), "12345").unwrap();

        let changed = Analyzer::apply_policy(&analysis, RecommendationPolicy::new(7).unwrap());

        assert_eq!(changed.artifacts.len(), 1);
        assert_eq!(changed.artifacts[0].size_bytes, 5);
        assert_eq!(changed.total_size_bytes, 5);
        assert_eq!(
            changed.artifacts[0].recommendation,
            CleanupRecommendation::SafeToClean
        );
    }

    #[cfg(unix)]
    #[test]
    fn only_changed_and_shared_artifacts_are_measured_again() {
        let root = TempDir::new().unwrap();
        let artifact = |name: &str| {
            let path = root.path().join(name);
            std::fs::create_dir(&path).unwrap();
            std::fs::write(path.join("own"), "12345").unwrap();
            crate::models::Artifact::new(path, crate::models::Ecosystem::Rust)
        };
        let names = ["shared-a", "shared-b", "changed", "untouched", "removed"];
        let artifacts = names.map(artifact).to_vec();
        std::fs::write(root.path().join("shared-a/file"), "1234567890").unwrap();
        std::fs::hard_link(
            root.path().join("shared-a/file"),
            root.path().join("shared-b/file"),
        )
        .unwrap();
        let analysis = Analyzer::analyze(crate::models::ScanResult {
            artifacts,
            ..crate::models::ScanResult::default()
        })
        .unwrap();
        assert_eq!(analysis.total_size_bytes, 35);

        let trash = root.path().join("trash");
        std::fs::rename(root.path().join("removed"), &trash).unwrap();
        for name in ["changed", "untouched"] {
            std::fs::write(root.path().join(name).join("new"), "1").unwrap();
        }
        let after = |analysis: &_, gone: &[_], changed: &[&str]| {
            Analyzer::after_changes(
                analysis,
                gone,
                &changed
                    .iter()
                    .map(|name| root.path().join(name))
                    .collect::<Vec<_>>(),
                RecommendationPolicy::default(),
                &Default::default(),
                &Default::default(),
            )
            .unwrap()
        };
        let (present, gone) = after(&analysis, &[], &["removed", "changed"]);

        // 10 shared once, 5 in each of the two, 6 changed, and still 5.
        assert_eq!(present.total_size_bytes, 31);
        assert_eq!((present.artifacts.len(), gone.len()), (4, 1));

        std::fs::rename(&trash, root.path().join("removed")).unwrap();
        let (present, gone) = after(&present, &gone, &["removed"]);
        assert_eq!(present.total_size_bytes, 36);
        assert!(gone.is_empty());

        // The other artifact still holds the shared file.
        std::fs::rename(root.path().join("shared-a"), &trash).unwrap();
        let (present, gone) = after(&present, &gone, &["shared-a"]);
        assert_eq!(present.total_size_bytes, 31);
        assert_eq!(gone.len(), 1);
    }

    #[test]
    fn future_modification_times_have_unknown_age() {
        assert_eq!(
            calculate_age_days(Some(
                std::time::SystemTime::now() + std::time::Duration::from_secs(1),
            )),
            None
        );
    }

    #[test]
    fn missing_artifact_path_is_reported_as_a_measurement_failure() {
        let root = TempDir::new().unwrap();
        let missing_path = root.path().join("missing-artifact");
        let analysis = Analyzer::analyze(crate::models::ScanResult {
            artifacts: vec![crate::models::Artifact::new(
                missing_path,
                crate::models::Ecosystem::Rust,
            )],
            ..crate::models::ScanResult::default()
        })
        .unwrap();

        assert_eq!(analysis.total_size_bytes, 0);
        assert_eq!(analysis.measurement_failures, 1);
    }
}
