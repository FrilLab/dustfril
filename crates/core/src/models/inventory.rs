//! Read-only reports on storage that only the owning tool, or the user, should
//! remove. Nothing here can be selected for cleanup.

use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use super::{ExplorerLabel, StorageFootprint};

/// A command the user can run. DustFril shows it and never runs it.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct NativeCommand {
    pub command: String,
    pub effect: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DockerReport {
    pub contexts: Vec<DockerContext>,
    /// Usage of one local context, or `None` with the reason in `problem`.
    pub usage: Option<DockerUsage>,
    pub problem: Option<String>,
    /// Disks of virtual machines on this Mac. Space freed inside Docker is not
    /// always given back to them.
    pub disks: Vec<HostDisk>,
    pub commands: Vec<NativeCommand>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DockerContext {
    pub name: String,
    pub current: bool,
    /// Whether the endpoint is a socket on this computer. Other contexts are
    /// never asked, because their storage is somewhere else.
    pub local: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DockerUsage {
    pub context: String,
    pub totals: Vec<DockerTotal>,
    /// Largest first.
    pub items: Vec<DockerItem>,
    pub omitted: usize,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "camelCase")]
pub enum DockerKind {
    Image,
    Container,
    Volume,
    BuildCache,
}

/// Docker's own rounded numbers for one kind.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DockerTotal {
    pub kind: DockerKind,
    pub count: u64,
    pub active: u64,
    pub bytes: Option<u64>,
    /// What Docker calls reclaimable. For volumes this can be valuable data.
    pub reclaimable_bytes: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DockerItem {
    pub kind: DockerKind,
    pub name: String,
    pub bytes: Option<u64>,
    /// Part of `bytes` that other images also use.
    pub shared_bytes: Option<u64>,
    pub in_use: bool,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HostDisk {
    pub name: String,
    pub path: PathBuf,
    pub footprint: StorageFootprint,
}

/// Models and test browsers in the stores of their tools.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ToolStores {
    pub stores: Vec<ToolStore>,
    /// Tools without a store, with the location that was checked.
    pub not_found: Vec<String>,
    pub cancelled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ToolStore {
    pub tool: String,
    pub path: PathBuf,
    pub footprint: StorageFootprint,
    /// Largest first.
    pub items: Vec<StoredItem>,
    /// What it takes to get removed items back.
    pub impact: String,
    pub documentation: String,
    pub notes: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct StoredItem {
    pub name: String,
    pub path: PathBuf,
    pub bytes: u64,
    /// Part of `bytes` that other items also use.
    pub shared_bytes: Option<u64>,
    pub modified_ms: Option<u64>,
    pub detail: String,
    /// The tool's own way to remove the item.
    pub remove: NativeCommand,
}

/// Repositories, worktrees, archives, and installers in folders the user chose.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct OldFiles {
    pub repositories: Vec<RepositoryReview>,
    pub archives: Vec<LargeArchive>,
    pub archives_omitted: usize,
    pub warnings: Vec<String>,
    pub cancelled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RepositoryReview {
    pub path: PathBuf,
    /// The repository a linked worktree belongs to.
    pub worktree_of: Option<PathBuf>,
    pub branch: Option<String>,
    /// `None` when Git knows the worktree but its folder is gone.
    pub footprint: Option<StorageFootprint>,
    /// Last commit, checkout, or similar action recorded by Git.
    pub last_activity_ms: Option<u64>,
    /// What removing the folder would lose, as far as Git can tell.
    pub concerns: Vec<String>,
    pub remove: Option<NativeCommand>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LargeArchive {
    pub path: PathBuf,
    /// An installer or an archive.
    pub kind: ExplorerLabel,
    pub bytes: u64,
    pub modified_ms: Option<u64>,
}
