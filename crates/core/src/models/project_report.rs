use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use super::{LockfileStatus, RiskLevel, StorageFootprint};

/// A package manager that a project uses, known from its files.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectPackageManager {
    pub name: String,
    /// `None` when the project has a manifest but no lockfile.
    pub lockfile: Option<PathBuf>,
    /// State in Git. `None` when DustFril does not check this kind.
    pub status: Option<LockfileStatus>,
}

/// Facts about one project from one explicit, local check. There is no score:
/// the facts do not add up to one number.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectReport {
    pub path: PathBuf,
    /// Everything in the project folder.
    pub footprint: StorageFootprint,
    pub artifacts: usize,
    pub artifact_bytes: u64,
    /// The part of the artifacts that DustFril recommends to remove.
    pub recommended_bytes: u64,
    /// The part of the artifacts that holds installed packages.
    pub dependency_bytes: u64,
    /// Newest change outside of the artifacts and Git data.
    pub last_modified_ms: Option<u64>,
    pub package_managers: Vec<ProjectPackageManager>,
    /// Findings of the offline supply-chain check.
    pub supply_chain_findings: usize,
    pub highest_risk: Option<RiskLevel>,
    /// Whether something could not be read or measured.
    pub partial: bool,
}
