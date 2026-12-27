//! Shows an item in the file manager of the desktop.

use std::{io, path::Path};

/// Opens the folder of the item and selects the item. Links are followed, so a
/// link to nothing is an error.
pub(crate) fn reveal(path: &Path) -> io::Result<()> {
    path.metadata()?;
    platform::reveal(path)
}

/// Core returns canonical paths, which start with `\\?\` on Windows. Explorer
/// does not know that form. `None` when the path has no plain form.
#[cfg(any(windows, test))]
fn without_verbatim_prefix(path: &str) -> Option<String> {
    let path = path.strip_prefix(r"\\?\")?;
    if let Some(share) = path.strip_prefix(r"UNC\") {
        return Some(format!(r"\\{share}"));
    }
    matches!(path.as_bytes(), [drive, b':', b'\\', ..] if drive.is_ascii_alphabetic())
        .then(|| path.to_owned())
}

#[cfg(target_os = "macos")]
mod platform {
    use std::{io, path::Path};

    use objc2_app_kit::NSWorkspace;
    use objc2_foundation::{NSArray, NSString, NSURL};

    pub(super) fn reveal(path: &Path) -> io::Result<()> {
        let path = path.canonicalize()?;
        let url = NSURL::fileURLWithPath(&NSString::from_str(&path.to_string_lossy()));
        NSWorkspace::sharedWorkspace()
            .activateFileViewerSelectingURLs(&NSArray::from_retained_slice(&[url]));
        Ok(())
    }
}

#[cfg(windows)]
mod platform {
    use std::{
        ffi::OsString,
        io,
        os::windows::process::CommandExt,
        path::{self, Path},
        process::Command,
    };

    pub(super) fn reveal(path: &Path) -> io::Result<()> {
        let path = path::absolute(path)?;
        let shown = path.to_str().and_then(super::without_verbatim_prefix);
        // Explorer reads its own command line. A path cannot contain a quote.
        let mut selection = OsString::from("/select,\"");
        selection.push(shown.map_or_else(|| path.into_os_string(), OsString::from));
        selection.push("\"");
        Command::new("explorer.exe").raw_arg(selection).spawn()?;
        Ok(())
    }
}

#[cfg(all(unix, not(target_os = "macos")))]
mod platform {
    use std::{io, path::Path};

    use gio::{glib, prelude::*};

    const FILE_MANAGER: &str = "org.freedesktop.FileManager1";

    pub(super) fn reveal(path: &Path) -> io::Result<()> {
        let path = path.canonicalize()?;
        // Not every desktop has this service. Its folder can still be opened.
        show_item(&path).or_else(|_| open::that_detached(path.parent().unwrap_or(&path)))
    }

    fn show_item(path: &Path) -> Result<(), glib::Error> {
        let uri = gio::File::for_path(path).uri();
        gio::bus_get_sync(gio::BusType::Session, gio::Cancellable::NONE)?.call_sync(
            Some(FILE_MANAGER),
            "/org/freedesktop/FileManager1",
            FILE_MANAGER,
            "ShowItems",
            Some(&(vec![uri.as_str()], "").to_variant()),
            None,
            gio::DBusCallFlags::NONE,
            -1,
            gio::Cancellable::NONE,
        )?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn explorer_receives_canonical_paths_in_their_plain_form() {
        for (canonical, plain) in [
            (r"\\?\C:\a b\target", Some(r"C:\a b\target")),
            (r"\\?\C:\", Some(r"C:\")),
            (r"\\?\UNC\server\share\a", Some(r"\\server\share\a")),
            (r"\\?\Volume{1}\a", None),
            (r"C:\a", None),
            (r"\\server\share", None),
        ] {
            assert_eq!(without_verbatim_prefix(canonical).as_deref(), plain);
        }
    }

    #[test]
    fn a_missing_item_is_an_error_and_opens_nothing() {
        let folder = tempfile::TempDir::new().unwrap();

        let error = reveal(&folder.path().join("missing")).unwrap_err();

        assert_eq!(error.kind(), io::ErrorKind::NotFound);
    }
}
