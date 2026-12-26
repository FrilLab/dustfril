//! Puts items back from the Trash. Nothing is ever replaced.

use std::{
    fs, io,
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};

use serde::{Deserialize, Serialize};

use crate::models::{CleanupItemOutcome, CleanupItemStatus, PutBackChoice, PutBackOutcome};

/// Names tried beside an occupied place before giving up.
const MAX_NAMES: usize = 100;

/// Where an item came from and how to recognize it in the Trash. The texts
/// shown in the history are shortened and redacted, so they do not serve here.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Origin {
    /// Position of the item in its record.
    pub(crate) item: usize,
    path: String,
    trash_path: String,
    mark: Mark,
}

impl Origin {
    pub(crate) fn is_from(&self, path: &Path) -> bool {
        Path::new(&self.path) == path
    }
}

/// Stays the same when an item moves within its disk, and also after a
/// restart, when the number of the disk itself can change.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
struct Mark {
    file: u64,
    /// Nanoseconds. File numbers can be used again after a deletion.
    created: u64,
}

impl Mark {
    fn of(path: &Path) -> io::Result<Self> {
        let metadata = fs::symlink_metadata(path)?;
        let (_, file) = crate::fs::file_id(&metadata).ok_or(io::ErrorKind::Unsupported)?;
        let created = metadata
            .created()?
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        Ok(Self {
            file,
            created: u64::try_from(created).unwrap_or(u64::MAX),
        })
    }
}

/// The items among `items` that can be put back later.
pub(crate) fn origins(items: &[CleanupItemOutcome]) -> Vec<Origin> {
    items
        .iter()
        .enumerate()
        .filter(|(_, item)| item.status == CleanupItemStatus::MovedToTrash)
        .filter_map(|(index, item)| {
            let trash_path = item.trash_path.as_deref()?;
            Some(Origin {
                item: index,
                path: item.path.to_str()?.to_owned(),
                trash_path: trash_path.to_str()?.to_owned(),
                mark: Mark::of(trash_path).ok()?,
            })
        })
        .collect()
}

/// Moves an item from the Trash to its old place, or says why it stays there.
/// Anything but the exact old place needs the user's `choice`.
pub(crate) fn put_back(origin: &Origin, choice: PutBackChoice) -> Result<PutBackOutcome, String> {
    let path = Path::new(&origin.path);
    let trashed = Path::new(&origin.trash_path);
    match Mark::of(trashed) {
        Ok(mark) if mark == origin.mark => {}
        Ok(_) => return Err("The Trash holds another item under this name now".to_owned()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            return if Mark::of(path).is_ok_and(|mark| mark == origin.mark) {
                Ok(PutBackOutcome::Restored(path.to_path_buf()))
            } else {
                Err("It is no longer in the Trash. The Trash was probably emptied".to_owned())
            };
        }
        Err(error) => return Err(unavailable(&error)),
    }

    let parent = path.parent().ok_or("Its old place is not known")?;
    if !is_real_folder(parent) {
        if choice != PutBackChoice::CreateFolder {
            return Ok(PutBackOutcome::FolderMissing(parent.to_path_buf()));
        }
        create_folder(parent)?;
    }
    let destination = match move_without_replacing(trashed, path) {
        Ok(()) => path.to_path_buf(),
        Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {
            if choice != PutBackChoice::KeepBoth {
                return Ok(PutBackOutcome::Occupied(path.to_path_buf()));
            }
            move_beside(trashed, path)?
        }
        Err(error) => return Err(unavailable(&error)),
    };
    if Mark::of(&destination).is_ok_and(|mark| mark == origin.mark) {
        return Ok(PutBackOutcome::Restored(destination));
    }
    // The item was exchanged between the check and the move.
    let _ = move_without_replacing(&destination, trashed);
    Err("The item in the Trash changed. Nothing was put back".to_owned())
}

/// A link in place of the old folder would lead somewhere else.
fn is_real_folder(path: &Path) -> bool {
    path.is_dir() && fs::canonicalize(path).ok().as_deref() == Some(path)
}

/// Creates the missing folders below the closest one that still exists. A link
/// or a file on the way stops it.
fn create_folder(folder: &Path) -> Result<(), String> {
    let missing = || format!("Its old folder {} cannot be created here", folder.display());
    let existing = folder
        .ancestors()
        .find(|path| fs::symlink_metadata(path).is_ok())
        .ok_or_else(missing)?;
    if !is_real_folder(existing) {
        return Err(missing());
    }
    fs::create_dir_all(folder).map_err(|error| unavailable(&error))?;
    is_real_folder(folder).then_some(()).ok_or_else(missing)
}

/// Uses the first free name such as `target (restored)` or `notes (restored 2).txt`.
fn move_beside(trashed: &Path, path: &Path) -> Result<PathBuf, String> {
    let stem = path.file_stem().unwrap_or_default().to_string_lossy();
    let extension = path
        .extension()
        .map(|extension| format!(".{}", extension.to_string_lossy()))
        .unwrap_or_default();
    for number in 1..=MAX_NAMES {
        let suffix = match number {
            1 => "restored".to_owned(),
            _ => format!("restored {number}"),
        };
        let free = path.with_file_name(format!("{stem} ({suffix}){extension}"));
        match move_without_replacing(trashed, &free) {
            Ok(()) => return Ok(free),
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {}
            Err(error) => return Err(unavailable(&error)),
        }
    }
    Err("No free name was found beside its old place. Nothing was replaced".to_owned())
}

fn unavailable(error: &io::Error) -> String {
    format!("Finder can put it back from the Trash. DustFril could not: {error}")
}

/// Fails when something exists at `to`, without a moment in between.
#[cfg(any(target_os = "macos", target_os = "linux"))]
fn move_without_replacing(from: &Path, to: &Path) -> io::Result<()> {
    use rustix::fs::{CWD, RenameFlags, renameat_with};

    renameat_with(CWD, from, CWD, to, RenameFlags::NOREPLACE).map_err(io::Error::from)
}

#[cfg(not(any(target_os = "macos", target_os = "linux")))]
fn move_without_replacing(_from: &Path, _to: &Path) -> io::Result<()> {
    Err(io::ErrorKind::Unsupported.into())
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use super::*;

    fn put_back(origin: &Origin) -> Result<PutBackOutcome, String> {
        super::put_back(origin, PutBackChoice::OldPlace)
    }

    struct Fixture {
        root: TempDir,
        origin: Origin,
    }

    impl Fixture {
        /// A folder with one file that was moved to a pretended Trash.
        fn new() -> Self {
            let root = TempDir::new().unwrap();
            let home = fs::canonicalize(root.path()).unwrap();
            let (path, trashed) = (home.join("work/target"), home.join("trash/target 2"));
            fs::create_dir_all(&path).unwrap();
            fs::create_dir(home.join("trash")).unwrap();
            fs::write(path.join("file"), "content").unwrap();
            fs::rename(&path, &trashed).unwrap();
            let origin = origins(&[
                CleanupItemOutcome {
                    path: home.join("work/failed"),
                    status: CleanupItemStatus::Failed,
                    planned_bytes: 0,
                    reason: None,
                    trash_path: None,
                    can_put_back: false,
                },
                CleanupItemOutcome {
                    path,
                    status: CleanupItemStatus::MovedToTrash,
                    planned_bytes: 7,
                    reason: None,
                    trash_path: Some(trashed),
                    can_put_back: false,
                },
            ])
            .remove(0);
            Self { root, origin }
        }

        fn path(&self) -> &Path {
            Path::new(&self.origin.path)
        }

        fn trashed(&self) -> &Path {
            Path::new(&self.origin.trash_path)
        }
    }

    #[test]
    fn an_item_returns_to_its_old_place_once() {
        let fixture = Fixture::new();
        assert_eq!(fixture.origin.item, 1);

        put_back(&fixture.origin).unwrap();

        assert_eq!(
            fs::read_to_string(fixture.path().join("file")).unwrap(),
            "content"
        );
        assert!(!fixture.trashed().exists());
        // Somebody may have put it back in Finder. That is what was asked for.
        put_back(&fixture.origin).unwrap();
    }

    #[test]
    fn nothing_at_the_old_place_is_replaced() {
        let fixture = Fixture::new();
        // An empty folder, which a plain rename would replace.
        fs::create_dir(fixture.path()).unwrap();

        for choice in [PutBackChoice::OldPlace, PutBackChoice::CreateFolder] {
            assert_eq!(
                super::put_back(&fixture.origin, choice),
                Ok(PutBackOutcome::Occupied(fixture.path().to_path_buf()))
            );
        }
        assert_eq!(fs::read_dir(fixture.path()).unwrap().count(), 0);
        assert!(fixture.trashed().join("file").exists());

        // The user can keep both, also when that name is taken as well.
        let taken = fixture.path().with_file_name("target (restored)");
        fs::create_dir(&taken).unwrap();
        let beside = fixture.path().with_file_name("target (restored 2)");
        assert_eq!(
            super::put_back(&fixture.origin, PutBackChoice::KeepBoth),
            Ok(PutBackOutcome::Restored(beside.clone()))
        );
        assert!(beside.join("file").exists());
        assert_eq!(fs::read_dir(fixture.path()).unwrap().count(), 0);
        assert_eq!(fs::read_dir(taken).unwrap().count(), 0);
    }

    #[test]
    fn an_emptied_trash_is_explained() {
        let fixture = Fixture::new();
        fs::remove_dir_all(fixture.trashed()).unwrap();

        let error = put_back(&fixture.origin).unwrap_err();

        assert!(error.contains("no longer in the Trash"), "{error}");
        assert!(!fixture.path().exists());
    }

    #[test]
    fn another_item_with_the_same_name_stays_in_the_trash() {
        let fixture = Fixture::new();
        fs::rename(fixture.trashed(), fixture.root.path().join("elsewhere")).unwrap();
        fs::create_dir(fixture.trashed()).unwrap();

        let error = put_back(&fixture.origin).unwrap_err();

        assert!(error.contains("another item"), "{error}");
        assert!(fixture.trashed().exists() && !fixture.path().exists());
    }

    #[cfg(unix)]
    #[test]
    fn a_missing_or_linked_old_folder_is_not_used() {
        let fixture = Fixture::new();
        let parent = fixture.path().parent().unwrap();
        fs::remove_dir(parent).unwrap();
        let folder_missing = Ok(PutBackOutcome::FolderMissing(parent.to_path_buf()));
        assert_eq!(put_back(&fixture.origin), folder_missing);

        let other = fixture.root.path().join("other");
        fs::create_dir(&other).unwrap();
        std::os::unix::fs::symlink(&other, parent).unwrap();
        assert_eq!(put_back(&fixture.origin), folder_missing);
        // Creating the folder never goes through the link either.
        let error = super::put_back(&fixture.origin, PutBackChoice::CreateFolder).unwrap_err();
        assert!(error.contains("cannot be created"), "{error}");
        assert!(fixture.trashed().join("file").exists());
        assert_eq!(fs::read_dir(other).unwrap().count(), 0);
    }

    #[test]
    fn a_missing_old_folder_is_created_when_the_user_wants_it() {
        let fixture = Fixture::new();
        fs::remove_dir(fixture.path().parent().unwrap()).unwrap();

        let outcome = super::put_back(&fixture.origin, PutBackChoice::CreateFolder);

        assert_eq!(
            outcome,
            Ok(PutBackOutcome::Restored(fixture.path().to_path_buf()))
        );
        assert!(fixture.path().join("file").exists());
    }
}
