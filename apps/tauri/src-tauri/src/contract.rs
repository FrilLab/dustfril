use std::{
    path::Path,
    time::{SystemTime, UNIX_EPOCH},
};

use dustfril_core::models::{
    ArtifactAnalysis, ArtifactChangeKind, ArtifactSizeChange, ArtifactSnapshot,
    ArtifactSnapshotArtifact, ArtifactSnapshotResult, ArtifactSnapshotStatus, CleanupFailureReason,
    CleanupItemOutcome, CleanupRecommendation, CleanupResult, DeleteMode, DependencyBaselineStatus,
    DependencyChange, DependencyChangeKind, DependencyDiff, DependencyEntry, DependencyLockfile,
    DependencyLockfileStatus, DependencyMetric, DependencyMetricStatus, DependencyReport,
    DependencyReportStatus, DependencyScope, DeveloperStorageSummary, DuplicateDependency,
    Ecosystem, ExecutableObservation, IntegrityCheck, IntegrityFailure, IntegrityFailureKind,
    IntegrityReport, IntegrityStatus, LifecycleScript, LockfileCheck, LockfileKind, LockfileStatus,
    PackageManager, ProjectIdentity, ProjectTechnology, RecommendationPolicy, RiskLevel,
    ScriptContext, ScriptType, SecurityFinding, SecurityGuidance, SecurityNoticeKind,
    SecurityReport, SecurityWarning, SignatureFailure, SignatureFailureKind, SignaturePlatform,
    SignatureReport, SignatureStatus, StorageFootprint, StorageSummary, TechnologyEvidence,
    ToolSpec, VolumeObservation, VolumeStorage, Workflow, WorkflowExposureSink, WorkflowFinding,
    WorkflowFindingCategory, WorkflowScanNotice, WorkflowScanReport, DEFAULT_CLEANUP_AGE_DAYS,
    MAX_ARTIFACT_SNAPSHOTS_PER_WORKSPACE,
};
use serde::{Deserialize, Serialize};

use crate::workspaces::ScanCoverageDto;

#[derive(Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct RunOptions {
    pub(crate) root: Option<String>,
    /// Several roots to scan together. Takes precedence over `root`.
    #[serde(default)]
    pub(crate) roots: Option<Vec<String>>,
    pub(crate) ecosystems: Vec<EcosystemDto>,
    #[serde(default)]
    pub(crate) record_history: Option<bool>,
    #[serde(default)]
    pub(crate) cleanup_age_days: Option<u64>,
    #[serde(default)]
    pub(crate) record_artifact_snapshot: Option<bool>,
}

impl RunOptions {
    pub(crate) fn recommendation_policy(&self) -> Result<RecommendationPolicy, String> {
        let cleanup_age_days = self.cleanup_age_days.unwrap_or(DEFAULT_CLEANUP_AGE_DAYS);

        RecommendationPolicy::new(cleanup_age_days)
            .ok_or_else(|| "Cleanup age must be greater than zero days.".to_owned())
    }
}

#[derive(Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct DependencyBaselineAcceptOptions {
    pub(crate) root: Option<String>,
    pub(crate) ecosystems: Vec<EcosystemDto>,
    pub(crate) expected_inventory_fingerprint: String,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ScanResponse {
    pub(crate) artifacts: Vec<ArtifactDto>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub(crate) projects: Vec<ProjectIdentityDto>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) history_warning: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) artifact_snapshot: Option<ArtifactSnapshotResultDto>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) artifact_snapshot_warning: Option<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ArtifactSnapshotResultDto {
    pub(crate) status: ArtifactSnapshotStatus,
    pub(crate) snapshot: ArtifactSnapshotDto,
    pub(crate) previous_snapshot: Option<ArtifactSnapshotDto>,
    pub(crate) changes: Vec<ArtifactSizeChangeDto>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ArtifactSnapshotHistoryDto {
    pub(crate) entries: Vec<ArtifactSnapshotResultDto>,
    pub(crate) retained_snapshot_count: usize,
    pub(crate) retention_limit: usize,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ArtifactSnapshotDto {
    pub(crate) workspace_id: String,
    pub(crate) timestamp: String,
    pub(crate) artifacts: Vec<ArtifactSnapshotArtifactDto>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ArtifactSnapshotArtifactDto {
    pub(crate) path: String,
    pub(crate) ecosystem: EcosystemDto,
    pub(crate) size_bytes: u64,
    pub(crate) last_modified_ms: Option<u64>,
    pub(crate) age_days: Option<u64>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ArtifactSizeChangeDto {
    pub(crate) path: String,
    pub(crate) ecosystem: EcosystemDto,
    pub(crate) kind: ArtifactChangeKind,
    pub(crate) previous_size_bytes: Option<u64>,
    pub(crate) current_size_bytes: Option<u64>,
    pub(crate) delta_bytes: i128,
}

pub(crate) fn artifact_snapshot_to_dto(
    result: ArtifactSnapshotResult,
) -> ArtifactSnapshotResultDto {
    ArtifactSnapshotResultDto {
        status: result.status,
        snapshot: snapshot_to_dto(result.snapshot),
        previous_snapshot: result.previous_snapshot.map(snapshot_to_dto),
        changes: result
            .changes
            .into_iter()
            .map(artifact_size_change_to_dto)
            .collect(),
    }
}

pub(crate) fn artifact_snapshot_history_to_dto(
    entries: Vec<ArtifactSnapshotResult>,
) -> ArtifactSnapshotHistoryDto {
    let retained_snapshot_count = entries.len();

    ArtifactSnapshotHistoryDto {
        entries: entries.into_iter().map(artifact_snapshot_to_dto).collect(),
        retained_snapshot_count,
        retention_limit: MAX_ARTIFACT_SNAPSHOTS_PER_WORKSPACE,
    }
}

fn snapshot_to_dto(snapshot: ArtifactSnapshot) -> ArtifactSnapshotDto {
    ArtifactSnapshotDto {
        workspace_id: snapshot.workspace_id,
        timestamp: snapshot.timestamp.to_rfc3339(),
        artifacts: snapshot
            .artifacts
            .into_iter()
            .map(artifact_snapshot_artifact_to_dto)
            .collect(),
    }
}

fn artifact_snapshot_artifact_to_dto(
    artifact: ArtifactSnapshotArtifact,
) -> ArtifactSnapshotArtifactDto {
    ArtifactSnapshotArtifactDto {
        path: artifact.path.display().to_string(),
        ecosystem: artifact.ecosystem.into(),
        size_bytes: artifact.size_bytes,
        last_modified_ms: artifact.last_modified.and_then(system_time_to_ms),
        age_days: artifact.age_days,
    }
}

fn artifact_size_change_to_dto(change: ArtifactSizeChange) -> ArtifactSizeChangeDto {
    ArtifactSizeChangeDto {
        path: change.path.display().to_string(),
        ecosystem: change.ecosystem.into(),
        kind: change.kind,
        previous_size_bytes: change.previous_size_bytes,
        current_size_bytes: change.current_size_bytes,
        delta_bytes: change.delta_bytes,
    }
}

fn system_time_to_ms(value: SystemTime) -> Option<u64> {
    value
        .duration_since(UNIX_EPOCH)
        .ok()
        .and_then(|duration| u64::try_from(duration.as_millis()).ok())
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ArtifactDto {
    pub(crate) path: String,
    pub(crate) ecosystem: EcosystemDto,
    pub(crate) project: ProjectIdentityDto,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProjectIdentityDto {
    pub(crate) root: String,
    pub(crate) display_name: String,
    pub(crate) ecosystem: EcosystemDto,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) technology: Option<ProjectTechnologyDto>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProjectTechnologyDto {
    pub(crate) languages: Vec<String>,
    pub(crate) runtime: Option<String>,
    pub(crate) build_system: Option<String>,
    pub(crate) display_label: String,
    pub(crate) evidence: Vec<TechnologyEvidenceDto>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TechnologyEvidenceDto {
    pub(crate) path: String,
    pub(crate) detail: String,
}

pub(crate) fn project_identity_to_dto(project: &ProjectIdentity) -> ProjectIdentityDto {
    ProjectIdentityDto {
        root: project.root.display().to_string(),
        display_name: project.display_name.clone(),
        ecosystem: project.ecosystem.into(),
        technology: (!project.technology.languages.is_empty())
            .then(|| project_technology_to_dto(&project.technology)),
    }
}

fn project_technology_to_dto(technology: &ProjectTechnology) -> ProjectTechnologyDto {
    ProjectTechnologyDto {
        languages: technology.languages.clone(),
        runtime: technology.runtime.clone(),
        build_system: technology.build_system.clone(),
        display_label: technology.display_label.clone(),
        evidence: technology
            .evidence
            .iter()
            .map(technology_evidence_to_dto)
            .collect(),
    }
}

fn technology_evidence_to_dto(evidence: &TechnologyEvidence) -> TechnologyEvidenceDto {
    TechnologyEvidenceDto {
        path: evidence.path.display().to_string(),
        detail: evidence.detail.clone(),
    }
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct AnalysisResponse {
    pub(crate) artifacts: Vec<ArtifactAnalysisDto>,
    pub(crate) total_size_bytes: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) history_warning: Option<String>,
}

/// Result of the single user-facing Workspace analysis workflow. It carries
/// both the analyzed artifacts and the cleanup plan derived from that same
/// scan, so the desktop does not need to repeat filesystem traversal.
#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WorkspaceAnalysisResponse {
    pub(crate) analysis: AnalysisResponse,
    pub(crate) cleanup_plan: CleanupPlanResponse,
    pub(crate) storage_summary: StorageSummaryDto,
    pub(crate) coverage: ScanCoverageDto,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) artifact_snapshot: Option<ArtifactSnapshotResultDto>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) artifact_snapshot_warning: Option<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ArtifactAnalysisDto {
    pub(crate) path: String,
    pub(crate) ecosystem: EcosystemDto,
    pub(crate) project: ProjectIdentityDto,
    pub(crate) size_bytes: u64,
    pub(crate) last_modified_ms: Option<u64>,
    pub(crate) age_days: Option<u64>,
    pub(crate) recommendation: RecommendationDto,
    pub(crate) footprint: StorageFootprint,
    /// Defensible reclaim estimate, or `None` when it is unknown.
    pub(crate) reclaimable_bytes: Option<u64>,
}

pub(crate) fn artifact_analysis_to_dto(artifact: &ArtifactAnalysis) -> ArtifactAnalysisDto {
    ArtifactAnalysisDto {
        path: artifact_path(&artifact.artifact.path),
        ecosystem: artifact.artifact.ecosystem.into(),
        project: project_identity_to_dto(&artifact.artifact.project),
        size_bytes: artifact.size_bytes,
        last_modified_ms: artifact.last_modified.and_then(system_time_to_ms),
        age_days: artifact.age_days,
        recommendation: artifact.recommendation.into(),
        footprint: artifact.footprint.clone(),
        reclaimable_bytes: artifact.footprint.reclaimable_estimate(),
    }
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CleanupPlanResponse {
    /// All scanner-owned analyzed artifacts available for user selection.
    pub(crate) candidates: Vec<CleanupCandidateDto>,
    /// Bytes selected by the recommendation-driven default selection.
    pub(crate) reclaimable_size_bytes: u64,
    /// Opaque Core-owned review the candidate identities belong to.
    pub(crate) review_id: String,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CleanupCandidateDto {
    /// Opaque identity within the review.
    pub(crate) id: String,
    pub(crate) path: String,
    pub(crate) ecosystem: EcosystemDto,
    pub(crate) project: ProjectIdentityDto,
    pub(crate) size_bytes: u64,
    pub(crate) age_days: Option<u64>,
    /// Advisory status retained even after a user manually selects the item.
    pub(crate) recommendation: RecommendationDto,
    /// Whether the recommendation selects this item in a fresh review.
    pub(crate) selected_by_default: bool,
    /// Why the item cannot be cleaned, when it cannot.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) blocked: Option<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CleanupResultResponse {
    pub(crate) deleted_paths: Vec<String>,
    pub(crate) failed_paths: Vec<CleanupFailureDto>,
    /// Permanently removed bytes; zero for Trash operations.
    pub(crate) freed_size_bytes: u64,
    pub(crate) trashed_size_bytes: u64,
    pub(crate) items: Vec<CleanupItemOutcome>,
    pub(crate) volumes: Vec<VolumeObservation>,
    pub(crate) cancelled: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) history_warning: Option<String>,
}

pub(crate) fn cleanup_result_to_dto(
    result: CleanupResult,
    cancelled: bool,
    history_warning: Option<String>,
) -> CleanupResultResponse {
    CleanupResultResponse {
        deleted_paths: result
            .deleted_paths
            .iter()
            .map(|path| artifact_path(path))
            .collect(),
        failed_paths: result
            .failed_paths
            .iter()
            .map(|failure| CleanupFailureDto {
                path: artifact_path(&failure.path),
                reason: cleanup_failure_reason(&failure.reason),
            })
            .collect(),
        freed_size_bytes: result.freed_size_bytes,
        trashed_size_bytes: result.trashed_size_bytes,
        items: result.items,
        volumes: result.volumes,
        cancelled,
        history_warning,
    }
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct VolumeStorageDto {
    pub(crate) total_bytes: u64,
    pub(crate) used_bytes: u64,
    pub(crate) available_bytes: u64,
}

pub(crate) fn volume_storage_to_dto(volume: VolumeStorage) -> VolumeStorageDto {
    VolumeStorageDto {
        total_bytes: volume.total_bytes,
        used_bytes: volume.used_bytes,
        available_bytes: volume.available_bytes,
    }
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(tag = "status", rename_all = "camelCase")]
pub(crate) enum StorageSummaryDto {
    Available {
        #[serde(rename = "totalBytes")]
        total_bytes: u64,
        #[serde(rename = "usedBytes")]
        used_bytes: u64,
        #[serde(rename = "availableBytes")]
        available_bytes: u64,
        #[serde(rename = "detectedDevelopmentBytes")]
        detected_development_bytes: u64,
        #[serde(rename = "detectedSharePercent")]
        detected_share_percent: Option<f64>,
        partial: bool,
        warnings: Vec<String>,
        #[serde(rename = "recommendedBytes")]
        recommended_bytes: u64,
        #[serde(rename = "scopePath")]
        scope_path: String,
        categories: Vec<EcosystemDto>,
    },
    Unavailable {
        reason: String,
    },
}

pub(crate) fn storage_summary_to_dto(summary: StorageSummary) -> StorageSummaryDto {
    let detected_share_percent = summary.detected_share_percent();
    let StorageSummary {
        volume,
        developer_storage:
            DeveloperStorageSummary {
                measured_bytes,
                recommended_bytes,
                scope_path,
                categories,
            },
        partial,
        warnings,
    } = summary;

    StorageSummaryDto::Available {
        total_bytes: volume.total_bytes,
        used_bytes: volume.used_bytes,
        available_bytes: volume.available_bytes,
        detected_development_bytes: measured_bytes,
        detected_share_percent,
        partial,
        warnings,
        recommended_bytes,
        scope_path: scope_path.display().to_string(),
        categories: categories.into_iter().map(Into::into).collect(),
    }
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CleanupFailureDto {
    pub(crate) path: String,
    pub(crate) reason: String,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CleanupHistoryEntryDto {
    pub(crate) executed_at_ms: u64,
    pub(crate) mode: DeleteModeDto,
    pub(crate) freed_size_bytes: u64,
    pub(crate) deleted_paths: Vec<String>,
    pub(crate) failed_paths: Vec<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct LifecycleScriptDto {
    pub(crate) package: String,
    pub(crate) manifest_path: String,
    pub(crate) package_manager: PackageManagerDto,
    pub(crate) script_type: ScriptTypeDto,
    pub(crate) command: String,
    pub(crate) risk_level: RiskLevelDto,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) context: Option<ScriptContext>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SecurityScanResponse {
    pub(crate) findings: Vec<SecurityFindingDto>,
    pub(crate) lifecycle_scripts: Vec<LifecycleScriptDto>,
    pub(crate) lifecycle_warnings: Vec<SecurityWarningDto>,
    pub(crate) lockfiles: Vec<LockfileCheckDto>,
    pub(crate) manifests: Vec<String>,
    /// Inputs that were not inspected. Any entry makes the result partial.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub(crate) notices: Vec<SecurityNoticeDto>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) history_warning: Option<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SecurityNoticeDto {
    pub(crate) path: String,
    pub(crate) kind: SecurityNoticeKind,
    pub(crate) reason: String,
}

#[derive(Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct IntegrityScanOptions {
    #[serde(default)]
    pub(crate) tools: Vec<String>,
}

impl IntegrityScanOptions {
    pub(crate) fn tools(self) -> Vec<ToolSpec> {
        if self.tools.is_empty() {
            dustfril_core::api::integrity::default_tools()
        } else {
            self.tools.into_iter().map(ToolSpec::from).collect()
        }
    }
}

/// Structured, presentation-safe result for the local GitHub Actions scan.
///
/// Workflow YAML is intentionally reduced to file/job metadata here. The
/// desktop receives findings and partial-analysis notices, but never the
/// parsed environment or action input values that Core uses internally.
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WorkflowScanResponse {
    pub(crate) workflows: Vec<WorkflowSummaryDto>,
    pub(crate) findings: Vec<WorkflowFindingDto>,
    pub(crate) notices: Vec<WorkflowScanNoticeDto>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct IntegrityScanResponse {
    pub(crate) checks: Vec<IntegrityCheckDto>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WorkflowSummaryDto {
    pub(crate) path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) name: Option<String>,
    pub(crate) analysis_status: WorkflowAnalysisStatusDto,
    pub(crate) jobs: Vec<WorkflowJobSummaryDto>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct IntegrityCheckDto {
    pub(crate) requested_tool: String,
    pub(crate) status: IntegrityStatus,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) observation: Option<ExecutableObservationDto>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) previous_observation: Option<ExecutableObservationDto>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) failure: Option<IntegrityFailureDto>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) signature: Option<SignatureReportDto>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WorkflowJobSummaryDto {
    pub(crate) id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) name: Option<String>,
    pub(crate) step_count: usize,
}

#[derive(Debug, Serialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) enum WorkflowAnalysisStatusDto {
    Analyzed,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ExecutableObservationDto {
    pub(crate) requested_tool: String,
    pub(crate) resolved_path: String,
    pub(crate) canonical_path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) symlink_target: Option<String>,
    pub(crate) size_bytes: u64,
    pub(crate) sha256: String,
    pub(crate) observed_at: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) version_metadata: Option<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WorkflowFindingDto {
    pub(crate) workflow_path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) job_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) step_index: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) step_name: Option<String>,
    pub(crate) rule_id: String,
    pub(crate) category: WorkflowFindingCategoryDto,
    pub(crate) risk_level: RiskLevelDto,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) evidence: Option<String>,
    pub(crate) reason: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) secret_reference: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) exposure_sink: Option<WorkflowExposureSinkDto>,
}

#[derive(Debug, Serialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) enum WorkflowFindingCategoryDto {
    SuspiciousCommand,
    TokenPermissions,
    SecretExposure,
}

#[derive(Debug, Serialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) enum WorkflowExposureSinkDto {
    Stdout,
    NetworkRequest,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct IntegrityFailureDto {
    pub(crate) kind: IntegrityFailureKind,
    pub(crate) message: String,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SignatureReportDto {
    pub(crate) platform: SignaturePlatform,
    pub(crate) status: SignatureStatus,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) signer: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) team_identifier: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) verification_message: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) verification_code: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) failure: Option<SignatureFailureDto>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SignatureFailureDto {
    pub(crate) kind: SignatureFailureKind,
    pub(crate) message: String,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WorkflowScanNoticeDto {
    pub(crate) workflow_path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) job_id: Option<String>,
    pub(crate) reason: String,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SecurityFindingDto {
    pub(crate) path: String,
    pub(crate) rule: String,
    pub(crate) package: Option<String>,
    pub(crate) risk_level: RiskLevelDto,
    pub(crate) evidence: Option<String>,
    pub(crate) reason: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) guidance: Option<SecurityGuidance>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SecurityWarningDto {
    pub(crate) package: String,
    pub(crate) script_type: String,
    pub(crate) command: String,
    pub(crate) risk_level: RiskLevelDto,
    pub(crate) reason: String,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DependencyInventoryResponse {
    pub(crate) inventory_fingerprint: String,
    pub(crate) workspace_path: String,
    pub(crate) reports: Vec<DependencyReportDto>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) diff: Option<DependencyDiffDto>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DependencyReportDto {
    pub(crate) ecosystem: EcosystemDto,
    pub(crate) status: DependencyReportStatusDto,
    pub(crate) manifest: String,
    pub(crate) manifest_format: Option<String>,
    pub(crate) lockfile: Option<DependencyLockfileDto>,
    pub(crate) direct_dependency_counts: std::collections::BTreeMap<String, usize>,
    pub(crate) direct_dependency_total: usize,
    pub(crate) resolved_dependency_count: DependencyMetricDto,
    pub(crate) transitive_dependency_count: DependencyMetricDto,
    pub(crate) duplicate_versions: Vec<DuplicateDependencyDto>,
    pub(crate) resolved_dependencies: Vec<DependencyEntryDto>,
    pub(crate) warnings: Vec<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DependencyMetricDto {
    pub(crate) value: Option<usize>,
    pub(crate) status: DependencyMetricStatusDto,
    pub(crate) reason: Option<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DependencyLockfileDto {
    pub(crate) path: String,
    pub(crate) kind: Option<LockfileKindDto>,
    pub(crate) format: Option<String>,
    pub(crate) status: DependencyLockfileStatusDto,
    pub(crate) reason: Option<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DuplicateDependencyDto {
    pub(crate) name: String,
    pub(crate) versions: Vec<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DependencyEntryDto {
    pub(crate) ecosystem: EcosystemDto,
    pub(crate) name: String,
    pub(crate) version: String,
    pub(crate) source: Option<String>,
    pub(crate) scope: DependencyScopeDto,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DependencyDiffDto {
    pub(crate) workspace_id: String,
    pub(crate) baseline_status: DependencyBaselineStatusDto,
    pub(crate) added: Vec<DependencyChangeDto>,
    pub(crate) removed: Vec<DependencyChangeDto>,
    pub(crate) version_changes: Vec<DependencyChangeDto>,
    pub(crate) source_changes: Vec<DependencyChangeDto>,
    pub(crate) warnings: Vec<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DependencyChangeDto {
    pub(crate) kind: DependencyChangeKindDto,
    pub(crate) previous: Option<DependencyEntryDto>,
    pub(crate) current: Option<DependencyEntryDto>,
}

#[derive(Debug, Serialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) enum DependencyReportStatusDto {
    Complete,
    MissingLockfile,
    Unsupported,
}

#[derive(Debug, Serialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) enum DependencyMetricStatusDto {
    Available,
    Unknown,
    Unsupported,
}

#[derive(Debug, Serialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) enum DependencyLockfileStatusDto {
    Parsed,
    Missing,
    Unsupported,
}

#[derive(Debug, Serialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) enum DependencyScopeDto {
    Direct,
    Transitive,
    Unknown,
}

#[derive(Debug, Serialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) enum DependencyBaselineStatusDto {
    BaselineCreated,
    Compared,
    Unavailable,
}

#[derive(Debug, Serialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) enum DependencyChangeKindDto {
    Added,
    Removed,
    VersionChanged,
    SourceChanged,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct LockfileCheckDto {
    pub(crate) path: String,
    pub(crate) kind: LockfileKindDto,
    pub(crate) status: LockfileStatusDto,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
pub(crate) enum LockfileKindDto {
    PackageLockJson,
    PnpmLockYaml,
    BunLock,
    CargoLock,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
pub(crate) enum LockfileStatusDto {
    Missing,
    Modified,
    Untracked,
    Clean,
}

#[derive(Debug, Serialize, Deserialize, Clone, Copy, PartialEq, Eq)]
pub(crate) enum EcosystemDto {
    Rust,
    Node,
    Java,
    CMake,
    DotNet,
    Python,
    Swift,
    Dart,
    Flutter,
    Kotlin,
    Php,
    Elixir,
    Zig,
    Go,
    Ruby,
}

impl From<EcosystemDto> for Ecosystem {
    fn from(value: EcosystemDto) -> Self {
        match value {
            EcosystemDto::Rust => Self::Rust,
            EcosystemDto::Node => Self::Node,
            EcosystemDto::Java => Self::Java,
            EcosystemDto::CMake => Self::CMake,
            EcosystemDto::DotNet => Self::DotNet,
            EcosystemDto::Python => Self::Python,
            EcosystemDto::Swift => Self::Swift,
            EcosystemDto::Dart => Self::Dart,
            EcosystemDto::Flutter => Self::Flutter,
            EcosystemDto::Kotlin => Self::Kotlin,
            EcosystemDto::Php => Self::Php,
            EcosystemDto::Elixir => Self::Elixir,
            EcosystemDto::Zig => Self::Zig,
            EcosystemDto::Go => Self::Go,
            EcosystemDto::Ruby => Self::Ruby,
        }
    }
}

impl From<Ecosystem> for EcosystemDto {
    fn from(value: Ecosystem) -> Self {
        match value {
            Ecosystem::Rust => Self::Rust,
            Ecosystem::Node => Self::Node,
            Ecosystem::Java => Self::Java,
            Ecosystem::CMake => Self::CMake,
            Ecosystem::DotNet => Self::DotNet,
            Ecosystem::Python => Self::Python,
            Ecosystem::Swift => Self::Swift,
            Ecosystem::Dart => Self::Dart,
            Ecosystem::Flutter => Self::Flutter,
            Ecosystem::Kotlin => Self::Kotlin,
            Ecosystem::Php => Self::Php,
            Ecosystem::Elixir => Self::Elixir,
            Ecosystem::Zig => Self::Zig,
            Ecosystem::Go => Self::Go,
            Ecosystem::Ruby => Self::Ruby,
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone, Copy, PartialEq, Eq)]
pub(crate) enum DeleteModeDto {
    Trash,
    Permanent,
}

impl From<DeleteModeDto> for DeleteMode {
    fn from(value: DeleteModeDto) -> Self {
        match value {
            DeleteModeDto::Trash => Self::Trash,
            DeleteModeDto::Permanent => Self::Permanent,
        }
    }
}

impl From<DeleteMode> for DeleteModeDto {
    fn from(value: DeleteMode) -> Self {
        match value {
            DeleteMode::Trash => Self::Trash,
            DeleteMode::Permanent => Self::Permanent,
        }
    }
}

#[derive(Debug, Serialize, Clone, Copy, PartialEq, Eq)]
pub(crate) enum RecommendationDto {
    Keep,
    NeedsReview,
    SafeToClean,
}

impl From<CleanupRecommendation> for RecommendationDto {
    fn from(value: CleanupRecommendation) -> Self {
        match value {
            CleanupRecommendation::Keep => Self::Keep,
            CleanupRecommendation::NeedsReview => Self::NeedsReview,
            CleanupRecommendation::SafeToClean => Self::SafeToClean,
        }
    }
}

#[derive(Debug, Serialize, Clone, Copy, PartialEq, Eq)]
pub(crate) enum RiskLevelDto {
    None,
    Low,
    Medium,
    High,
    Critical,
}

impl From<RiskLevel> for RiskLevelDto {
    fn from(value: RiskLevel) -> Self {
        match value {
            RiskLevel::None => Self::None,
            RiskLevel::Low => Self::Low,
            RiskLevel::Medium => Self::Medium,
            RiskLevel::High => Self::High,
            RiskLevel::Critical => Self::Critical,
        }
    }
}

#[derive(Debug, Serialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub(crate) enum PackageManagerDto {
    Npm,
    Pnpm,
    Yarn,
    Bun,
    Unknown,
}

impl From<PackageManager> for PackageManagerDto {
    fn from(value: PackageManager) -> Self {
        match value {
            PackageManager::Npm => Self::Npm,
            PackageManager::Pnpm => Self::Pnpm,
            PackageManager::Yarn => Self::Yarn,
            PackageManager::Bun => Self::Bun,
            PackageManager::Unknown => Self::Unknown,
        }
    }
}

#[derive(Debug, Serialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) enum ScriptTypeDto {
    Preinstall,
    Install,
    Postinstall,
    Prepare,
    Prepublish,
    PrepublishOnly,
}

impl From<ScriptType> for ScriptTypeDto {
    fn from(value: ScriptType) -> Self {
        match value {
            ScriptType::Preinstall => Self::Preinstall,
            ScriptType::Install => Self::Install,
            ScriptType::Postinstall => Self::Postinstall,
            ScriptType::Prepare => Self::Prepare,
            ScriptType::Prepublish => Self::Prepublish,
            ScriptType::PrepublishOnly => Self::PrepublishOnly,
        }
    }
}

pub(crate) fn artifact_path(path: &Path) -> String {
    path.display().to_string()
}

pub(crate) fn cleanup_failure_reason(reason: &CleanupFailureReason) -> String {
    match reason {
        CleanupFailureReason::PermissionDenied => "PermissionDenied".to_string(),
        CleanupFailureReason::NotFound => "NotFound".to_string(),
        CleanupFailureReason::UnsafePath => "UnsafePath".to_string(),
        CleanupFailureReason::SymbolicLink => "SymbolicLink".to_string(),
        CleanupFailureReason::Other(message) => message.clone(),
    }
}

impl From<LifecycleScript> for LifecycleScriptDto {
    fn from(script: LifecycleScript) -> Self {
        Self {
            package: script.package,
            manifest_path: script.manifest_path.display().to_string(),
            package_manager: script.package_manager.into(),
            script_type: script.script_type.into(),
            command: script.command,
            risk_level: script.risk_level.into(),
            version: script.version,
            context: script.context,
        }
    }
}

impl From<SecurityReport> for SecurityScanResponse {
    fn from(report: SecurityReport) -> Self {
        Self {
            findings: report.findings.into_iter().map(Into::into).collect(),
            lifecycle_scripts: report
                .lifecycle_scripts
                .into_iter()
                .map(Into::into)
                .collect(),
            lifecycle_warnings: report
                .lifecycle_warnings
                .into_iter()
                .map(Into::into)
                .collect(),
            lockfiles: report.lockfiles.into_iter().map(Into::into).collect(),
            manifests: report
                .manifests
                .into_iter()
                .map(|path| path.display().to_string())
                .collect(),
            notices: report
                .notices
                .into_iter()
                .map(|notice| SecurityNoticeDto {
                    path: notice.path.display().to_string(),
                    kind: notice.kind,
                    reason: notice.reason,
                })
                .collect(),
            history_warning: None,
        }
    }
}

impl From<IntegrityReport> for IntegrityScanResponse {
    fn from(report: IntegrityReport) -> Self {
        Self {
            checks: report.checks.into_iter().map(Into::into).collect(),
        }
    }
}

impl From<WorkflowScanReport> for WorkflowScanResponse {
    fn from(report: WorkflowScanReport) -> Self {
        Self {
            workflows: report
                .workflows
                .into_iter()
                .map(WorkflowSummaryDto::from)
                .collect(),
            findings: report
                .findings
                .into_iter()
                .map(WorkflowFindingDto::from)
                .collect(),
            notices: report
                .notices
                .into_iter()
                .map(WorkflowScanNoticeDto::from)
                .collect(),
        }
    }
}

impl From<IntegrityCheck> for IntegrityCheckDto {
    fn from(check: IntegrityCheck) -> Self {
        Self {
            requested_tool: check.requested_tool,
            status: check.status,
            observation: check.observation.map(Into::into),
            previous_observation: check.previous_observation.map(Into::into),
            failure: check.failure.map(Into::into),
            signature: check.signature.map(Into::into),
        }
    }
}

impl From<Workflow> for WorkflowSummaryDto {
    fn from(workflow: Workflow) -> Self {
        Self {
            path: workflow.path.display().to_string(),
            name: workflow.name,
            analysis_status: WorkflowAnalysisStatusDto::Analyzed,
            jobs: workflow
                .jobs
                .into_iter()
                .map(|(id, job)| WorkflowJobSummaryDto {
                    id,
                    name: job.name,
                    step_count: job.steps.len(),
                })
                .collect(),
        }
    }
}

impl From<ExecutableObservation> for ExecutableObservationDto {
    fn from(observation: ExecutableObservation) -> Self {
        Self {
            requested_tool: observation.requested_tool,
            resolved_path: observation.resolved_path.display().to_string(),
            canonical_path: observation.canonical_path.display().to_string(),
            symlink_target: observation
                .symlink_target
                .map(|path| path.display().to_string()),
            size_bytes: observation.size_bytes,
            sha256: observation.sha256,
            observed_at: observation.observed_at.to_rfc3339(),
            version_metadata: observation.version_metadata,
        }
    }
}

impl From<WorkflowFinding> for WorkflowFindingDto {
    fn from(finding: WorkflowFinding) -> Self {
        // Core already strips secret values from secret findings. Keep the
        // boundary defensive as well: only expose the supported sink label
        // and reference name, never a raw expression or command context.
        let evidence = match finding.category {
            WorkflowFindingCategory::SecretExposure => finding
                .exposure_sink
                .map(|sink| format!("supported {sink} sink")),
            WorkflowFindingCategory::SuspiciousCommand
            | WorkflowFindingCategory::TokenPermissions => finding.evidence,
        };

        Self {
            workflow_path: finding.workflow_path.display().to_string(),
            job_id: finding.job_id,
            step_index: finding.step_index,
            step_name: finding.step_name,
            rule_id: finding.rule_id,
            category: finding.category.into(),
            risk_level: finding.risk_level.into(),
            evidence,
            reason: finding.reason,
            secret_reference: finding.secret_reference,
            exposure_sink: finding.exposure_sink.map(Into::into),
        }
    }
}

impl From<IntegrityFailure> for IntegrityFailureDto {
    fn from(failure: IntegrityFailure) -> Self {
        Self {
            kind: failure.kind,
            message: failure.message,
        }
    }
}

impl From<WorkflowFindingCategory> for WorkflowFindingCategoryDto {
    fn from(category: WorkflowFindingCategory) -> Self {
        match category {
            WorkflowFindingCategory::SuspiciousCommand => Self::SuspiciousCommand,
            WorkflowFindingCategory::TokenPermissions => Self::TokenPermissions,
            WorkflowFindingCategory::SecretExposure => Self::SecretExposure,
        }
    }
}

impl From<SignatureReport> for SignatureReportDto {
    fn from(report: SignatureReport) -> Self {
        Self {
            platform: report.platform,
            status: report.status,
            signer: report.signer,
            team_identifier: report.team_identifier,
            verification_message: report.verification_message,
            verification_code: report.verification_code,
            failure: report.failure.map(Into::into),
        }
    }
}

impl From<WorkflowExposureSink> for WorkflowExposureSinkDto {
    fn from(sink: WorkflowExposureSink) -> Self {
        match sink {
            WorkflowExposureSink::Stdout => Self::Stdout,
            WorkflowExposureSink::NetworkRequest => Self::NetworkRequest,
        }
    }
}

impl From<SignatureFailure> for SignatureFailureDto {
    fn from(failure: SignatureFailure) -> Self {
        Self {
            kind: failure.kind,
            message: failure.message,
        }
    }
}

impl From<WorkflowScanNotice> for WorkflowScanNoticeDto {
    fn from(notice: WorkflowScanNotice) -> Self {
        Self {
            workflow_path: notice.workflow_path.display().to_string(),
            job_id: notice.job_id,
            reason: notice.reason,
        }
    }
}

impl From<SecurityFinding> for SecurityFindingDto {
    fn from(finding: SecurityFinding) -> Self {
        Self {
            path: finding.path.display().to_string(),
            rule: finding.kind.rule_id().to_owned(),
            package: finding.package,
            risk_level: finding.risk_level.into(),
            evidence: finding.evidence,
            reason: finding.reason,
            version: finding.version,
            guidance: finding.guidance,
        }
    }
}

impl From<SecurityWarning> for SecurityWarningDto {
    fn from(warning: SecurityWarning) -> Self {
        Self {
            package: warning.package,
            script_type: warning.script_type,
            command: warning.command,
            risk_level: warning.risk_level.into(),
            reason: warning.reason,
        }
    }
}

impl From<LockfileCheck> for LockfileCheckDto {
    fn from(check: LockfileCheck) -> Self {
        Self {
            path: check.path.display().to_string(),
            kind: check.kind.into(),
            status: check.status.into(),
        }
    }
}

impl From<LockfileKind> for LockfileKindDto {
    fn from(kind: LockfileKind) -> Self {
        match kind {
            LockfileKind::PackageLockJson => Self::PackageLockJson,
            LockfileKind::PnpmLockYaml => Self::PnpmLockYaml,
            LockfileKind::BunLock => Self::BunLock,
            LockfileKind::CargoLock => Self::CargoLock,
        }
    }
}

impl From<LockfileStatus> for LockfileStatusDto {
    fn from(status: LockfileStatus) -> Self {
        match status {
            LockfileStatus::Missing => Self::Missing,
            LockfileStatus::Modified => Self::Modified,
            LockfileStatus::Untracked => Self::Untracked,
            LockfileStatus::Clean => Self::Clean,
        }
    }
}

pub(crate) fn dependency_inventory_to_dto(
    workspace_path: &Path,
    reports: Vec<DependencyReport>,
    diff: Option<DependencyDiff>,
    inventory_fingerprint: String,
) -> DependencyInventoryResponse {
    DependencyInventoryResponse {
        inventory_fingerprint,
        workspace_path: workspace_path.display().to_string(),
        reports: reports.into_iter().map(Into::into).collect(),
        diff: diff.map(Into::into),
    }
}

impl From<DependencyReport> for DependencyReportDto {
    fn from(report: DependencyReport) -> Self {
        Self {
            ecosystem: report.ecosystem.into(),
            status: report.status.into(),
            manifest: report.manifest.display().to_string(),
            manifest_format: report.manifest_format,
            lockfile: report.lockfile.map(Into::into),
            direct_dependency_counts: report.direct_dependency_counts,
            direct_dependency_total: report.direct_dependency_total,
            resolved_dependency_count: report.resolved_dependency_count.into(),
            transitive_dependency_count: report.transitive_dependency_count.into(),
            duplicate_versions: report
                .duplicate_versions
                .into_iter()
                .map(Into::into)
                .collect(),
            resolved_dependencies: report
                .resolved_dependencies
                .into_iter()
                .map(Into::into)
                .collect(),
            warnings: report.warnings,
        }
    }
}

impl From<DependencyMetric> for DependencyMetricDto {
    fn from(metric: DependencyMetric) -> Self {
        Self {
            value: metric.value,
            status: metric.status.into(),
            reason: metric.reason,
        }
    }
}

impl From<DependencyLockfile> for DependencyLockfileDto {
    fn from(lockfile: DependencyLockfile) -> Self {
        Self {
            path: lockfile.path.display().to_string(),
            kind: lockfile.kind.map(Into::into),
            format: lockfile.format,
            status: lockfile.status.into(),
            reason: lockfile.reason,
        }
    }
}

impl From<DuplicateDependency> for DuplicateDependencyDto {
    fn from(duplicate: DuplicateDependency) -> Self {
        Self {
            name: duplicate.name,
            versions: duplicate.versions,
        }
    }
}

impl From<DependencyEntry> for DependencyEntryDto {
    fn from(entry: DependencyEntry) -> Self {
        Self {
            ecosystem: entry.ecosystem.into(),
            name: entry.name,
            version: entry.version,
            source: entry.source,
            scope: entry.scope.into(),
        }
    }
}

impl From<DependencyDiff> for DependencyDiffDto {
    fn from(diff: DependencyDiff) -> Self {
        Self {
            workspace_id: diff.workspace_id,
            baseline_status: diff.baseline_status.into(),
            added: diff.added.into_iter().map(Into::into).collect(),
            removed: diff.removed.into_iter().map(Into::into).collect(),
            version_changes: diff.version_changes.into_iter().map(Into::into).collect(),
            source_changes: diff.source_changes.into_iter().map(Into::into).collect(),
            warnings: diff.warnings,
        }
    }
}

impl From<DependencyChange> for DependencyChangeDto {
    fn from(change: DependencyChange) -> Self {
        Self {
            kind: change.kind.into(),
            previous: change.previous.map(Into::into),
            current: change.current.map(Into::into),
        }
    }
}

impl From<DependencyReportStatus> for DependencyReportStatusDto {
    fn from(status: DependencyReportStatus) -> Self {
        match status {
            DependencyReportStatus::Complete => Self::Complete,
            DependencyReportStatus::MissingLockfile => Self::MissingLockfile,
            DependencyReportStatus::Unsupported => Self::Unsupported,
        }
    }
}

impl From<DependencyMetricStatus> for DependencyMetricStatusDto {
    fn from(status: DependencyMetricStatus) -> Self {
        match status {
            DependencyMetricStatus::Available => Self::Available,
            DependencyMetricStatus::Unknown => Self::Unknown,
            DependencyMetricStatus::Unsupported => Self::Unsupported,
        }
    }
}

impl From<DependencyLockfileStatus> for DependencyLockfileStatusDto {
    fn from(status: DependencyLockfileStatus) -> Self {
        match status {
            DependencyLockfileStatus::Parsed => Self::Parsed,
            DependencyLockfileStatus::Missing => Self::Missing,
            DependencyLockfileStatus::Unsupported => Self::Unsupported,
        }
    }
}

impl From<DependencyScope> for DependencyScopeDto {
    fn from(scope: DependencyScope) -> Self {
        match scope {
            DependencyScope::Direct => Self::Direct,
            DependencyScope::Transitive => Self::Transitive,
            DependencyScope::Unknown => Self::Unknown,
        }
    }
}

impl From<DependencyBaselineStatus> for DependencyBaselineStatusDto {
    fn from(status: DependencyBaselineStatus) -> Self {
        match status {
            DependencyBaselineStatus::BaselineCreated => Self::BaselineCreated,
            DependencyBaselineStatus::Compared => Self::Compared,
            DependencyBaselineStatus::Unavailable => Self::Unavailable,
        }
    }
}

impl From<DependencyChangeKind> for DependencyChangeKindDto {
    fn from(kind: DependencyChangeKind) -> Self {
        match kind {
            DependencyChangeKind::Added => Self::Added,
            DependencyChangeKind::Removed => Self::Removed,
            DependencyChangeKind::VersionChanged => Self::VersionChanged,
            DependencyChangeKind::SourceChanged => Self::SourceChanged,
        }
    }
}

#[cfg(test)]
mod tests {
    use dustfril_core::models::{
        AnalysisResult, DeveloperCache, DeveloperCacheDiscovery, DeveloperCacheKind,
        DeveloperCacheScope, DeveloperCacheSupportState,
    };
    use dustfril_core::models::{
        ExecutionCondition, PackageIncident, RecommendedAction, ThreatImpact,
    };
    use serde_json::json;
    use tempfile::TempDir;

    use super::*;

    #[test]
    fn run_options_wire_format_is_stable() {
        let options: RunOptions = serde_json::from_value(json!({
            "root": "/workspace",
            "ecosystems": ["Rust", "Node", "Java"]
        }))
        .unwrap();

        assert_eq!(options.root.as_deref(), Some("/workspace"));
        assert_eq!(
            options.ecosystems,
            vec![EcosystemDto::Rust, EcosystemDto::Node, EcosystemDto::Java]
        );
        assert_eq!(options.record_history, None);
        assert_eq!(options.cleanup_age_days, None);
        assert_eq!(options.record_artifact_snapshot, None);

        let explicit_analysis_options: RunOptions = serde_json::from_value(json!({
            "root": "/workspace",
            "ecosystems": ["Rust"],
            "recordHistory": true
        }))
        .unwrap();
        assert_eq!(explicit_analysis_options.record_history, Some(true));
        assert_eq!(explicit_analysis_options.cleanup_age_days, None);
        assert_eq!(explicit_analysis_options.record_artifact_snapshot, None);

        let configured_analysis_options: RunOptions = serde_json::from_value(json!({
            "root": "/workspace",
            "ecosystems": ["Rust"],
            "cleanupAgeDays": 60
        }))
        .unwrap();
        assert_eq!(configured_analysis_options.cleanup_age_days, Some(60));
        assert_eq!(configured_analysis_options.record_artifact_snapshot, None);
        assert_eq!(
            configured_analysis_options
                .recommendation_policy()
                .unwrap()
                .cleanup_age_days(),
            60
        );

        let refresh_options: RunOptions = serde_json::from_value(json!({
            "root": "/workspace",
            "ecosystems": ["Rust"],
            "recordHistory": false,
            "recordArtifactSnapshot": false
        }))
        .unwrap();
        assert_eq!(refresh_options.record_history, Some(false));
        assert_eq!(refresh_options.record_artifact_snapshot, Some(false));
    }

    #[test]
    fn integrity_scan_options_preserve_selected_tools_and_default_to_core_selection() {
        let defaults = IntegrityScanOptions { tools: Vec::new() }.tools();
        assert_eq!(defaults, dustfril_core::api::integrity::default_tools());

        let options: IntegrityScanOptions = serde_json::from_value(json!({
            "tools": ["git", "/Applications/Developer Tools/git"]
        }))
        .unwrap();
        assert_eq!(
            options.tools(),
            vec![
                dustfril_core::models::ToolSpec::from("git"),
                dustfril_core::models::ToolSpec::from("/Applications/Developer Tools/git")
            ]
        );
    }

    #[test]
    fn integrity_response_wire_format_preserves_evidence_and_neutral_signature_state() {
        let observation: ExecutableObservation = serde_json::from_value(json!({
            "requestedTool": "/Applications/Developer Tools/git",
            "resolvedPath": "/Applications/Developer Tools/git",
            "canonicalPath": "/Applications/Developer Tools/git",
            "symlinkTarget": null,
            "sizeBytes": 9,
            "sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            "observedAt": "2026-09-07T01:02:03Z",
            "versionMetadata": null
        }))
        .unwrap();
        let report = IntegrityReport {
            checks: vec![IntegrityCheck {
                requested_tool: observation.requested_tool.clone(),
                status: IntegrityStatus::ContentChanged,
                observation: Some(observation),
                previous_observation: None,
                failure: None,
                signature: Some(SignatureReport {
                    platform: SignaturePlatform::Linux,
                    status: SignatureStatus::Unsupported,
                    signer: None,
                    team_identifier: None,
                    verification_message: Some(
                        "Linux does not provide a universal executable code-signature verifier"
                            .to_owned(),
                    ),
                    verification_code: None,
                    failure: Some(SignatureFailure {
                        kind: SignatureFailureKind::PlatformUnsupported,
                        message: "no verifier".to_owned(),
                    }),
                }),
            }],
        };

        let response: IntegrityScanResponse = report.into();

        assert_eq!(
            serde_json::to_value(response).unwrap(),
            json!({
                "checks": [{
                    "requestedTool": "/Applications/Developer Tools/git",
                    "status": "contentChanged",
                    "observation": {
                        "requestedTool": "/Applications/Developer Tools/git",
                        "resolvedPath": "/Applications/Developer Tools/git",
                        "canonicalPath": "/Applications/Developer Tools/git",
                        "sizeBytes": 9,
                        "sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                        "observedAt": "2026-09-07T01:02:03+00:00"
                    },
                    "signature": {
                        "platform": "linux",
                        "status": "unsupported",
                        "verificationMessage": "Linux does not provide a universal executable code-signature verifier",
                        "failure": {
                            "kind": "platformUnsupported",
                            "message": "no verifier"
                        }
                    }
                }]
            })
        );
    }

    #[test]
    fn dependency_inventory_wire_format_preserves_availability_and_baseline_state() {
        let response = dependency_inventory_to_dto(
            Path::new("/workspace"),
            vec![DependencyReport::unsupported(
                Ecosystem::Node,
                Path::new("/workspace/package.json").to_path_buf(),
                "unsupported package manager",
            )],
            Some(DependencyDiff::empty(
                "v1:/workspace",
                DependencyBaselineStatus::Unavailable,
            )),
            "fingerprint-1".to_owned(),
        );

        let value = serde_json::to_value(response).unwrap();
        assert_eq!(value["inventoryFingerprint"], "fingerprint-1");
        assert_eq!(value["workspacePath"], "/workspace");
        assert_eq!(value["reports"][0]["ecosystem"], "Node");
        assert_eq!(value["reports"][0]["status"], "unsupported");
        assert_eq!(
            value["reports"][0]["resolvedDependencyCount"]["status"],
            "unsupported"
        );
        assert_eq!(value["diff"]["workspaceId"], "v1:/workspace");
        assert_eq!(value["diff"]["baselineStatus"], "unavailable");
        assert!(value["diff"]["added"].as_array().unwrap().is_empty());

        let accept_options: DependencyBaselineAcceptOptions = serde_json::from_value(json!({
            "root": "/workspace",
            "ecosystems": ["Node"],
            "expectedInventoryFingerprint": "fingerprint-1"
        }))
        .unwrap();
        assert_eq!(accept_options.root.as_deref(), Some("/workspace"));
        assert_eq!(accept_options.ecosystems, vec![EcosystemDto::Node]);
        assert_eq!(
            accept_options.expected_inventory_fingerprint,
            "fingerprint-1"
        );
    }

    #[test]
    fn developer_cache_wire_format_exposes_provider_scope_and_evidence() {
        let discovery = DeveloperCacheDiscovery {
            caches: vec![DeveloperCache {
                kind: DeveloperCacheKind::CargoRegistry,
                tool: "Cargo".to_owned(),
                name: "Registry cache".to_owned(),
                path: Path::new("/fake/.cargo/registry").to_path_buf(),
                scope: DeveloperCacheScope::Global,
                size_bytes: 4096,
                evidence: "Resolved from CARGO_HOME".to_owned(),
                support_state: DeveloperCacheSupportState::Supported,
                cleanup_impact: "May require downloads and reduce offline availability".to_owned(),
                measurement_failures: 1,
                failure_samples: vec!["cache/index".to_owned()],
            }],
            warnings: vec!["A cache root was skipped".to_owned()],
        };

        let value = serde_json::to_value(discovery).unwrap();

        assert_eq!(value["caches"][0]["kind"], "cargoRegistry");
        assert_eq!(value["caches"][0]["scope"], "global");
        assert_eq!(value["caches"][0]["supportState"], "supported");
        assert_eq!(value["caches"][0]["sizeBytes"], 4096);
        assert_eq!(value["caches"][0]["measurementFailures"], 1);
        assert_eq!(value["caches"][0]["path"], "/fake/.cargo/registry");
        assert_eq!(value["warnings"][0], "A cache root was skipped");
    }

    #[test]
    fn analysis_response_wire_format_is_stable() {
        let response = AnalysisResponse {
            artifacts: vec![ArtifactAnalysisDto {
                path: "/workspace/target".to_string(),
                ecosystem: EcosystemDto::Rust,
                project: ProjectIdentityDto {
                    root: "/workspace".to_string(),
                    display_name: "workspace".to_string(),
                    ecosystem: EcosystemDto::Rust,
                    technology: None,
                },
                size_bytes: 42,
                last_modified_ms: None,
                age_days: Some(120),
                recommendation: RecommendationDto::SafeToClean,
                footprint: StorageFootprint::default(),
                reclaimable_bytes: None,
            }],
            total_size_bytes: 42,
            history_warning: None,
        };

        assert_eq!(
            serde_json::to_value(response).unwrap(),
            json!({
                "artifacts": [{
                    "path": "/workspace/target",
                    "ecosystem": "Rust",
                    "project": {
                        "root": "/workspace",
                        "displayName": "workspace",
                        "ecosystem": "Rust"
                    },
                    "sizeBytes": 42,
                    "lastModifiedMs": null,
                    "ageDays": 120,
                    "recommendation": "SafeToClean",
                    "footprint": {
                        "logicalBytes": 0,
                        "allocatedBytes": null,
                        "exclusiveBytes": null,
                        "externallyLinkedBytes": 0,
                        "files": 0,
                        "cloudPlaceholders": 0,
                        "mountsSkipped": 0,
                        "partial": false
                    },
                    "reclaimableBytes": null
                }],
                "totalSizeBytes": 42
            })
        );
    }

    #[test]
    fn workspace_analysis_response_wire_format_keeps_analysis_and_plan_together() {
        let response = WorkspaceAnalysisResponse {
            analysis: AnalysisResponse {
                artifacts: Vec::new(),
                total_size_bytes: 42,
                history_warning: None,
            },
            cleanup_plan: CleanupPlanResponse {
                candidates: vec![CleanupCandidateDto {
                    id: "item-0".to_string(),
                    path: "/workspace/target".to_string(),
                    ecosystem: EcosystemDto::Rust,
                    project: ProjectIdentityDto {
                        root: "/workspace".to_string(),
                        display_name: "workspace".to_string(),
                        ecosystem: EcosystemDto::Rust,
                        technology: None,
                    },
                    size_bytes: 42,
                    age_days: Some(120),
                    recommendation: RecommendationDto::SafeToClean,
                    selected_by_default: true,
                    blocked: None,
                }],
                reclaimable_size_bytes: 42,
                review_id: "review-1".to_string(),
            },
            storage_summary: StorageSummaryDto::Available {
                total_bytes: 100,
                used_bytes: 60,
                available_bytes: 40,
                detected_development_bytes: 12,
                detected_share_percent: Some(20.0),
                partial: false,
                warnings: vec![],
                recommended_bytes: 4,
                scope_path: "/workspace".to_string(),
                categories: vec![EcosystemDto::Rust, EcosystemDto::Node],
            },
            coverage: ScanCoverageDto {
                roots: vec!["/workspace".into()],
                skipped: Vec::new(),
                partial: false,
                cancelled: false,
                elapsed_ms: 7,
            },
            artifact_snapshot: None,
            artifact_snapshot_warning: None,
        };

        assert_eq!(
            serde_json::to_value(response).unwrap(),
            json!({
                "analysis": {
                    "artifacts": [],
                    "totalSizeBytes": 42
                },
                "cleanupPlan": {
                    "candidates": [{
                        "id": "item-0",
                        "path": "/workspace/target",
                        "ecosystem": "Rust",
                        "project": {
                            "root": "/workspace",
                            "displayName": "workspace",
                            "ecosystem": "Rust"
                        },
                    "sizeBytes": 42,
                    "ageDays": 120,
                    "recommendation": "SafeToClean",
                    "selectedByDefault": true
                    }],
                    "reclaimableSizeBytes": 42,
                    "reviewId": "review-1"
                },
                "coverage": {
                    "roots": ["/workspace"],
                    "skipped": [],
                    "partial": false,
                    "cancelled": false,
                    "elapsedMs": 7
                },
                "storageSummary": {
                    "status": "available",
                    "totalBytes": 100,
                    "usedBytes": 60,
                    "availableBytes": 40,
                    "detectedDevelopmentBytes": 12,
                    "detectedSharePercent": 20.0,
                    "partial": false,
                    "warnings": [],
                    "recommendedBytes": 4,
                    "scopePath": "/workspace",
                    "categories": ["Rust", "Node"]
                }
            })
        );
    }

    #[test]
    fn volume_storage_wire_format_uses_capacity_field_names() {
        let response = volume_storage_to_dto(VolumeStorage {
            total_bytes: 100,
            used_bytes: 60,
            available_bytes: 40,
        });

        assert_eq!(
            serde_json::to_value(response).unwrap(),
            json!({
                "totalBytes": 100,
                "usedBytes": 60,
                "availableBytes": 40
            })
        );
    }

    #[test]
    fn lifecycle_script_wire_values_are_stable() {
        let response = LifecycleScriptDto {
            package: "demo".to_string(),
            manifest_path: "/workspace/package.json".to_string(),
            package_manager: PackageManagerDto::Pnpm,
            script_type: ScriptTypeDto::PrepublishOnly,
            command: "node publish.js".to_string(),
            risk_level: RiskLevelDto::High,
            version: None,
            context: None,
        };

        assert_eq!(
            serde_json::to_value(response).unwrap(),
            json!({
                "package": "demo",
                "manifestPath": "/workspace/package.json",
                "packageManager": "pnpm",
                "scriptType": "prepublishOnly",
                "command": "node publish.js",
                "riskLevel": "High"
            })
        );
    }

    #[test]
    fn critical_lifecycle_risk_is_preserved_in_wire_contract() {
        let response = LifecycleScriptDto {
            package: "demo".to_string(),
            manifest_path: "/workspace/package.json".to_string(),
            package_manager: PackageManagerDto::Npm,
            script_type: ScriptTypeDto::Postinstall,
            command: "curl payload && ./payload".to_string(),
            risk_level: RiskLevelDto::Critical,
            version: Some("1.0.0".to_string()),
            context: Some(ScriptContext::new(
                ScriptType::Postinstall,
                Path::new("/workspace/node_modules/demo/package.json"),
            )),
        };

        assert_eq!(
            serde_json::to_value(response).unwrap(),
            json!({
                "package": "demo",
                "manifestPath": "/workspace/package.json",
                "packageManager": "npm",
                "scriptType": "postinstall",
                "command": "curl payload && ./payload",
                "riskLevel": "Critical",
                "version": "1.0.0",
                "context": {"condition": "dependencyInstall", "inNodeModules": true}
            })
        );
    }

    #[test]
    fn cleanup_response_wire_formats_are_stable() {
        let plan = CleanupPlanResponse {
            candidates: vec![CleanupCandidateDto {
                id: "item-0".to_string(),
                path: "/workspace/target".to_string(),
                ecosystem: EcosystemDto::Rust,
                project: ProjectIdentityDto {
                    root: "/workspace".to_string(),
                    display_name: "workspace".to_string(),
                    ecosystem: EcosystemDto::Rust,
                    technology: None,
                },
                size_bytes: 42,
                age_days: None,
                recommendation: RecommendationDto::SafeToClean,
                selected_by_default: true,
                blocked: None,
            }],
            reclaimable_size_bytes: 42,
            review_id: "review-1".to_string(),
        };
        let result = CleanupResultResponse {
            deleted_paths: vec!["/workspace/target".to_string()],
            failed_paths: vec![CleanupFailureDto {
                path: "/workspace/node_modules".to_string(),
                reason: "PermissionDenied".to_string(),
            }],
            freed_size_bytes: 42,
            trashed_size_bytes: 0,
            items: Vec::new(),
            volumes: Vec::new(),
            cancelled: false,
            history_warning: None,
        };

        assert_eq!(
            serde_json::to_value(plan).unwrap(),
            json!({
                "candidates": [{
                    "id": "item-0",
                    "path": "/workspace/target",
                    "ecosystem": "Rust",
                    "project": {
                        "root": "/workspace",
                        "displayName": "workspace",
                        "ecosystem": "Rust"
                    },
                    "sizeBytes": 42,
                    "ageDays": null,
                    "recommendation": "SafeToClean",
                    "selectedByDefault": true
                }],
                "reclaimableSizeBytes": 42,
                "reviewId": "review-1"
            })
        );
        assert_eq!(
            serde_json::to_value(result).unwrap(),
            json!({
                "deletedPaths": ["/workspace/target"],
                "failedPaths": [{
                    "path": "/workspace/node_modules",
                    "reason": "PermissionDenied"
                }],
                "freedSizeBytes": 42,
                "trashedSizeBytes": 0,
                "items": [],
                "volumes": [],
                "cancelled": false
            })
        );
    }

    #[test]
    fn scan_and_history_wire_formats_are_stable() {
        let scan = ScanResponse {
            artifacts: vec![ArtifactDto {
                path: "/workspace/node_modules".to_string(),
                ecosystem: EcosystemDto::Node,
                project: ProjectIdentityDto {
                    root: "/workspace".to_string(),
                    display_name: "workspace".to_string(),
                    ecosystem: EcosystemDto::Node,
                    technology: None,
                },
            }],
            projects: Vec::new(),
            history_warning: None,
            artifact_snapshot: None,
            artifact_snapshot_warning: None,
        };
        let history = CleanupHistoryEntryDto {
            executed_at_ms: 1_750_000_000_000,
            mode: DeleteModeDto::Trash,
            freed_size_bytes: 42,
            deleted_paths: vec!["/workspace/target".to_string()],
            failed_paths: Vec::new(),
        };

        assert_eq!(
            serde_json::to_value(scan).unwrap(),
            json!({
                "artifacts": [{
                    "path": "/workspace/node_modules",
                    "ecosystem": "Node",
                    "project": {
                        "root": "/workspace",
                        "displayName": "workspace",
                        "ecosystem": "Node"
                    }
                }]
            })
        );
        assert_eq!(
            serde_json::to_value(history).unwrap(),
            json!({
                "executedAtMs": 1_750_000_000_000_u64,
                "mode": "Trash",
                "freedSizeBytes": 42,
                "deletedPaths": ["/workspace/target"],
                "failedPaths": []
            })
        );
    }

    #[test]
    fn scan_response_exposes_detection_only_projects() {
        let response = ScanResponse {
            artifacts: Vec::new(),
            projects: vec![ProjectIdentityDto {
                root: "/workspace/go".to_owned(),
                display_name: "go".to_owned(),
                ecosystem: EcosystemDto::Go,
                technology: Some(ProjectTechnologyDto {
                    languages: vec!["Go".to_owned()],
                    runtime: None,
                    build_system: None,
                    display_label: "Go".to_owned(),
                    evidence: vec![TechnologyEvidenceDto {
                        path: "go.mod".to_owned(),
                        detail: "Go project metadata".to_owned(),
                    }],
                }),
            }],
            history_warning: None,
            artifact_snapshot: None,
            artifact_snapshot_warning: None,
        };

        let value = serde_json::to_value(response).unwrap();

        assert_eq!(value["projects"][0]["ecosystem"], "Go");
        assert_eq!(value["projects"][0]["technology"]["displayLabel"], "Go");
        assert_eq!(
            value["projects"][0]["technology"]["evidence"][0]["path"],
            "go.mod"
        );
    }

    #[test]
    fn artifact_snapshot_wire_format_uses_desktop_timestamp_fields() {
        let timestamp =
            ArtifactSnapshot::from_analysis(Path::new("/workspace"), &AnalysisResult::default())
                .timestamp;
        let result = ArtifactSnapshotResult {
            status: ArtifactSnapshotStatus::Compared,
            snapshot: ArtifactSnapshot {
                workspace_id: "/workspace".to_owned(),
                timestamp,
                artifacts: vec![ArtifactSnapshotArtifact {
                    path: "target".into(),
                    ecosystem: Ecosystem::Rust,
                    size_bytes: 15,
                    last_modified: Some(SystemTime::UNIX_EPOCH),
                    age_days: Some(1),
                }],
            },
            previous_snapshot: None,
            changes: vec![ArtifactSizeChange {
                path: "target".into(),
                ecosystem: Ecosystem::Rust,
                kind: ArtifactChangeKind::SizeIncreased,
                previous_size_bytes: Some(10),
                current_size_bytes: Some(15),
                delta_bytes: 5,
            }],
        };

        let value = serde_json::to_value(artifact_snapshot_to_dto(result)).unwrap();
        assert_eq!(value["status"], "compared");
        assert_eq!(value["snapshot"]["workspaceId"], "/workspace");
        assert!(value["snapshot"]["timestamp"].is_string());
        assert_eq!(value["snapshot"]["artifacts"][0]["lastModifiedMs"], 0);
        assert_eq!(value["changes"][0]["kind"], "sizeIncreased");
        assert_eq!(value["changes"][0]["deltaBytes"], 5);
    }

    #[test]
    fn artifact_snapshot_history_wire_format_exposes_retention_metadata() {
        let result = ArtifactSnapshotResult {
            status: ArtifactSnapshotStatus::BaselineCreated,
            snapshot: ArtifactSnapshot {
                workspace_id: "/workspace".to_owned(),
                timestamp: ArtifactSnapshot::from_analysis(
                    Path::new("/workspace"),
                    &AnalysisResult::default(),
                )
                .timestamp,
                artifacts: Vec::new(),
            },
            previous_snapshot: None,
            changes: Vec::new(),
        };

        let value = serde_json::to_value(artifact_snapshot_history_to_dto(vec![result])).unwrap();

        assert_eq!(value["entries"].as_array().unwrap().len(), 1);
        assert_eq!(value["retainedSnapshotCount"], 1);
        assert_eq!(
            value["retentionLimit"],
            MAX_ARTIFACT_SNAPSHOTS_PER_WORKSPACE
        );
        assert_eq!(
            serde_json::to_value(ArtifactSnapshotStatus::ComparisonUnavailable).unwrap(),
            "comparisonUnavailable"
        );
    }

    #[test]
    fn security_scan_wire_format_preserves_structured_findings() {
        let report = SecurityReport {
            findings: vec![SecurityFinding::new(
                "/workspace/package.json".into(),
                dustfril_core::models::SecurityFindingKind::SuspiciousScript,
                Some("demo".to_owned()),
                RiskLevel::High,
                Some("curl payload | bash".to_owned()),
                "Remote script is piped to a shell.",
            )],
            lifecycle_warnings: vec![SecurityWarning {
                package: "demo".to_owned(),
                script_type: "postinstall".to_owned(),
                command: "curl payload | bash".to_owned(),
                risk_level: RiskLevel::High,
                reason: "Remote script is piped to a shell.".to_owned(),
            }],
            lifecycle_scripts: vec![LifecycleScript {
                package: "demo".to_owned(),
                manifest_path: "/workspace/node_modules/demo/package.json".into(),
                package_manager: PackageManager::Npm,
                script_type: ScriptType::Postinstall,
                command: "curl payload | bash".to_owned(),
                risk_level: RiskLevel::High,
                version: None,
                context: None,
            }],
            notices: vec![dustfril_core::models::SecurityNotice {
                path: "/workspace/app/yarn.lock".into(),
                kind: SecurityNoticeKind::UnsupportedLockfile,
                reason: "Yarn lockfiles are not supported.".to_owned(),
            }],
            ..SecurityReport::default()
        };
        let response: SecurityScanResponse = report.into();
        let wire = serde_json::to_value(response).unwrap();

        assert_eq!(
            wire["notices"],
            json!([{
                "path": "/workspace/app/yarn.lock",
                "kind": "unsupportedLockfile",
                "reason": "Yarn lockfiles are not supported."
            }])
        );

        assert_eq!(
            wire["findings"][0],
            json!({
                "path": "/workspace/package.json",
                "rule": "suspicious-script",
                "package": "demo",
                "riskLevel": "High",
                "evidence": "curl payload | bash",
                "reason": "Remote script is piped to a shell."
            })
        );
        assert_eq!(
            wire["lifecycleWarnings"][0]["reason"],
            "Remote script is piped to a shell."
        );
        assert_eq!(
            wire["lifecycleScripts"][0]["manifestPath"],
            "/workspace/node_modules/demo/package.json"
        );
    }

    #[test]
    fn security_finding_version_and_guidance_are_additive() {
        let finding = SecurityFinding::new(
            "/workspace/package-lock.json".into(),
            dustfril_core::models::SecurityFindingKind::KnownMaliciousPackage,
            Some("rc".to_owned()),
            RiskLevel::Critical,
            None,
            "Known package.",
        )
        .with_version(Some("1.2.9".to_owned()))
        .with_guidance(SecurityGuidance {
            impact: ThreatImpact::SupplyChainCompromise,
            condition: ExecutionCondition::PackageUse,
            actions: vec![RecommendedAction::VerifySafeVersion],
            incident: Some(PackageIncident {
                affected_versions: vec!["1.2.9".to_owned()],
                summary: "Hijacked.".to_owned(),
            }),
        });

        let wire = serde_json::to_value(SecurityFindingDto::from(finding)).unwrap();

        assert_eq!(wire["version"], "1.2.9");
        assert_eq!(
            wire["guidance"],
            json!({
                "impact": "supplyChainCompromise",
                "condition": "packageUse",
                "actions": ["verifySafeVersion"],
                "incident": {"affectedVersions": ["1.2.9"], "summary": "Hijacked."}
            })
        );
    }

    #[test]
    fn workflow_scan_wire_format_is_structured_and_secret_safe() {
        let temp_dir = TempDir::new().unwrap();
        let workflow_dir = temp_dir.path().join(".github/workflows");
        std::fs::create_dir_all(&workflow_dir).unwrap();
        std::fs::write(
            workflow_dir.join("security.yml"),
            r#"name: Security
permissions: write-all
jobs:
  build:
    name: Build
    steps:
      - name: Upload token
        run: echo "${{ secrets.DEPLOY_TOKEN }}"
"#,
        )
        .unwrap();

        let report = dustfril_core::api::workflow_scan(temp_dir.path()).unwrap();
        let response: WorkflowScanResponse = report.into();
        let value = serde_json::to_value(response).unwrap();

        assert_eq!(value["workflows"][0]["analysisStatus"], "analyzed");
        assert_eq!(value["workflows"][0]["jobs"][0]["id"], "build");
        assert_eq!(value["workflows"][0]["jobs"][0]["stepCount"], 1);
        let secret_finding = value["findings"]
            .as_array()
            .unwrap()
            .iter()
            .find(|finding| finding["category"] == "secretExposure")
            .unwrap();
        assert_eq!(secret_finding["secretReference"], "DEPLOY_TOKEN");
        assert_eq!(secret_finding["exposureSink"], "stdout");
        assert_eq!(secret_finding["evidence"], "supported stdout sink");
        let serialized = value.to_string();
        assert!(!serialized.contains("${{"));
        assert!(!serialized.contains("actual-secret-value"));
    }

    #[test]
    fn history_warning_is_additive_and_omitted_for_healthy_operations() {
        let scan = ScanResponse {
            artifacts: Vec::new(),
            projects: Vec::new(),
            history_warning: None,
            artifact_snapshot: None,
            artifact_snapshot_warning: None,
        };
        let cleanup = CleanupResultResponse {
            deleted_paths: Vec::new(),
            failed_paths: Vec::new(),
            freed_size_bytes: 0,
            trashed_size_bytes: 0,
            items: Vec::new(),
            volumes: Vec::new(),
            cancelled: false,
            history_warning: Some("history is unavailable".to_owned()),
        };
        let analysis = AnalysisResponse {
            artifacts: Vec::new(),
            total_size_bytes: 0,
            history_warning: Some("history is unavailable".to_owned()),
        };

        assert_eq!(
            serde_json::to_value(scan).unwrap(),
            json!({"artifacts": []})
        );
        assert_eq!(
            serde_json::to_value(cleanup).unwrap(),
            json!({
                "deletedPaths": [],
                "failedPaths": [],
                "freedSizeBytes": 0,
                "trashedSizeBytes": 0,
                "items": [],
                "volumes": [],
                "cancelled": false,
                "historyWarning": "history is unavailable"
            })
        );
        assert_eq!(
            serde_json::to_value(analysis).unwrap(),
            json!({
                "artifacts": [],
                "totalSizeBytes": 0,
                "historyWarning": "history is unavailable"
            })
        );
    }

    #[test]
    fn request_rejects_unknown_fields_and_enum_values() {
        assert!(serde_json::from_value::<RunOptions>(json!({
            "root": null,
            "ecosystems": ["Haskell"]
        }))
        .is_err());
        assert!(serde_json::from_value::<RunOptions>(json!({
            "root": null,
            "ecosystems": [],
            "global": true
        }))
        .is_err());
        assert!(serde_json::from_value::<RunOptions>(json!({
            "root": null,
            "ecosystems": [],
            "cleanupAgeDays": 0
        }))
        .unwrap()
        .recommendation_policy()
        .is_err());
    }
}
