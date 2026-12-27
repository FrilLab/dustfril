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

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum FolderSearchTarget {
    /// Names of files and folders.
    Names,
    /// What is written in text files.
    Contents,
}

/// Looks for a text in everything below a folder, ignoring case.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FolderSearchQuery {
    pub target: FolderSearchTarget,
    /// Spellings of one text, such as composed and decomposed Hangul. One of
    /// them has to match.
    pub texts: Vec<String>,
}

/// The first line of a file that matches.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MatchedLine {
    /// Counted from one.
    pub number: u64,
    /// The part of the line around the match.
    pub text: String,
    /// How many lines of the file match.
    pub count: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct FolderMatch {
    pub entry: FolderEntry,
    /// Only for a search in contents.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub line: Option<MatchedLine>,
}

/// What a search found, and what it did not look at.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct FolderSearch {
    /// The resolved folder that was searched.
    pub path: PathBuf,
    pub matches: Vec<FolderMatch>,
    /// There are more matches than are listed.
    pub limited: bool,
    /// Files and folders that could not be read.
    pub unreadable: u64,
    /// Files too large to be read as text.
    pub large: u64,
    /// Files and folders whose content is only in the cloud.
    pub in_cloud: u64,
    /// Folders the user excluded, or on another volume.
    pub left_out: u64,
    pub cancelled: bool,
}
