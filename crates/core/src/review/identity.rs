//! Physical identity of a reviewed path, captured at review time and checked
//! again when the item is processed.

use std::{
    fs, io,
    path::{Path, PathBuf},
    time::SystemTime,
};

use crate::{
    fs::{file_id, is_cloud_placeholder, measure_directory_with},
    models::{StorageFootprint, TargetType},
    operation::CancellationToken,
};

/// Why a reviewed item cannot be processed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum Mismatch {
    Missing,
    SymbolicLink,
    Changed(String),
    Failed(String),
}

impl Mismatch {
    pub(crate) fn from_io(error: &io::Error) -> Self {
        match error.kind() {
            io::ErrorKind::NotFound => Self::Missing,
            _ => Self::Failed(error.to_string()),
        }
    }
}

/// Content summary compared between review and execution.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct ContentSummary {
    files: u64,
    logical_bytes: u64,
    last_modified: Option<SystemTime>,
}

impl ContentSummary {
    pub(crate) fn new(footprint: &StorageFootprint, last_modified: Option<SystemTime>) -> Self {
        Self {
            files: footprint.files,
            logical_bytes: footprint.logical_bytes,
            last_modified,
        }
    }

    pub(crate) fn measure(path: &Path) -> (Self, StorageFootprint) {
        let measurement =
            measure_directory_with(path, &CancellationToken::default(), &Default::default());
        let footprint = measurement.footprint();
        (
            Self::new(&footprint, measurement.latest_modified),
            footprint,
        )
    }
}

#[derive(Debug, Clone)]
pub(crate) struct PathIdentity {
    /// Canonical path, free of symbolic links when it was captured.
    pub(crate) path: PathBuf,
    pub(crate) target_type: TargetType,
    /// Device and inode of every ancestor, starting below the root.
    pub(crate) ancestors: Vec<Option<(u64, u64)>>,
    pub(crate) target: Option<(u64, u64)>,
    modified: Option<SystemTime>,
}

impl PathIdentity {
    pub(crate) fn capture(path: &Path) -> Result<Self, Mismatch> {
        let metadata = fs::symlink_metadata(path).map_err(|error| Mismatch::from_io(&error))?;
        if metadata.file_type().is_symlink() {
            return Err(Mismatch::SymbolicLink);
        }
        let target_type = if metadata.is_dir() {
            TargetType::Directory
        } else if metadata.is_file() {
            TargetType::File
        } else {
            return Err(Mismatch::Failed("it is not a file or directory".to_owned()));
        };
        if is_cloud_placeholder(&metadata) {
            return Err(Mismatch::Failed(
                "its content is stored in the cloud".to_owned(),
            ));
        }

        // The parent may be reached through links such as macOS `/var`; the
        // canonical spelling is what gets reviewed, checked, and processed.
        let canonical = fs::canonicalize(path).map_err(|error| Mismatch::from_io(&error))?;
        let ancestors = canonical
            .ancestors()
            .skip(1)
            .filter(|ancestor| ancestor.parent().is_some())
            .map(|ancestor| {
                fs::symlink_metadata(ancestor)
                    .map(|metadata| file_id(&metadata))
                    .map_err(|error| Mismatch::from_io(&error))
            })
            .collect::<Result<Vec<_>, _>>()?
            .into_iter()
            .rev()
            .collect::<Vec<_>>();
        let target = file_id(&metadata);
        if let (Some((device, _)), Some(Some((parent_device, _)))) = (target, ancestors.last())
            && device != *parent_device
        {
            return Err(Mismatch::Failed("it is a mounted volume".to_owned()));
        }

        Ok(Self {
            path: canonical,
            target_type,
            ancestors,
            target,
            modified: metadata.modified().ok(),
        })
    }

    /// Confirms that the path still names the reviewed item.
    pub(crate) fn verify(&self) -> Result<(), Mismatch> {
        let current = Self::capture(&self.path)?;
        if current.path != self.path || current.ancestors != self.ancestors {
            return Err(Mismatch::Changed("a parent directory changed".to_owned()));
        }
        if current.target_type != self.target_type {
            return Err(Mismatch::Changed("its type changed".to_owned()));
        }
        if current.target != self.target {
            return Err(Mismatch::Changed(
                "it was replaced after the review".to_owned(),
            ));
        }
        if current.modified != self.modified {
            return Err(Mismatch::Changed(
                "it was modified after the review".to_owned(),
            ));
        }
        Ok(())
    }
}
