use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use super::Ecosystem;

/// Independent size measurements of one tree or a set of disjoint trees.
///
/// These values answer different questions and must not be added together.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct StorageFootprint {
    /// File lengths, counting each physical file once.
    pub logical_bytes: u64,
    /// Blocks allocated on disk. `None` means the platform cannot report it.
    pub allocated_bytes: Option<u64>,
    /// Bytes the filesystem reports as private to this content. Clones and
    /// files linked from elsewhere are excluded. `None` means unsupported.
    pub exclusive_bytes: Option<u64>,
    /// Logical bytes of files that are also hard-linked from outside.
    pub externally_linked_bytes: u64,
    pub files: u64,
    pub cloud_placeholders: u64,
    pub mounts_skipped: u64,
    /// Whether unreadable, skipped, or cancelled content is missing.
    pub partial: bool,
    /// Changes when any entry is replaced, resized, or modified. Only valid
    /// for comparisons within this process.
    #[serde(skip)]
    pub fingerprint: u64,
}

impl StorageFootprint {
    /// Bytes that permanent removal can be expected to release, or `None` when
    /// no defensible figure exists: the tree was only partly measured, shares
    /// files with something outside it, or allocation is unknown.
    ///
    /// Filesystem snapshots can still delay the release of these bytes.
    pub fn reclaimable_estimate(&self) -> Option<u64> {
        if self.partial || self.externally_linked_bytes > 0 {
            return None;
        }
        match (self.exclusive_bytes, self.allocated_bytes) {
            (Some(exclusive), Some(allocated)) => Some(exclusive.min(allocated)),
            (None, allocated) => allocated,
            (exclusive, None) => exclusive,
        }
    }

    /// The sum of no trees at all, to which others can be added.
    pub(crate) fn none() -> Self {
        Self {
            allocated_bytes: Some(0),
            exclusive_bytes: Some(0),
            ..Self::default()
        }
    }

    pub(crate) fn plus(&self, other: &Self) -> Self {
        let sum = |left: Option<u64>, right: Option<u64>| Some(left?.saturating_add(right?));
        Self {
            logical_bytes: self.logical_bytes.saturating_add(other.logical_bytes),
            allocated_bytes: sum(self.allocated_bytes, other.allocated_bytes),
            exclusive_bytes: sum(self.exclusive_bytes, other.exclusive_bytes),
            externally_linked_bytes: self
                .externally_linked_bytes
                .saturating_add(other.externally_linked_bytes),
            files: self.files.saturating_add(other.files),
            cloud_placeholders: self
                .cloud_placeholders
                .saturating_add(other.cloud_placeholders),
            mounts_skipped: self.mounts_skipped.saturating_add(other.mounts_skipped),
            partial: self.partial || other.partial,
            fingerprint: self.fingerprint.wrapping_add(other.fingerprint),
        }
    }

    /// Takes out a part that shares no files with the rest. Whether something
    /// is missing stays as it was.
    pub(crate) fn minus(&self, part: &Self) -> Self {
        let less = |left: Option<u64>, right: Option<u64>| Some(left?.saturating_sub(right?));
        Self {
            logical_bytes: self.logical_bytes.saturating_sub(part.logical_bytes),
            allocated_bytes: less(self.allocated_bytes, part.allocated_bytes),
            exclusive_bytes: less(self.exclusive_bytes, part.exclusive_bytes),
            externally_linked_bytes: self
                .externally_linked_bytes
                .saturating_sub(part.externally_linked_bytes),
            files: self.files.saturating_sub(part.files),
            cloud_placeholders: self
                .cloud_placeholders
                .saturating_sub(part.cloud_placeholders),
            mounts_skipped: self.mounts_skipped.saturating_sub(part.mounts_skipped),
            partial: self.partial,
            fingerprint: self.fingerprint.wrapping_sub(part.fingerprint),
        }
    }
}

/// Available capacity of one volume observed around an operation.
///
/// Other processes write to the same volume, so the difference is an
/// observation and not proof of what the operation released.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VolumeObservation {
    /// A path on the observed volume.
    pub path: PathBuf,
    pub available_before_bytes: u64,
    pub available_after_bytes: u64,
}

/// One volume and its capacity.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MountedVolume {
    /// Where the volume is mounted.
    pub path: PathBuf,
    #[serde(flatten)]
    pub storage: VolumeStorage,
}

/// Capacity statistics for the filesystem containing a workspace.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VolumeStorage {
    /// Total capacity reported by the filesystem.
    pub total_bytes: u64,
    /// Bytes considered used, derived as `total_bytes - available_bytes`.
    pub used_bytes: u64,
    /// Bytes available to the current user according to the filesystem.
    pub available_bytes: u64,
}

impl VolumeStorage {
    /// Builds internally consistent volume statistics from filesystem values.
    ///
    /// A filesystem should never report more available bytes than total bytes,
    /// but clamping that value keeps the serialized relationship safe if an
    /// unusual or inconsistent filesystem response is encountered.
    pub(crate) fn from_filesystem_values(total_bytes: u64, available_bytes: u64) -> Self {
        let available_bytes = available_bytes.min(total_bytes);
        let used_bytes = total_bytes.saturating_sub(available_bytes);

        Self {
            total_bytes,
            used_bytes,
            available_bytes,
        }
    }
}

/// Scope and measured categories represented by the developer-storage value.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DeveloperStorageSummary {
    /// Sum of all normalized, measured scanner-owned artifacts.
    pub measured_bytes: u64,
    /// Sum of artifacts currently recommended for cleanup.
    pub recommended_bytes: u64,
    /// The selected workspace represented by `measured_bytes`.
    pub scope_path: PathBuf,
    /// Ecosystems represented by the analyzed artifact set.
    pub categories: Vec<Ecosystem>,
}

/// Storage context shown by the Overview.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StorageSummary {
    /// Capacity of the volume containing the selected workspace.
    pub volume: VolumeStorage,
    /// Measured development storage and its explicit scope.
    pub developer_storage: DeveloperStorageSummary,
    /// Whether the supplied workspace analysis had filesystem access failures.
    pub partial: bool,
    /// Human-readable coverage warnings for a partial analysis.
    pub warnings: Vec<String>,
}

impl StorageSummary {
    /// Returns measured development storage as a percentage of used volume
    /// storage. A zero-used volume has no meaningful share percentage.
    pub fn detected_share_percent(&self) -> Option<f64> {
        (self.volume.used_bytes > 0).then_some(
            self.developer_storage.measured_bytes as f64 / self.volume.used_bytes as f64 * 100.0,
        )
    }
}

/// How the volumes of one disk share its space.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DiskLayout {
    pub total_bytes: u64,
    /// Free space that all volumes share.
    pub available_bytes: u64,
    /// The volumes in a fixed order of their purpose.
    pub volumes: Vec<DiskVolume>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DiskVolume {
    /// Device of the volume, such as `disk3s5`.
    pub id: String,
    pub name: String,
    pub role: VolumeRole,
    pub used_bytes: u64,
    /// Whether the folder that was asked about is on it.
    pub current: bool,
}

/// What macOS uses a volume for.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "camelCase")]
pub enum VolumeRole {
    System,
    Data,
    /// Memory that was moved to the disk.
    Vm,
    Preboot,
    Recovery,
    Update,
    /// Time Machine.
    Backup,
    Other,
}
