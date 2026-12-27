//! Locked, atomic persistence for small local state files.

use std::{
    fs::{self, File, OpenOptions},
    io::{self, Write},
    path::{Path, PathBuf},
    sync::{
        Mutex, OnceLock,
        atomic::{AtomicU64, Ordering},
    },
};

use directories::ProjectDirs;
use fs2::FileExt;

use crate::{error::DustResult, models::Timestamp};

static PROCESS_LOCK: OnceLock<Mutex<()>> = OnceLock::new();
static NEXT_TEMP_FILE_ID: AtomicU64 = AtomicU64::new(0);

/// Path of a DustFril state file in the platform data directory.
pub(crate) fn state_path(file_name: &str) -> io::Result<PathBuf> {
    let directory = data_directory()?;
    fs::create_dir_all(&directory)?;
    Ok(directory.join(file_name))
}

/// DustFril's own data directory, which cleanup must never touch.
pub(crate) fn data_directory() -> io::Result<PathBuf> {
    ProjectDirs::from("dev", "FrilLab", "DustFril")
        .map(|dirs| dirs.data_dir().to_path_buf())
        .ok_or_else(|| io::Error::other("Failed to determine data directory"))
}

/// Runs `operation` while no other thread or DustFril process can. One lock
/// covers every state file, so calls must not be nested.
pub(crate) fn with_lock<T>(
    path: &Path,
    operation: impl FnOnce() -> DustResult<T>,
) -> DustResult<T> {
    let _process_guard = PROCESS_LOCK
        .get_or_init(|| Mutex::new(()))
        .lock()
        .unwrap_or_else(|error| error.into_inner());
    if let Some(parent) = path
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
    {
        fs::create_dir_all(parent)?;
    }
    let lock_file = open_lock(path)?;
    lock_file.lock_exclusive()?;
    let result = operation();
    // Closing the file releases the lock even if this explicit call fails.
    let _ = FileExt::unlock(&lock_file);
    result
}

/// Opens the sidecar lock, which stays in place when the state file is removed.
pub(crate) fn open_lock(path: &Path) -> io::Result<File> {
    OpenOptions::new()
        .create(true)
        .truncate(false)
        .read(true)
        .write(true)
        .open(sibling(path, "lock"))
}

/// Replaces `path` so that readers see either the old or the new content. The
/// old file survives any failure, including a full disk.
pub(crate) fn write_atomic(path: &Path, content: &[u8]) -> io::Result<()> {
    let id = NEXT_TEMP_FILE_ID.fetch_add(1, Ordering::Relaxed);
    let temporary = sibling(path, &format!("{}.{id}.tmp", std::process::id()));
    let written = (|| {
        let mut file = OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(&temporary)?;
        file.write_all(content)?;
        file.sync_all()?;
        fs::rename(&temporary, path)
    })();
    if written.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    written
}

/// Moves a state file aside so that a new one can be started. Nothing is lost,
/// and an earlier file that was set aside is never replaced.
pub(crate) fn set_aside(path: &Path) -> io::Result<PathBuf> {
    let name = path.file_name().unwrap_or_default().to_string_lossy();
    let stamp = Timestamp::now().format_local("%Y%m%d-%H%M%S");
    let aside = (1..)
        .map(|attempt| match attempt {
            1 => path.with_file_name(format!("{name}.damaged-{stamp}")),
            _ => path.with_file_name(format!("{name}.damaged-{stamp}-{attempt}")),
        })
        .find(|candidate| fs::symlink_metadata(candidate).is_err())
        .expect("the attempts never end");
    fs::rename(path, &aside)?;
    Ok(aside)
}

fn sibling(path: &Path, suffix: &str) -> PathBuf {
    let name = path.file_name().unwrap_or_default().to_string_lossy();
    path.with_file_name(format!(".{name}.{suffix}"))
}

/// Starts this test binary again for one test, so that tests can check what a
/// second DustFril process does.
#[cfg(test)]
pub(crate) fn run_in_other_process(test: &str, state: &Path) -> std::process::Child {
    std::process::Command::new(std::env::current_exe().unwrap())
        .args(["--exact", test, "--nocapture"])
        .env(OTHER_PROCESS_STATE, state)
        .stdout(std::process::Stdio::null())
        .spawn()
        .unwrap()
}

/// The state file `run_in_other_process` passed, or `None` in a normal run.
#[cfg(test)]
pub(crate) fn other_process_state() -> Option<PathBuf> {
    std::env::var_os(OTHER_PROCESS_STATE).map(PathBuf::from)
}

#[cfg(test)]
const OTHER_PROCESS_STATE: &str = "DUSTFRIL_TEST_OTHER_PROCESS_STATE";

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn files_set_aside_never_replace_each_other() {
        let root = tempfile::tempdir().unwrap();
        let path = root.path().join("state.json");

        let kept: Vec<_> = ["first", "second", "third"]
            .into_iter()
            .map(|content| {
                fs::write(&path, content).unwrap();
                (set_aside(&path).unwrap(), content)
            })
            .collect();

        assert!(!path.exists());
        for (file, content) in kept {
            assert_eq!(fs::read_to_string(file).unwrap(), content);
        }
    }

    #[test]
    fn a_failed_write_keeps_the_previous_content_and_leaves_no_temporary_file() {
        let root = tempfile::tempdir().unwrap();
        let path = root.path().join("state.json");
        fs::create_dir(&path).unwrap();
        fs::write(path.join("occupied"), b"x").unwrap();

        assert!(write_atomic(&path, b"new").is_err());

        assert!(path.join("occupied").exists());
        assert_eq!(fs::read_dir(root.path()).unwrap().count(), 1);
    }
}
