//! Shows an item in the file manager of the desktop, or opens a file with the
//! application that the desktop has for it.

use std::{io, path::Path};

use serde::Serialize;

/// Extensions of files that can run something as soon as they are opened. Kept
/// as one list, since a file can come from another system.
const RUNS_WHEN_OPENED: &[&str] = &[
    "action",
    "app",
    "appimage",
    "application",
    "appref-ms",
    "bash",
    "bat",
    "chm",
    "cmd",
    "com",
    "command",
    "cpl",
    "csh",
    "desktop",
    "exe",
    "fileloc",
    "fish",
    "hta",
    "inetloc",
    "jar",
    "jnlp",
    "jse",
    "ksh",
    "lnk",
    "mpkg",
    "msc",
    "msi",
    "msix",
    "msp",
    "pif",
    "pkg",
    "ps1",
    "reg",
    "run",
    "scf",
    "scr",
    "settingcontent-ms",
    "sh",
    "terminal",
    "tool",
    "url",
    "vbe",
    "vbs",
    "webloc",
    "workflow",
    "wsf",
    "wsh",
    "zsh",
];

/// Windows runs these with its script host or the Python launcher. Elsewhere
/// they open in an editor.
#[cfg(windows)]
const RUNS_ON_THIS_SYSTEM: &[&str] = &["js", "py", "pyw", "pyz", "pyzw"];
#[cfg(not(windows))]
const RUNS_ON_THIS_SYSTEM: &[&str] = &["pyz", "pyzw"];

/// Applications that run a file instead of showing it.
const RUNNERS: &[&str] = &["Python Launcher", "Script Runner", "Terminal", "iTerm"];

/// What opening a file would do.
#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct FileOpener {
    /// The application of the desktop for this file, when it is known.
    pub(crate) application: Option<String>,
    /// Opening could run the file, so it is shown in its folder instead.
    pub(crate) runs: bool,
}

#[cfg(target_os = "macos")]
const NOTHING_OPENS_IT: &str = "No application on this computer opens this file.";

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum FileOpened {
    Opened,
    Revealed,
}

pub(crate) fn opener(path: &Path) -> io::Result<FileOpener> {
    // The target decides what happens, whatever a link to it is called.
    opener_of(&path.canonicalize()?)
}

/// `path` is already resolved.
fn opener_of(path: &Path) -> io::Result<FileOpener> {
    let metadata = path.metadata()?;
    if !metadata.is_file() {
        return Err(io::Error::other("Only files can be opened."));
    }
    let application = platform::application(path);
    let runs = can_run(path, &metadata)
        || application
            .as_deref()
            .is_some_and(|name| RUNNERS.contains(&name));
    Ok(FileOpener { application, runs })
}

/// Opens a file like a double click in the file manager would, except that
/// nothing is ever run: such a file is only shown in its folder.
pub(crate) fn open_file(path: &Path) -> io::Result<FileOpened> {
    // Resolved once: a link that changes in between must not lead to a file
    // that was never checked.
    let target = path.canonicalize()?;
    if opener_of(&target)?.runs {
        reveal(&target)?;
        return Ok(FileOpened::Revealed);
    }
    platform::open(&target)?;
    Ok(FileOpened::Opened)
}

fn can_run(path: &Path, metadata: &std::fs::Metadata) -> bool {
    match path.extension() {
        Some(extension) => {
            let extension = extension.to_string_lossy().to_ascii_lowercase();
            [RUNS_WHEN_OPENED, RUNS_ON_THIS_SYSTEM]
                .iter()
                .any(|list| list.contains(&extension.as_str()))
        }
        // With an extension, that decides. Some disks mark every file executable.
        None => is_executable(metadata),
    }
}

#[cfg(unix)]
fn is_executable(metadata: &std::fs::Metadata) -> bool {
    use std::os::unix::fs::PermissionsExt;
    metadata.permissions().mode() & 0o111 != 0
}

#[cfg(not(unix))]
fn is_executable(_metadata: &std::fs::Metadata) -> bool {
    false
}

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

    pub(super) fn application(path: &Path) -> Option<String> {
        let url = NSURL::fileURLWithPath(&NSString::from_str(&path.to_string_lossy()));
        let application = NSWorkspace::sharedWorkspace().URLForApplicationToOpenURL(&url)?;
        let bundle = application.path()?.to_string();
        Some(
            Path::new(&bundle)
                .file_stem()?
                .to_string_lossy()
                .into_owned(),
        )
    }

    pub(super) fn open(path: &Path) -> io::Result<()> {
        let url = NSURL::fileURLWithPath(&NSString::from_str(&path.to_string_lossy()));
        if NSWorkspace::sharedWorkspace().openURL(&url) {
            Ok(())
        } else {
            Err(io::Error::other(super::NOTHING_OPENS_IT))
        }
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

    /// Not looked up on Windows, which needs another system library for it.
    pub(super) fn application(_path: &Path) -> Option<String> {
        None
    }

    pub(super) fn open(path: &Path) -> io::Result<()> {
        let shown = path.to_str().and_then(super::without_verbatim_prefix);
        open::that_detached(shown.map_or_else(|| path.as_os_str().to_owned(), OsString::from))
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

    pub(super) fn application(path: &Path) -> Option<String> {
        let application = gio::File::for_path(path)
            .query_default_handler(gio::Cancellable::NONE)
            .ok()?;
        Some(application.name().to_string())
    }

    pub(super) fn open(path: &Path) -> io::Result<()> {
        open::that_detached(path)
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

    #[test]
    fn a_file_that_could_run_is_recognized_and_a_document_is_not() {
        let folder = tempfile::TempDir::new().unwrap();
        for (name, runs) in [
            ("notes.txt", false),
            ("photo.JPG", false),
            ("LICENSE", false),
            ("install.command", true),
            ("SETUP.EXE", true),
            ("build.sh", true),
        ] {
            let path = folder.path().join(name);
            std::fs::write(&path, "").unwrap();

            assert_eq!(can_run(&path, &path.metadata().unwrap()), runs, "{name}");
        }
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn the_application_for_a_text_file_has_a_plain_name() {
        let folder = tempfile::TempDir::new().unwrap();
        let path = folder.path().join("notes.txt");
        std::fs::write(&path, "").unwrap();

        let name = opener(&path).unwrap().application.unwrap();

        assert!(!name.is_empty() && !name.contains('/') && !name.ends_with(".app"));
    }

    #[cfg(unix)]
    #[test]
    fn an_executable_runs_only_without_an_extension_and_through_a_link_too() {
        use std::os::unix::fs::{symlink, PermissionsExt};

        let folder = tempfile::TempDir::new().unwrap();
        for (name, runs) in [("tool", true), ("notes.txt", false)] {
            let path = folder.path().join(name);
            std::fs::write(&path, "").unwrap();
            std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755)).unwrap();
            assert_eq!(opener(&path).unwrap().runs, runs, "{name}");
        }

        let link = folder.path().join("harmless.txt");
        symlink(folder.path().join("tool"), &link).unwrap();
        assert!(opener(&link).unwrap().runs);
    }

    #[test]
    fn a_folder_and_a_missing_file_are_not_opened() {
        let folder = tempfile::TempDir::new().unwrap();

        assert!(open_file(folder.path()).is_err());
        let error = open_file(&folder.path().join("missing")).unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::NotFound);
    }
}
