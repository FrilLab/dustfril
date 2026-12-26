use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use super::{AnalysisResult, ArtifactAnalysis, Ecosystem, RecommendationPolicy, ScanResult};

/// A read-only scan of one or more explicit roots.
#[derive(Debug, Clone, Default)]
pub struct WorkspaceScanRequest {
    pub roots: Vec<PathBuf>,
    /// Empty means every supported ecosystem.
    pub ecosystems: Vec<Ecosystem>,
    pub policy: RecommendationPolicy,
    /// Subtrees the user excluded.
    pub exclusions: Vec<PathBuf>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ScanPhase {
    /// The amount of remaining work is unknown.
    Discovering,
    /// Every artifact is known, so progress has a total.
    Measuring,
}

/// Coalesced progress. Sent a few times per second at most.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanProgress {
    pub phase: ScanPhase,
    pub directories: u64,
    pub artifacts_found: u64,
    pub artifacts_measured: u64,
    pub measured_bytes: u64,
    /// Name of the directory being read, without its location.
    pub current: String,
    pub elapsed_ms: u64,
    /// Artifacts measured since the previous update.
    #[serde(skip)]
    pub measured: Vec<ArtifactAnalysis>,
}

/// A requested root that contributed nothing, or not everything.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SkippedRoot {
    pub path: PathBuf,
    pub reason: String,
    /// The root is covered by another root, so nothing is missing.
    pub covered: bool,
}

/// What one root contributed.
#[derive(Debug, Clone)]
pub struct ScannedRoot {
    pub path: PathBuf,
    pub scan: ScanResult,
}

/// Outcome of a multi-root scan. A cancelled scan keeps everything measured so
/// far.
#[derive(Debug, Clone, Default)]
pub struct WorkspaceScan {
    pub roots: Vec<ScannedRoot>,
    pub skipped: Vec<SkippedRoot>,
    pub analysis: AnalysisResult,
    pub cancelled: bool,
    pub elapsed_ms: u64,
    /// Time until the first artifact had a size.
    pub first_result_ms: Option<u64>,
}

impl WorkspaceScan {
    /// The part of the analysis that belongs to one root.
    pub fn analysis_within(&self, root: &Path) -> AnalysisResult {
        let artifacts = self
            .analysis
            .artifacts
            .iter()
            .filter(|artifact| artifact.artifact.path.starts_with(root))
            .cloned()
            .collect::<Vec<_>>();
        AnalysisResult {
            total_size_bytes: artifacts
                .iter()
                .map(|artifact| artifact.size_bytes)
                .fold(0, u64::saturating_add),
            artifacts,
            ..AnalysisResult::default()
        }
    }

    /// Whether something in the requested scope is missing from the result.
    pub fn is_partial(&self) -> bool {
        self.cancelled
            || self.analysis.footprint.partial
            || self.skipped.iter().any(|root| !root.covered)
            || self
                .roots
                .iter()
                .any(|root| root.scan.access_summary.is_incomplete())
    }
}

/// Result of the last completed scan of a saved workspace.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LastScan {
    pub finished_ms: u64,
    pub artifacts: u64,
    pub logical_bytes: u64,
    pub partial: bool,
}

/// A folder the user registered for Fast Scan.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SavedWorkspace {
    pub path: PathBuf,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_scan: Option<LastScan>,
}

/// Warn when a volume has less than this available.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VolumeThreshold {
    pub volume: PathBuf,
    pub minimum_available_bytes: u64,
}

/// The user's saved scope and protections.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct Preferences {
    pub workspaces: Vec<SavedWorkspace>,
    /// Never scanned.
    pub exclusions: Vec<PathBuf>,
    /// Scanned, but never cleaned.
    pub kept: Vec<PathBuf>,
    pub thresholds: Vec<VolumeThreshold>,
    /// Older activity is forgotten. `None` keeps it up to the fixed limit.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub history_days: Option<u32>,
}
