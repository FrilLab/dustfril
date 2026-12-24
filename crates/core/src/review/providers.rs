//! Turns what scanners and cache providers found into reviewable drafts.

use std::{path::Path, sync::Arc};

use crate::{
    models::{
        ActionPolicy, AnalysisResult, ArtifactAnalysis, CandidateCategory, CleanupCandidate,
        CleanupFailureReason, Confidence, DeveloperCache, Ecosystem, Evidence, EvidenceKind,
        ScanAccessSummary,
    },
    scanner::detector_for,
};

use super::CandidateDraft;

/// Drafts for every artifact in an analysis.
pub(crate) fn artifacts(analysis: &AnalysisResult) -> Vec<CandidateDraft> {
    analysis.artifacts.iter().map(artifact).collect()
}

fn artifact(analysis: &ArtifactAnalysis) -> CandidateDraft {
    let project = &analysis.artifact.project;
    let ecosystem = analysis.artifact.ecosystem;
    let mut evidence = project
        .technology
        .evidence
        .iter()
        .take(4)
        .map(|item| {
            Evidence::new(
                EvidenceKind::ProjectArtifact,
                format!("{}: {}", item.detail, item.path.display()),
            )
        })
        .collect::<Vec<_>>();
    if evidence.is_empty() {
        evidence.push(Evidence::new(
            EvidenceKind::ProjectArtifact,
            format!("{ecosystem} project metadata is next to it"),
        ));
    }

    CandidateDraft {
        provider: "projectArtifacts",
        name: file_name(&analysis.artifact.path),
        path: analysis.artifact.path.clone(),
        owner: project.display_name.clone(),
        category: CandidateCategory::GeneratedArtifact,
        confidence: Confidence::High,
        evidence,
        impact: artifact_impact(ecosystem).to_owned(),
        consequences: Vec::new(),
        shared: false,
        action: ActionPolicy::TrashOrPermanent,
        manual_action: None,
        // Packages installed by hand into an environment are not restored.
        recommended: analysis.recommendation.selected_by_default()
            && !analysis.artifact.path.ends_with(".venv"),
        footprint: analysis.footprint.clone(),
        last_modified: analysis.last_modified,
        ownership: Arc::new(move |path| owned_by_project(path, ecosystem)),
        project: Some(project.root.clone()),
        tools: &[],
        used_by: None,
        record: None,
        judgement: None,
        explanations: Vec::new(),
    }
}

fn owned_by_project(path: &Path, ecosystem: Ecosystem) -> Result<(), CleanupFailureReason> {
    let mut summary = ScanAccessSummary::default();
    detector_for(ecosystem)
        .is_some_and(|detector| detector.is_artifact_directory_with_summary(path, &mut summary))
        .then_some(())
        .ok_or_else(|| {
            CleanupFailureReason::Other(
                "the project no longer identifies it as generated output".to_owned(),
            )
        })
}

/// Drafts for a plan built through the path-based API, which carries no
/// project evidence beyond the artifact's name.
pub(crate) fn plan_candidates(candidates: &[CleanupCandidate]) -> Vec<CandidateDraft> {
    candidates
        .iter()
        .map(|candidate| {
            let measurement = crate::fs::measure_directory(&candidate.path);
            let ecosystem = candidate.ecosystem;
            CandidateDraft {
                provider: "projectArtifacts",
                name: file_name(&candidate.path),
                path: candidate.path.clone(),
                owner: candidate.project.display_name.clone(),
                category: CandidateCategory::GeneratedArtifact,
                confidence: Confidence::High,
                evidence: Vec::new(),
                impact: artifact_impact(ecosystem).to_owned(),
                consequences: Vec::new(),
                shared: false,
                action: ActionPolicy::TrashOrPermanent,
                manual_action: None,
                recommended: false,
                footprint: measurement.footprint(),
                last_modified: measurement.latest_modified,
                ownership: Arc::new(move |path| artifact_name_is_known(path, ecosystem)),
                project: Some(candidate.project.root.clone())
                    .filter(|root| !root.as_os_str().is_empty()),
                tools: &[],
                used_by: None,
                record: None,
                judgement: None,
                explanations: Vec::new(),
            }
        })
        .collect()
}

fn artifact_name_is_known(path: &Path, ecosystem: Ecosystem) -> Result<(), CleanupFailureReason> {
    let known = path.is_dir()
        && path
            .file_name()
            .and_then(|name| name.to_str())
            .is_some_and(|name| {
                detector_for(ecosystem)
                    .is_some_and(|detector| detector.artifact_paths().contains(&name))
            });
    known.then_some(()).ok_or(CleanupFailureReason::UnsafePath)
}

/// A discovered global cache. `ownership` re-resolves the provider location.
pub(crate) fn developer_cache(
    cache: &DeveloperCache,
    ownership: super::Ownership,
) -> CandidateDraft {
    let measurement = crate::fs::measure_directory(&cache.path);
    CandidateDraft {
        provider: "cargo",
        name: cache.name.clone(),
        path: cache.path.clone(),
        owner: cache.tool.clone(),
        category: CandidateCategory::Cache,
        confidence: Confidence::High,
        evidence: vec![Evidence::new(
            EvidenceKind::DefaultLocation,
            cache.evidence.clone(),
        )],
        impact: cache.cleanup_impact.clone(),
        consequences: Vec::new(),
        shared: true,
        action: ActionPolicy::TrashOrPermanent,
        manual_action: None,
        recommended: false,
        footprint: measurement.footprint(),
        last_modified: measurement.latest_modified,
        ownership,
        project: None,
        tools: &["cargo", "rustc"],
        used_by: None,
        record: None,
        judgement: None,
        explanations: Vec::new(),
    }
}

fn file_name(path: &Path) -> String {
    path.file_name()
        .unwrap_or(path.as_os_str())
        .to_string_lossy()
        .into_owned()
}

fn artifact_impact(ecosystem: Ecosystem) -> &'static str {
    match ecosystem {
        Ecosystem::Node | Ecosystem::Php | Ecosystem::Ruby | Ecosystem::Elixir => {
            "Packages must be installed again before the project runs. That can need a network connection."
        }
        Ecosystem::Python => {
            "Environments and caches must be recreated. Packages installed by hand are not restored."
        }
        _ => "The next build starts from scratch and takes longer.",
    }
}
