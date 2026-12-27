use std::path::PathBuf;

use serde::{Deserialize, Serialize};

/// What the user picked, decided from its structure and not from its name.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum TargetKind {
    ProjectDirectory,
    OrdinaryFile,
    /// A folder no other rule recognises. Nothing else is related to it.
    OrdinaryDirectory,
    DeveloperCache,
    Application,
    /// DustFril has no rule that proves what belongs to the item.
    Unsupported,
}

/// The item a review of related files is about.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RelatedTarget {
    pub kind: TargetKind,
    pub name: String,
    pub path: PathBuf,
    /// Why the target is unsupported, or what was not looked at.
    pub detail: String,
    /// Candidate that stands for the target itself.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub candidate_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bundle_identifier: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
    /// Its own site, when its metadata names one and proves that it is.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub website: Option<String>,
    /// Its page in the App Store, when it came from there.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub store_page: Option<String>,
}

/// One application found directly in an application folder.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct InstalledApplication {
    pub name: String,
    pub bundle_identifier: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
    pub path: PathBuf,
    /// When the bundle was last installed or updated, as far as its files tell.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_modified_ms: Option<u64>,
}

/// Applications whose metadata could be read. Nothing is measured.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct InstalledApplications {
    /// False where applications cannot be listed. An empty list then does not
    /// mean that none is installed.
    pub supported: bool,
    pub applications: Vec<InstalledApplication>,
    /// Bundles left out because their metadata could not be used.
    pub unreadable: usize,
    /// Application folders that exist but could not be read.
    pub unreadable_folders: Vec<PathBuf>,
}

/// Measured size of one listed application.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ApplicationSize {
    pub path: PathBuf,
    pub logical_bytes: u64,
    /// Whether some content could not be measured.
    pub partial: bool,
}
