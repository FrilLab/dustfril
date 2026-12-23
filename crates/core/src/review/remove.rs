//! Moves reviewed items to the Trash or removes them permanently.

use std::{
    io,
    path::{Path, PathBuf},
};

use super::identity::{Mismatch, PathIdentity};

/// How an attempted removal ended without completing.
#[derive(Debug)]
pub(crate) enum RemovalError {
    Refused(Mismatch),
    /// Nothing was removed.
    Failed(io::Error),
    /// Some content was removed before the error.
    Partial(io::Error),
}

/// Moves one item to the platform Trash and returns its new location when the
/// platform reports it.
pub(crate) fn move_to_trash(identity: &PathIdentity) -> Result<Option<PathBuf>, RemovalError> {
    identity.verify().map_err(RemovalError::Refused)?;
    let destination = platform_trash(&identity.path).map_err(RemovalError::Failed)?;

    // Moving to the Trash is addressed by path. Confirm that the reviewed item
    // is what moved; anything else is still recoverable from the Trash.
    if let Some(destination) = &destination
        && let Ok(metadata) = std::fs::symlink_metadata(destination)
        && crate::fs::file_id(&metadata) != identity.target
    {
        return Err(RemovalError::Refused(Mismatch::Changed(format!(
            "a different item was found and moved to {}",
            destination.display()
        ))));
    }
    if std::fs::symlink_metadata(&identity.path).is_ok() {
        return Err(RemovalError::Failed(io::Error::other(
            "the Trash operation finished but the item is still present",
        )));
    }
    Ok(destination)
}

#[cfg(target_os = "macos")]
fn platform_trash(path: &Path) -> io::Result<Option<PathBuf>> {
    use objc2_foundation::{NSFileManager, NSString, NSURL};

    let path = path
        .to_str()
        .ok_or_else(|| io::Error::other("the path is not valid Unicode"))?;
    objc2::rc::autoreleasepool(|_| {
        let url = NSURL::fileURLWithPath(&NSString::from_str(path));
        let mut destination = None;
        NSFileManager::defaultManager()
            .trashItemAtURL_resultingItemURL_error(&url, Some(&mut destination))
            .map_err(|error| io::Error::other(error.localizedDescription().to_string()))?;
        Ok(destination
            .and_then(|url| url.path())
            .map(|path| PathBuf::from(path.to_string())))
    })
}

#[cfg(not(target_os = "macos"))]
fn platform_trash(path: &Path) -> io::Result<Option<PathBuf>> {
    trash::delete(path)
        .map(|()| None)
        .map_err(|error| io::Error::other(error.to_string()))
}

/// Whether permanent removal can be bound to the reviewed item.
pub(crate) const PERMANENT_SUPPORTED: bool = cfg!(unix);

#[cfg(not(unix))]
pub(crate) fn remove_permanently(_identity: &PathIdentity) -> Result<(), RemovalError> {
    Err(RemovalError::Failed(io::Error::new(
        io::ErrorKind::Unsupported,
        "permanent removal cannot be verified on this platform; use the Trash",
    )))
}

/// Permanently removes one item through directory handles, so replacing a
/// parent directory or the item with a link cannot redirect the operation.
#[cfg(unix)]
pub(crate) fn remove_permanently(identity: &PathIdentity) -> Result<(), RemovalError> {
    unix::remove(identity)
}

#[cfg(unix)]
mod unix {
    use std::{
        ffi::{OsStr, OsString},
        io,
        os::{
            fd::{AsFd, BorrowedFd, OwnedFd},
            unix::ffi::OsStrExt,
        },
        path::Component,
    };

    use rustix::fs::{AtFlags, Dir, FileType, Mode, OFlags, Stat, fstat, open, openat, statat};

    use super::{Mismatch, PathIdentity, RemovalError};
    use crate::models::TargetType;

    const DIRECTORY: OFlags = OFlags::RDONLY
        .union(OFlags::DIRECTORY)
        .union(OFlags::NOFOLLOW)
        .union(OFlags::CLOEXEC);

    fn id(stat: &Stat) -> (u64, u64) {
        #[allow(clippy::unnecessary_cast)] // Field types differ by platform.
        (stat.st_dev as u64, stat.st_ino as u64)
    }

    fn refused(error: rustix::io::Errno) -> RemovalError {
        RemovalError::Refused(match error {
            rustix::io::Errno::NOENT => Mismatch::Missing,
            rustix::io::Errno::LOOP | rustix::io::Errno::NOTDIR => {
                Mismatch::Changed("a parent directory changed".to_owned())
            }
            error => Mismatch::Failed(io::Error::from(error).to_string()),
        })
    }

    pub(super) fn remove(identity: &PathIdentity) -> Result<(), RemovalError> {
        let (parent, name) = open_parent(identity)?;
        let stat = statat(&parent, &name, AtFlags::SYMLINK_NOFOLLOW).map_err(refused)?;
        if Some(id(&stat)) != identity.target {
            return Err(replaced());
        }

        match identity.target_type {
            TargetType::File => remove_file(parent.as_fd(), &name, id(&stat)),
            TargetType::Directory => {
                let directory =
                    openat(&parent, &name, DIRECTORY, Mode::empty()).map_err(refused)?;
                let opened = fstat(&directory).map_err(refused)?;
                if Some(id(&opened)) != identity.target {
                    return Err(replaced());
                }
                let mut removed = false;
                let mut first_error = None;
                remove_contents(directory, id(&opened).0, &mut removed, &mut first_error);
                // Removing a directory by name only succeeds when it is empty,
                // so a replacement with content is never affected.
                let finished = match first_error {
                    Some(error) => Err(error),
                    None => rustix::fs::unlinkat(&parent, &name, AtFlags::REMOVEDIR)
                        .map_err(io::Error::from),
                };
                finished.map_err(|error| {
                    if removed {
                        RemovalError::Partial(error)
                    } else {
                        RemovalError::Failed(error)
                    }
                })
            }
        }
    }

    fn replaced() -> RemovalError {
        RemovalError::Refused(Mismatch::Changed(
            "it was replaced after the review".to_owned(),
        ))
    }

    /// Opens the reviewed parent one component at a time without following
    /// links, checking each directory against the reviewed identity.
    fn open_parent(identity: &PathIdentity) -> Result<(OwnedFd, OsString), RemovalError> {
        let mut names = identity
            .path
            .components()
            .filter_map(|component| match component {
                Component::Normal(name) => Some(name.to_owned()),
                _ => None,
            })
            .collect::<Vec<_>>();
        let name = names
            .pop()
            .ok_or(RemovalError::Refused(Mismatch::Missing))?;
        if names.len() != identity.ancestors.len() {
            return Err(RemovalError::Refused(Mismatch::Changed(
                "a parent directory changed".to_owned(),
            )));
        }

        let mut directory = open("/", DIRECTORY, Mode::empty()).map_err(refused)?;
        for (component, expected) in names.iter().zip(&identity.ancestors) {
            directory = openat(&directory, component, DIRECTORY, Mode::empty()).map_err(refused)?;
            if Some(id(&fstat(&directory).map_err(refused)?)) != *expected {
                return Err(RemovalError::Refused(Mismatch::Changed(
                    "a parent directory changed".to_owned(),
                )));
            }
        }
        Ok((directory, name))
    }

    /// Renames the file to a private name first. If something else took its
    /// place in the meantime, that item is put back instead of removed.
    fn remove_file(
        parent: BorrowedFd<'_>,
        name: &OsStr,
        expected: (u64, u64),
    ) -> Result<(), RemovalError> {
        let failed = |error: rustix::io::Errno| RemovalError::Failed(error.into());
        let private = format!(".dustfril-remove-{}", crate::review::random_token());
        rustix::fs::renameat(parent, name, parent, private.as_str()).map_err(failed)?;
        let restore = || rustix::fs::renameat(parent, private.as_str(), parent, name);
        match statat(parent, private.as_str(), AtFlags::SYMLINK_NOFOLLOW) {
            Ok(stat) if id(&stat) == expected => {
                rustix::fs::unlinkat(parent, private.as_str(), AtFlags::empty()).map_err(|error| {
                    let _ = restore();
                    failed(error)
                })
            }
            _ => {
                restore().map_err(failed)?;
                Err(replaced())
            }
        }
    }

    /// Removes everything it can and remembers the first error.
    fn remove_contents(
        directory: OwnedFd,
        device: u64,
        removed: &mut bool,
        first_error: &mut Option<io::Error>,
    ) {
        let mut remember = |error: io::Error| {
            first_error.get_or_insert(error);
        };
        // Collect names first; removing entries while reading can skip some.
        let names = match Dir::read_from(&directory) {
            Ok(entries) => {
                let mut names = Vec::new();
                for entry in entries {
                    match entry {
                        Ok(entry) => {
                            let name = OsStr::from_bytes(entry.file_name().to_bytes());
                            if name != "." && name != ".." {
                                names.push(name.to_owned());
                            }
                        }
                        Err(error) => remember(error.into()),
                    }
                }
                names
            }
            Err(error) => return remember(error.into()),
        };

        for name in names {
            let result = (|| -> io::Result<()> {
                let stat = statat(&directory, &name, AtFlags::SYMLINK_NOFOLLOW)?;
                if FileType::from_raw_mode(stat.st_mode) != FileType::Directory {
                    // Links are removed themselves; their targets are not.
                    rustix::fs::unlinkat(&directory, &name, AtFlags::empty())?;
                    *removed = true;
                    return Ok(());
                }
                let child = openat(&directory, &name, DIRECTORY, Mode::empty())?;
                if id(&fstat(&child)?).0 != device {
                    return Err(io::Error::other("a mounted volume was found inside it"));
                }
                let mut child_error = None;
                remove_contents(child, device, removed, &mut child_error);
                if let Some(error) = child_error {
                    return Err(error);
                }
                rustix::fs::unlinkat(&directory, &name, AtFlags::REMOVEDIR)?;
                *removed = true;
                Ok(())
            })();
            if let Err(error) = result
                && error.kind() != io::ErrorKind::NotFound
            {
                first_error.get_or_insert(error);
            }
        }
    }
}
