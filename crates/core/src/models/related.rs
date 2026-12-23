use std::path::PathBuf;

use serde::{Deserialize, Serialize};

/// What the user picked, decided from its structure and not from its name.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum TargetKind {
    ProjectDirectory,
    OrdinaryFile,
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
}
