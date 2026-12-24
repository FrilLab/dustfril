//! Background items that start something that is gone.

use std::{
    fs,
    path::{Path, PathBuf},
};

use crate::related::exists;

const MAX_BYTES: u64 = 1024 * 1024;

/// Why a background item can no longer work.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) enum Broken {
    Link(PathBuf),
    Program(PathBuf),
}

/// Returns the missing destination or program of a background item, or `None`
/// when it works or when nothing can be said.
pub(super) fn broken(path: &Path) -> Option<Broken> {
    let metadata = fs::symlink_metadata(path).ok()?;
    if metadata.is_symlink() {
        let destination = fs::read_link(path).ok()?;
        let destination = path.parent()?.join(destination);
        return is_gone(&destination).then_some(Broken::Link(destination));
    }
    if !metadata.is_file() || metadata.len() > MAX_BYTES {
        return None;
    }
    let value = plist::Value::from_file(path).ok()?;
    let item = value.as_dictionary()?;
    let program = item
        .get("Program")
        .and_then(plist::Value::as_string)
        .or_else(|| {
            item.get("ProgramArguments")?
                .as_array()?
                .first()?
                .as_string()
        })?;
    let program = Path::new(program);
    // Other names are looked up in a search path that is not known here.
    (program.is_absolute() && is_gone(program)).then(|| Broken::Program(program.to_path_buf()))
}

/// Whether nothing is at `path` although its volume is there. A disk that is
/// not connected hides what is on it.
fn is_gone(path: &Path) -> bool {
    let mut parts = path.components().skip(1);
    if parts
        .next()
        .is_some_and(|part| part.as_os_str() == "Volumes")
        && !parts
            .next()
            .is_some_and(|volume| exists(&Path::new("/Volumes").join(volume)))
    {
        return false;
    }
    !exists(path)
}
