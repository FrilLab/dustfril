use core::fmt;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use crate::models::VolumeObservation;

/// What happened to one reviewed item.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CleanupItemStatus {
    /// Moved to the Trash. The bytes stay on the volume until it is emptied.
    MovedToTrash,
    /// Permanently removed.
    Removed,
    /// Permanent removal stopped after deleting part of the item.
    PartiallyRemoved,
    /// Contained in another selected item that was processed instead.
    CoveredByParent,
    /// No longer present when the operation reached it.
    Missing,
    /// Different from what was reviewed, so it was left alone.
    Changed,
    /// Refused by a safety rule.
    Blocked,
    /// Not attempted because the operation was cancelled.
    Cancelled,
    /// The operating system reported an error.
    Failed,
}

impl CleanupItemStatus {
    pub fn succeeded(self) -> bool {
        matches!(
            self,
            Self::MovedToTrash | Self::Removed | Self::CoveredByParent
        )
    }
}

/// Per-item outcome of a cleanup.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CleanupItemOutcome {
    pub path: PathBuf,
    pub status: CleanupItemStatus,
    /// Logical bytes measured when the item was reviewed.
    pub planned_bytes: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    /// Where the item is now, when the platform reported it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub trash_path: Option<PathBuf>,
    /// Whether the recorded activity knows how to put the item back.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub can_put_back: bool,
}

/// What to do when an item cannot simply return to its old place.
#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum PutBackChoice {
    /// Only the exact old place, in a folder that still exists.
    #[default]
    OldPlace,
    /// Use another name beside whatever is at the old place now.
    KeepBoth,
    /// Create the old folder again.
    CreateFolder,
}

/// How an attempt to put an item back ended. Nothing is ever replaced.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "status", content = "path", rename_all = "camelCase")]
pub enum PutBackOutcome {
    /// Where the item is now.
    Restored(PathBuf),
    /// Something else is at the old place. The item stayed in the Trash.
    Occupied(PathBuf),
    /// The old folder is gone. The item stayed in the Trash.
    FolderMissing(PathBuf),
}

/// Summary of an attempted cleanup operation.
#[derive(Debug, Default, Serialize, Deserialize)]
pub struct CleanupResult {
    /// Paths successfully deleted.
    pub deleted_paths: Vec<PathBuf>,
    /// Paths that could not be deleted.
    pub failed_paths: Vec<CleanupFailure>,
    /// Logical bytes of permanently removed paths. Always zero for items moved
    /// to the Trash, which still occupy the volume.
    pub freed_size_bytes: u64,
    /// Logical bytes of items moved to the Trash.
    #[serde(default)]
    pub trashed_size_bytes: u64,
    /// One outcome per reviewed item.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub items: Vec<CleanupItemOutcome>,
    /// Available capacity observed before and after, per affected volume.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub volumes: Vec<VolumeObservation>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CleanupFailure {
    pub path: PathBuf,
    pub reason: CleanupFailureReason,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum CleanupFailureReason {
    PermissionDenied,
    NotFound,
    UnsafePath,
    SymbolicLink,
    Other(String),
}

impl fmt::Display for CleanupFailureReason {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::PermissionDenied => write!(f, "Permission denied"),
            Self::NotFound => write!(f, "Not found"),
            Self::UnsafePath => write!(f, "Unsafe path"),
            Self::SymbolicLink => write!(f, "Symbolic link"),
            Self::Other(msg) => write!(f, "{msg}"),
        }
    }
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
pub enum DeleteMode {
    #[default]
    Trash,
    Permanent,
}

/// Suggested user action for an analyzed artifact.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub enum CleanupRecommendation {
    #[default]
    Keep,
    NeedsReview,
    SafeToClean,
}

impl CleanupRecommendation {
    /// Returns whether this advisory recommendation selects an artifact by
    /// default in a fresh cleanup review.
    pub fn selected_by_default(self) -> bool {
        self == Self::SafeToClean
    }
}

impl fmt::Display for CleanupRecommendation {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Keep => write!(f, "Keep"),

            Self::NeedsReview => write!(f, "NeedsReview"),

            Self::SafeToClean => write!(f, "SafeToClean"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cleanup_recommendation_display_is_stable() {
        assert_eq!(CleanupRecommendation::Keep.to_string(), "Keep");
        assert_eq!(
            CleanupRecommendation::NeedsReview.to_string(),
            "NeedsReview"
        );
        assert_eq!(
            CleanupRecommendation::SafeToClean.to_string(),
            "SafeToClean"
        );
    }

    #[test]
    fn only_safe_to_clean_is_selected_by_default() {
        assert!(!CleanupRecommendation::Keep.selected_by_default());
        assert!(!CleanupRecommendation::NeedsReview.selected_by_default());
        assert!(CleanupRecommendation::SafeToClean.selected_by_default());
    }
}
