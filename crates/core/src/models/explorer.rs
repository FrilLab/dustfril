use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use super::Ecosystem;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ExplorerKind {
    Directory,
    /// A folder that Finder shows as one item, or Git data. It is measured but
    /// not opened.
    Package,
    File,
}

/// Something DustFril recognised with certainty. Other items have no label.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ExplorerLabel {
    /// Generated output with project metadata next to it.
    ProjectArtifact,
    /// One Cargo build profile inside a target folder.
    CargoProfile,
    CargoIncremental,
    GitData,
    Installer,
    Archive,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ExplorerEntry {
    pub name: String,
    pub path: PathBuf,
    pub kind: ExplorerKind,
    pub logical_bytes: u64,
    /// Allocated blocks, or `None` where the platform does not report them.
    pub allocated_bytes: Option<u64>,
    pub files: u64,
    pub modified_ms: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<ExplorerLabel>,
    /// What the project next to generated output is built with.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ecosystem: Option<Ecosystem>,
    /// Whether the folder can be opened in the explorer.
    pub can_open: bool,
}

/// Places the walk did not measure.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ExplorerGaps {
    pub unreadable: u64,
    pub unreadable_samples: Vec<PathBuf>,
    pub other_volumes: u64,
    pub in_cloud: u64,
    pub excluded: u64,
}

/// Result of exploring one folder. Contents are read with separate queries.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Exploration {
    /// Identity for later queries. It is valid only in this process.
    pub id: String,
    pub root: ExplorerEntry,
    pub gaps: ExplorerGaps,
    pub cancelled: bool,
    pub elapsed_ms: u64,
}

/// The largest entries of one folder.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ExplorerListing {
    pub folder: ExplorerEntry,
    pub entries: Vec<ExplorerEntry>,
    /// Smaller entries that are only counted.
    pub omitted: u64,
    pub omitted_bytes: u64,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ExplorerFilter {
    #[default]
    Files,
    Folders,
    /// Files and folders, for finding everything with a name.
    All,
    /// Disk images, packages, and archives.
    Installers,
    Artifacts,
}

/// Searches everything an exploration retained.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default, deny_unknown_fields)]
pub struct ExplorerQuery {
    pub filter: ExplorerFilter,
    /// Part of the name, ignoring case.
    pub text: String,
    pub minimum_bytes: u64,
    pub unchanged_for_days: Option<u64>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ExplorerProgress {
    pub files: u64,
    pub logical_bytes: u64,
    /// Name of the folder being read, without its location.
    pub current: String,
    pub elapsed_ms: u64,
}
