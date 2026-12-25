//! Puts items back from the Trash. Nothing is ever replaced.

use std::{fs, io, path::Path, time::UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use crate::models::{CleanupItemOutcome, CleanupItemStatus};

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
pub(crate) fn put_back(origin: &Origin) -> Result<(), String> {
    let path = Path::new(&origin.path);
    let trashed = Path::new(&origin.trash_path);
    match Mark::of(trashed) {
        Ok(mark) if mark == origin.mark => {}
        Ok(_) => return Err("The Trash holds another item under this name now".to_owned()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            return if Mark::of(path).is_ok_and(|mark| mark == origin.mark) {
                Ok(())
            } else {
                Err("It is no longer in the Trash. The Trash was probably emptied".to_owned())
            };
        }
        Err(error) => return Err(unavailable(&error)),
    }

    let parent = path.parent().ok_or("Its old place is not known")?;
    // A link in place of the old folder would lead somewhere else.
    if !parent.is_dir() || fs::canonicalize(parent).ok().as_deref() != Some(parent) {
        return Err(format!(
            "Its old folder {} does not exist anymore",
            parent.display()
        ));
    }
    move_without_replacing(trashed, path).map_err(|error| match error.kind() {
        io::ErrorKind::AlreadyExists => {
            "Something else is at its old place now. Nothing was replaced".to_owned()
        }
        _ => unavailable(&error),
    })?;
    if Mark::of(path).is_ok_and(|mark| mark == origin.mark) {
        return Ok(());
    }
    // The item was exchanged between the check and the move.
    let _ = move_without_replacing(path, trashed);
    Err("The item in the Trash changed. Nothing was put back".to_owned())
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

        let error = put_back(&fixture.origin).unwrap_err();

        assert!(error.contains("Nothing was replaced"), "{error}");
        assert_eq!(fs::read_dir(fixture.path()).unwrap().count(), 0);
        assert!(fixture.trashed().join("file").exists());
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
        let missing = put_back(&fixture.origin).unwrap_err();

        let other = fixture.root.path().join("other");
        fs::create_dir(&other).unwrap();
        std::os::unix::fs::symlink(&other, parent).unwrap();
        let linked = put_back(&fixture.origin).unwrap_err();

        for error in [missing, linked] {
            assert!(error.contains("does not exist anymore"), "{error}");
        }
        assert!(fixture.trashed().join("file").exists());
        assert_eq!(fs::read_dir(other).unwrap().count(), 0);
    }
}
