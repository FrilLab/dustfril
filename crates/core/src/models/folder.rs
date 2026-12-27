use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use super::{Ecosystem, ExplorerLabel, StorageFootprint};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum FolderEntryKind {
    Directory,
    File,
    /// Listed, but never followed.
    SymbolicLink,
    /// A socket, device, or anything else without content of its own.
    Other,
}

/// Why an entry has no size and will not get one.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum UnmeasuredReason {
    /// The user excluded the folder from every scan.
    Excluded,
    /// Measuring would download the content.
    InCloud,
    OtherVolume,
    /// Links, devices, and sockets have no content of their own.
    NoContent,
    Unavailable,
}

/// One direct child of a browsed folder, or one saved workspace.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct FolderEntry {
    pub name: String,
    pub path: PathBuf,
    pub kind: FolderEntryKind,
    /// Whether the name starts with a dot.
    pub hidden: bool,
    pub modified_ms: Option<u64>,
    /// Size of a file. A folder has none until it is measured.
    pub size_bytes: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unmeasured: Option<UnmeasuredReason>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<ExplorerLabel>,
    /// What the project next to generated output is built with.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ecosystem: Option<Ecosystem>,
}

/// Direct children of a folder. Reading them measures nothing.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct FolderListing {
    /// The resolved folder, or `None` for a list of saved workspaces.
    pub path: Option<PathBuf>,
    pub parent: Option<PathBuf>,
    pub entries: Vec<FolderEntry>,
    /// Entries whose metadata could not be read.
    pub unreadable: u64,
}

/// The finished measurement of one listed folder.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct FolderMeasurement {
    pub path: PathBuf,
    pub footprint: StorageFootprint,
}

/// Result of measuring a whole listing.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct FolderTotal {
    /// Everything that was measured. Files with several names count once.
    pub footprint: StorageFootprint,
    pub cancelled: bool,
}
