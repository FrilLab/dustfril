//! Read-only inventories of storage that DustFril does not clean: Docker,
//! model and browser stores, and old repositories, archives, and installers.

pub(crate) mod docker;
pub(crate) mod old_files;
pub(crate) mod tool_stores;

use std::{
    fs,
    path::Path,
    time::{SystemTime, UNIX_EPOCH},
};

const MAX_METADATA_BYTES: u64 = 4 * 1024 * 1024;

/// Reads a small text file. Links are followed, because some stores use them.
fn read_text(path: &Path) -> Option<String> {
    let metadata = fs::metadata(path).ok()?;
    if !metadata.is_file() || metadata.len() > MAX_METADATA_BYTES {
        return None;
    }
    fs::read_to_string(path).ok()
}

fn milliseconds(time: SystemTime) -> Option<u64> {
    u64::try_from(time.duration_since(UNIX_EPOCH).ok()?.as_millis()).ok()
}

pub(crate) fn modified_ms(path: &Path) -> Option<u64> {
    milliseconds(fs::symlink_metadata(path).ok()?.modified().ok()?)
}

/// Quotes one argument for a command that the user may paste into a shell.
fn quoted(argument: &str) -> String {
    let plain =
        |character: char| character.is_ascii_alphanumeric() || "/._-:@+=,".contains(character);
    if !argument.is_empty() && !argument.starts_with('-') && argument.chars().all(plain) {
        argument.to_owned()
    } else {
        format!("'{}'", argument.replace('\'', r"'\''"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn arguments_cannot_break_out_of_a_shown_command() {
        assert_eq!(quoted("/work/a-b_1.2"), "/work/a-b_1.2");
        assert_eq!(quoted("/my work/$(x)"), "'/my work/$(x)'");
        assert_eq!(quoted("it's"), r"'it'\''s'");
        assert_eq!(quoted("-rf"), "'-rf'");
    }
}
