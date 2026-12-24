//! Background items that start something that is gone.

use std::{
    fs,
    path::{Path, PathBuf},
};

use crate::related::exists;

const MAX_BYTES: u64 = 1024 * 1024;

/// A background item that works, with every text in it.
pub(super) struct Working {
    pub(super) path: PathBuf,
    pub(super) texts: Vec<String>,
}

impl Working {
    /// Whether the item names `path` or something inside it.
    pub(super) fn uses(&self, path: &Path) -> bool {
        let Some(path) = path.to_str() else {
            return false;
        };
        self.texts.iter().any(|text| {
            text.match_indices(path).any(|(start, _)| {
                text[start + path.len()..]
                    .chars()
                    .next()
                    .is_none_or(|next| !next.is_alphanumeric() && !"-_.".contains(next))
            })
        })
    }
}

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
    if !metadata.is_file() {
        return None;
    }
    let value = read(path)?;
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

/// Every text in a background item. Programs, their arguments, folders, and
/// logs are all named there, sometimes within a longer command.
pub(super) fn texts(path: &Path) -> Vec<String> {
    fn collect(value: &plist::Value, texts: &mut Vec<String>) {
        match value {
            plist::Value::String(text) => texts.push(text.clone()),
            plist::Value::Array(values) => values.iter().for_each(|value| collect(value, texts)),
            plist::Value::Dictionary(values) => {
                values.values().for_each(|value| collect(value, texts));
            }
            _ => {}
        }
    }
    let mut texts = Vec::new();
    if let Some(value) = read(path) {
        collect(&value, &mut texts);
    }
    texts
}

fn read(path: &Path) -> Option<plist::Value> {
    let metadata = fs::metadata(path).ok()?;
    if !metadata.is_file() || metadata.len() > MAX_BYTES {
        return None;
    }
    plist::Value::from_file(path).ok()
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
